import * as oidc from "openid-client"
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto"
import { createReadStream, createWriteStream } from "node:fs"
import { mkdir, open, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { Transform } from "node:stream"
import { pipeline } from "node:stream/promises"

const base = "/api/track-library"
const pendingCookie = "__Host-signalpaint-login"
const sessionCookie = "__Host-signalpaint-library"
const limit = 50 * 1024 * 1024
const quota = 600 * 1024 * 1024
const validId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

function cookieValue(request, name) {
  return (request.headers.cookie ?? "").split(";").map(part => part.trim())
    .find(part => part.startsWith(name + "="))?.slice(name.length + 1)
}
function cookie(name, value, age) {
  return name + "=" + value + "; Path=/; Max-Age=" + age + "; Secure; HttpOnly; SameSite=Lax"
}
function respond(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" })
  response.end(JSON.stringify(data))
}
function redirect(response, location, cookies) {
  response.writeHead(303, { Location: location, "Set-Cookie": cookies, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" })
  response.end()
}

export function createTrackCookieCodec(key) {
  return {
    make(name, data, age) {
      const iv = randomBytes(12)
      const cipher = createCipheriv("aes-256-gcm", key, iv)
      cipher.setAAD(Buffer.from(name))
      const encrypted = Buffer.concat([cipher.update(JSON.stringify({ ...data, exp: Date.now() + age * 1000 })), cipher.final()])
      return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url")
    },
    read(name, value) {
      if (!value || value.length > 3500) return null
      try {
        const bytes = Buffer.from(value, "base64url")
        const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
        decipher.setAAD(Buffer.from(name))
        decipher.setAuthTag(bytes.subarray(12, 28))
        const data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]))
        return data.exp > Date.now() ? data : null
      } catch { return null }
    },
  }
}

export function audioType(bytes) {
  const header = bytes.toString("latin1")
  if (header.startsWith("RIFF") && header.slice(8, 12) === "WAVE") return "audio/wav"
  if (header.startsWith("OggS")) return "audio/ogg"
  if (header.startsWith("fLaC")) return "audio/flac"
  if (header.slice(4, 8) === "ftyp") return "audio/mp4"
  if (header.startsWith("ID3")) return "audio/mpeg"
  if (bytes[0] === 255 && (bytes[1] & 0xf6) === 0xf0) return "audio/aac"
  if (bytes[0] === 255 && (bytes[1] & 0xe6) > 0xe0) return "audio/mpeg"
  return null
}

export function trackRange(header, size) {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || !(match[1] || match[2])) return false
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return false
  return { start, end }
}

async function scan(folder) {
  const entries = await readdir(folder).catch(error => {
    if (error.code !== "ENOENT") throw error
    return []
  })
  const items = await Promise.all(entries.filter(id => validId.test(id)).map(async id => {
    try { return JSON.parse(await readFile(join(folder, id, "info.json"), "utf8")) } catch (error) {
      if (error.code !== "ENOENT") throw error
      return null
    }
  }))
  return items.filter(Boolean).sort((a, b) => b.savedAt - a.savedAt)
}

export function createTrackLibrary(env = process.env) {
  const { SIGNAL_PAINT_OIDC_ID: clientId, SIGNAL_PAINT_OIDC_SECRET: secret, SIGNAL_PAINT_LIBRARY: root } = env
  const key = Buffer.from(env.SIGNAL_PAINT_SESSION_KEY ?? "", "hex")
  const origin = new URL(env.SIGNAL_PAINT_ORIGIN ?? "https://signalpaint.noremac.dev").origin
  const issuer = new URL(env.SIGNAL_PAINT_OIDC_ISSUER ?? "https://accounts.noremac.dev")
  const enabled = !!(clientId && secret && root && key.length === 32)
  const codec = createTrackCookieCodec(key)
  const uploadBusy = new Set()
  let provider
  async function getProvider() {
    if (!provider) provider = oidc.discovery(issuer, clientId, secret, oidc.ClientSecretPost(secret), {
      execute: [oidc.enableNonRepudiationChecks],
      timeout: 8,
    }).catch(error => { provider = undefined; throw error })
    return provider
  }

  return async (request, response) => {
    const url = new URL(request.url ?? "/", origin)
    const path = url.pathname
    const method = request.method
    const session = enabled ? codec.read(sessionCookie, cookieValue(request, sessionCookie)) : null
    const signedIn = typeof session?.sub === "string" && !!session.sub
    if (path === base && method === "GET" && !signedIn) return respond(response, 200, { enabled, signedIn: false })
    if (!enabled) return respond(response, 404, { error: "Saved tracks are not configured." })
    const callback = origin + base + "/callback"
    if (path === base + "/login" && method === "GET") {
      const config = await getProvider()
      const verifier = oidc.randomPKCECodeVerifier()
      const state = oidc.randomState()
      const nonce = oidc.randomNonce()
      const next = oidc.buildAuthorizationUrl(config, {
        redirect_uri: callback, scope: "openid", code_challenge_method: "S256",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), state, nonce,
      })
      return redirect(response, next.href, [cookie(pendingCookie, codec.make(pendingCookie, { verifier, state, nonce }, 600), 600)])
    }
    if (path === base + "/callback" && method === "GET") {
      const pending = codec.read(pendingCookie, cookieValue(request, pendingCookie))
      if (!pending || url.searchParams.get("state") !== pending.state || !url.searchParams.has("code")) {
        return respond(response, 400, { error: "Sign-in expired or was cancelled. Return to Signal Paint and try again." })
      }
      try {
        const tokens = await oidc.authorizationCodeGrant(await getProvider(), new URL(callback + url.search), {
          pkceCodeVerifier: pending.verifier, expectedState: pending.state, expectedNonce: pending.nonce, idTokenExpected: true,
        })
        const sub = tokens.claims()?.sub
        if (typeof sub !== "string" || !sub) return respond(response, 403, { error: "Sign-in did not return an account." })
        const age = 48 * 60 * 60
        return redirect(response, "/", [
          cookie(pendingCookie, "", 0), cookie(sessionCookie, codec.make(sessionCookie, { sub }, age), age),
        ])
      } catch {
        return respond(response, 400, { error: "Unable to finish Pocket ID sign-in. Return to Signal Paint and try again." })
      }
    }
    if (method === "POST" && request.headers.origin !== origin) {
      return respond(response, 403, { error: "Open Signal Paint directly to make this request." })
    }
    if (path === base + "/logout" && method === "POST") return redirect(response, "/", [cookie(sessionCookie, "", 0)])
    if (!signedIn) return respond(response, 401, { error: "Sign in to access your saved tracks." })
    const owner = createHash("sha256").update(issuer.href + "\n" + session.sub).digest("hex")
    const folder = join(root, owner)
    if (path === base && method === "GET") return respond(response, 200, { enabled, signedIn, tracks: await scan(folder) })

    if (path === base + "/tracks" && method === "POST") {
      const size = Number(request.headers["content-length"])
      if (!Number.isSafeInteger(size) || size < 16 || size > limit) return respond(response, 413, { error: "Select an audio file up to 50 MB." })
      let name
      try { name = decodeURIComponent(request.headers["x-track-name"] ?? "").trim() } catch {}
      if (!name || name.length > 180 || /[\x00-\x1f\x7f]/.test(name)) return respond(response, 400, { error: "Use an audio file with a shorter, valid name." })
      if (uploadBusy.has(owner)) return respond(response, 409, { error: "A track is already being saved. Try again in a moment." })
      uploadBusy.add(owner)
      const id = randomUUID()
      const dir = join(folder, id)
      try {
        const tracks = await scan(folder)
        if (tracks.length >= 120 || tracks.reduce((sum, item) => sum + item.size, 0) + size > quota) {
          return respond(response, 413, { error: "Your saved track library is full." })
        }
        await mkdir(dir, { recursive: true, mode: 0o700 })
        const body = join(dir, "audio")
        let received = 0
        await pipeline(request, new Transform({
          transform(chunk, _encoding, done) {
            received += chunk.length
            if (received > limit || received > size) done(new Error("Track exceeds its declared size"))
            else done(null, chunk)
          },
        }), createWriteStream(body, { flags: "wx", mode: 0o600 }))
        if (received !== size) throw new Error("Incomplete track")
        const file = await open(body, "r")
        const header = Buffer.alloc(16)
        try { await file.read(header, 0, header.length, 0) } finally { await file.close() }
        const type = audioType(header)
        if (!type) {
          await rm(dir, { recursive: true, force: true })
          return respond(response, 415, { error: "Use MP3, WAV, AAC, M4A, FLAC, or Ogg audio." })
        }
        const track = { id, name, size, type, savedAt: Date.now() }
        await writeFile(join(dir, "info.json"), JSON.stringify(track), { flag: "wx", mode: 0o600 })
        return respond(response, 201, { track })
      } catch (error) {
        await rm(dir, { recursive: true, force: true })
        throw error
      } finally { uploadBusy.delete(owner) }
    }

    const id = path.startsWith(base + "/tracks/") ? path.slice((base + "/tracks/").length) : ""
    if (validId.test(id) && (method === "GET" || method === "HEAD")) {
      const dir = join(folder, id)
      let info, size
      try {
        info = JSON.parse(await readFile(join(dir, "info.json"), "utf8"))
        ;({ size } = await stat(join(dir, "audio")))
      } catch (error) {
        if (error.code === "ENOENT") return respond(response, 404, { error: "Track not found." })
        throw error
      }
      const range = trackRange(request.headers.range, size)
      const fields = { "Cache-Control": "private, no-store", "Accept-Ranges": "bytes", "Content-Type": info.type,
        "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff" }
      if (range === false) return response.writeHead(416, { ...fields, "Content-Range": "bytes */" + size }).end()
      response.writeHead(range ? 206 : 200, {
        ...fields, "Content-Length": range ? range.end - range.start + 1 : size,
        ...(range ? { "Content-Range": "bytes " + range.start + "-" + range.end + "/" + size } : {}),
      })
      if (method === "HEAD") return response.end()
      await pipeline(createReadStream(join(dir, "audio"), range ?? undefined), response)
      return
    }
    return respond(response, 404, { error: "Not found." })
  }
}

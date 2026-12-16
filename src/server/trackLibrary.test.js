import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { randomBytes } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { audioType, createTrackCookieCodec, createTrackLibrary, trackRange } from "./trackLibrary.mjs"

test("only the intended cookie type and valid session can be read", () => {
  const a = createTrackCookieCodec(randomBytes(32))
  const token = a.make("session", { sub: "A" }, 30)
  assert.equal(a.read("session", token)?.sub, "A")
  assert.equal(a.read("login", token), null)
  assert.equal(a.read("session", token.slice(0, -10) + "tampered"), null)
  assert.equal(a.read("session", a.make("session", { sub: "A" }, -1)), null)
})

test("validates audio type and media seeking ranges", () => {
  assert.equal(audioType(Buffer.from("RIFFxxxxWAVEfmt ")), "audio/wav")
  assert.equal(audioType(Buffer.from("ID3             ")), "audio/mpeg")
  assert.equal(audioType(Buffer.from("<!DOCTYPE html> ")), null)
  assert.deepEqual(trackRange("bytes=2-5", 10), { start: 2, end: 5 })
  assert.deepEqual(trackRange("bytes=-4", 10), { start: 6, end: 9 })
  assert.deepEqual(trackRange("bytes=4-", 10), { start: 4, end: 9 })
  assert.equal(trackRange("bytes=100-", 10), false)
  assert.equal(trackRange("bytes=0-9,20-30", 100), false)
})

test("library refuses guests, enforces origin, and isolates files by Pocket ID subject", async () => {
  const root = await mkdtemp(join(tmpdir(), "signal-paint-library-"))
  const origin = "https://signalpaint.noremac.dev"
  const key = randomBytes(32)
  const auth = createTrackCookieCodec(key)
  const session = name => "__Host-signalpaint-library=" + auth.make("__Host-signalpaint-library", { sub: name }, 30)
  const api = createTrackLibrary({
    SIGNAL_PAINT_OIDC_ID: "test", SIGNAL_PAINT_OIDC_SECRET: "fixture",
    SIGNAL_PAINT_LIBRARY: root, SIGNAL_PAINT_SESSION_KEY: key.toString("hex"), SIGNAL_PAINT_ORIGIN: origin,
  })
  const server = createServer((req,res) => { void api(req,res).catch(() => res.writeHead(500).end()) })
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve))
  const base = "http://127.0.0.1:" + server.address().port + "/api/track-library"
  const sample = Buffer.from("RIFFxxxxWAVEfmt actual test sample")
  try {
    assert.deepEqual(await (await fetch(base)).json(), { enabled: true, signedIn: false })
    let r = await fetch(base + "/callback?code=fake&state=fake")
    assert.equal(r.status, 400)
    r = await fetch(base + "/tracks", { method: "POST", headers: { Origin: origin }, body: sample })
    assert.equal(r.status, 401)
    r = await fetch(base + "/tracks", { method: "POST", headers: { Origin: "https://elsewhere.example", Cookie: session("A") }, body: sample })
    assert.equal(r.status, 403)
    r = await fetch(base + "/tracks", { method: "POST", headers: { Origin: origin, Cookie: session("A"), "X-Track-Name": "test.wav" }, body: sample })
    assert.equal(r.status, 201)
    const { track } = await r.json()
    r = await fetch(base, { headers: { Cookie: session("B") } })
    assert.deepEqual((await r.json()).tracks, [])
    const url = base + "/tracks/" + track.id
    assert.equal((await fetch(url)).status, 401)
    assert.equal((await fetch(url, { headers: { Cookie: session("B") } })).status, 404)
    r = await fetch(url, { headers: { Cookie: session("A"), Range: "bytes=4-7" } })
    assert.equal(r.status, 206)
    assert.equal(r.headers.get("Content-Type"), "audio/wav")
    assert.equal(await r.text(), "xxxx")
    r = await fetch(base + "/logout", { method: "POST", redirect: "manual", headers: { Origin: origin, Cookie: session("A") } })
    assert.equal(r.status, 303)
    assert.match(r.headers.get("Set-Cookie"), /Max-Age=0; Secure; HttpOnly; SameSite=Lax/)
  } finally {
    await new Promise(resolve => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  }
})

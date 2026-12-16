"use client"

import { useEffect, useRef, useState } from "react"

type Track = { id: string; name: string; size: number }
type Library = { enabled: boolean; signedIn: boolean; tracks?: Track[] }
type Props = {
  play(url: string): void
  stop(): void
  pause(): void
  resume(): void
  status: "idle" | "playing" | "paused"
  disabled: boolean
}

export function TrackControls({ play, stop, pause, resume, status, disabled }: Props) {
  const [library, setLibrary] = useState<Library>()
  const [selected, setSelected] = useState<{ name: string; url: string; file?: File }>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const objectUrl = useRef<string | null>(null)

  async function refresh() {
    const response = await fetch("/api/track-library", { cache: "no-store" })
    if (response.ok) setLibrary(await response.json())
  }
  useEffect(() => {
    void refresh().catch(() => {})
    return () => { if (objectUrl.current) URL.revokeObjectURL(objectUrl.current) }
  }, [])

  function choose(file?: File) {
    if (!file) return
    stop()
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = URL.createObjectURL(file)
    setSelected({ name: file.name, url: objectUrl.current, file })
    setError("")
  }

  async function save(file: File) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/track-library/tracks", {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream", "X-Track-Name": encodeURIComponent(file.name) },
        body: file,
      })
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save track.")
      await refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save track.")
    } finally {
      setBusy(false)
    }
  }

  return <details className="track-controls">
    <summary>Play a file{status === "playing" ? " · playing" : ""}</summary>
    <p>Choose an audio file. It stays on this device unless you save it to your library.</p>
    <label>Choose audio file <input type="file" accept="audio/*,.m4a,.flac,.opus" onChange={event => {
      choose(event.currentTarget.files?.[0])
      event.currentTarget.value = ""
    }} /></label>
    {selected && <div className="track-transport">
      <span>{selected.name}</span>
      <button type="button" disabled={disabled} onClick={() => {
        if (status === "playing") pause()
        else if (status === "paused") resume()
        else play(selected.url)
      }}>{status === "playing" ? "Pause track" : status === "paused" ? "Resume track" : "Play track"}</button>
      {status !== "idle" && <button type="button" onClick={stop}>Stop track</button>}
      {library?.signedIn && selected.file && <button type="button" disabled={busy}
        onClick={() => void save(selected.file!)}>{busy ? "Saving…" : "Save to my library"}</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
    {library?.enabled && (library.signedIn ? <div>
      <h3>My saved tracks</h3>
      {library.tracks?.length ? <ul>{library.tracks.map(track => <li key={track.id}>
        <button type="button" onClick={() => {
          stop()
          setSelected({ name: track.name, url: "/api/track-library/tracks/" + track.id })
        }}>{track.name}</button>
      </li>)}</ul> : <p>No saved tracks yet.</p>}
      <form method="post" action="/api/track-library/logout"><button type="submit">Sign out</button></form>
    </div> : <a href="/api/track-library/login">Sign in with Pocket ID to save tracks</a>)}
  </details>
}

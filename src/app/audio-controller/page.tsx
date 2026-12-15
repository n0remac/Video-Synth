"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

function createAudioInstanceId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }

  return `audio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

export default function AudioControllerPage() {
  const router = useRouter()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    let show = params.get("show")
    let key = params.get("key")
    if (show && key) {
      try { window.sessionStorage.setItem("signal-paint-show-auth", JSON.stringify({ show, key })) } catch { /* Storage may be disabled. */ }
    } else {
      try {
        const saved = JSON.parse(window.sessionStorage.getItem("signal-paint-show-auth") ?? "null")
        show = saved?.show
        key = saved?.key
      } catch { /* No saved show. */ }
    }
    router.replace(show && key ? `/audio-controller/default?show=${encodeURIComponent(show)}&key=${encodeURIComponent(key)}` : `/audio-controller/${createAudioInstanceId()}`)
  }, [router])

  return (
    <main className="controller-shell audio-controller-shell">
      <header className="controller-header">
        <div>
          <p className="eyebrow">Signal Paint</p>
          <h1>Audio</h1>
        </div>
        <div className="connection-pill" data-status="connecting">
          creating
        </div>
      </header>
    </main>
  )
}

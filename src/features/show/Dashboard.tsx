"use client"

import { useEffect, useState } from "react"
import { AudioControllerView } from "@/features/controller/audio/AudioControllerView"
import { ColorControllerView } from "@/features/controller/color/ColorControllerView"
import { DrawControllerView } from "@/features/controller/draw/DrawControllerView"
import { setActiveShowAuth } from "@/features/network/protocol"
import { StageView } from "@/features/stage/StageView"

type Show = {
  show: string
  hostKey: string
  controllerKey: string
  viewKey: string
}
type Panel = "audio" | "draw" | "color"

const storageKey = "signal-paint-host-show"

export function Dashboard() {
  const [show, setShow] = useState<Show | null>(null)
  const [error, setError] = useState("")
  const [panel, setPanel] = useState<Panel>("audio")
  const [previewVisible, setPreviewVisible] = useState(true)
  const [studio, setStudio] = useState(false)
  const [copied, setCopied] = useState("")

  useEffect(() => {
    let cancelled = false

    async function openShow() {
      try {
        let saved: Show | null = null
        try {
          saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null")
        } catch {
          // The page can still host a new show without local storage.
        }

        const response = await fetch("/api/show/new", {
          method: "POST",
          headers: saved
            ? { "X-Show-Id": saved.show, "X-Show-Key": saved.hostKey }
            : {},
        })
        if (!response.ok) throw new Error("Unable to open show")
        const nextShow = await response.json() as Show
        if (cancelled) return

        setActiveShowAuth(nextShow.show, nextShow.hostKey)
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(nextShow))
          window.sessionStorage.setItem(
            "signal-paint-show-auth",
            JSON.stringify({ show: nextShow.show, key: nextShow.hostKey }),
          )
        } catch {
          // The current page keeps its credentials in memory.
        }
        setShow(nextShow)
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Unable to open show")
        }
      }
    }

    void openShow()
    return () => { cancelled = true }
  }, [])

  if (!show) {
    return (
      <main className="dashboard-shell">
        <h1>Signal Paint</h1>
        <p>{error || "Opening show…"}</p>
      </main>
    )
  }

  const link = (path: string, key: string) =>
    `${window.location.origin}${path}?show=${encodeURIComponent(show.show)}&key=${encodeURIComponent(key)}`
  const stageLink = link("/stage", show.viewKey)
  const controllerLink = link("/controller", show.controllerKey)
  const popout = (path: string) =>
    window.open(link(path, show.controllerKey), "_blank", "noopener")

  async function copy(name: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(name)
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div>
          <p className="eyebrow">Signal Paint</p>
          <h1>Show dashboard</h1>
        </div>
        <span className="connection-pill" data-status="connected">Your show</span>
      </header>

      <section className="dashboard-actions" aria-label="Show links">
        <a href={stageLink} target="_blank" rel="noreferrer">
          Open fullscreen Stage
        </a>
        <button type="button" onClick={() => void copy("stage", stageLink)}>
          {copied === "stage" ? "Stage link copied" : "Copy View Stage link"}
        </button>
        <button type="button" onClick={() => void copy("controller", controllerLink)}>
          {copied === "controller" ? "Controller link copied" : "Copy Join as Controller link"}
        </button>
      </section>

      <section className="dashboard-preview" data-hidden={!previewVisible}>
        <div className="dashboard-section-title">
          <h2>Live preview &amp; audio</h2>
          <button type="button" onClick={() => setPreviewVisible((value) => !value)}>
            {previewVisible ? "Hide preview" : "Show preview"}
          </button>
        </div>
        <StageView producer embedded onStudioChange={setStudio} />
      </section>

      {studio && <section className="dashboard-controls">
        <div className="dashboard-section-title"><h2>Controllers</h2></div>
        <nav className="dashboard-tabs" aria-label="Controller panels">
          {(["audio", "draw", "color"] as const).map((name) => (
            <button
              type="button"
              key={name}
              data-active={panel === name}
              onClick={() => setPanel(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="dashboard-popout">
          <button
            type="button"
            onClick={() => popout(
              panel === "audio" ? "/audio-controller/default" :
              panel === "draw" ? "/controller" : "/color-controller",
            )}
          >
            Pop out {panel} controller
          </button>
        </div>
        {panel === "audio" && <AudioControllerView audioInstanceId="default" embedded />}
        {panel === "draw" && <DrawControllerView embedded />}
        {panel === "color" && <ColorControllerView embedded />}
      </section>}
    </main>
  )
}

"use client"

import { useEffect, useRef, useState } from "react"
import { useAudioInputDevices } from "@/features/audio/useAudioInputDevices"
import { useAudioAnalyser } from "@/features/audio/useAudioAnalyser"
import { TrackControls } from "../songs/TrackControls"
import { useStageRuntime } from "./useStageRuntime"
import { PerformControls, PerformSurface } from "../performance/PerformanceControls"
import { adjacentPatch, createPerformance, patchIds, patches } from "../performance/performanceState.mjs"
import type { Performance } from "../performance/patchSettings"

type StageViewProps = {
  producer?: boolean
  embedded?: boolean
  onStudioChange?: (studio: boolean) => void
}

export function StageView({ producer = false, embedded = false, onStudioChange }: StageViewProps) {
  const {
    audioRoutes,
    canvasRef,
    connectionStatus,
    performanceState,
    updatePerformance,
    sendAudioFrame,
    songTransport,
    stopSong,
  } = useStageRuntime(producer ? "producer" : "stage")
  const audio = useAudioAnalyser({
    routes: audioRoutes,
    onFrame: sendAudioFrame,
  })
  const preview = useRef<HTMLDivElement | null>(null)
  const launch = useRef<HTMLButtonElement | null>(null)
  const [full, setFull] = useState(false)
  const [fallback, setFallback] = useState(false)

  async function enterFullscreen() {
    const element = preview.current
    if (!element) return
    if (!performanceState) updatePerformance(lastPerformance.current)
    try {
      if (!element.requestFullscreen) throw new Error("No native fullscreen")
      await element.requestFullscreen()
      setFallback(false)
      setFull(true)
    } catch {
      setFallback(true)
      setFull(true)
    }
    element.focus({ preventScroll: true })
  }
  function exitFullscreen() {
    if (document.fullscreenElement === preview.current) void document.exitFullscreen()
    setFull(false)
    setFallback(false)
    launch.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!producer) return
    const changed = () => {
      if (document.fullscreenElement === preview.current) setFull(true)
      else {
        setFull(false)
        launch.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener("fullscreenchange", changed)
    return () => document.removeEventListener("fullscreenchange", changed)
  }, [producer])
  useEffect(() => {
    if (!fallback) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = overflow }
  }, [fallback])
  function switchPatch(direction: number) {
    if (!performanceState || connectionStatus !== "connected") return
    updatePerformance(createPerformance(adjacentPatch(performanceState.patch, direction)))
  }

  const track = useRef<HTMLAudioElement | null>(null)
  const [trackStatus, setTrackStatus] = useState<"idle" | "playing" | "paused">("idle")
  function stopTrack() {
    if (!track.current) return
    track.current = null
    audio.stop()
    setTrackStatus("idle")
  }
  function playTrack(url: string) {
    stopSong()
    const element = new Audio(url)
    element.preload = "auto"
    track.current = element
    element.addEventListener("playing", () => { if (track.current === element) setTrackStatus("playing") })
    element.addEventListener("pause", () => {
      if (track.current === element) setTrackStatus(element.ended ? "idle" : "paused")
    })
    element.addEventListener("ended", () => { if (track.current === element) stopTrack() })
    void audio.start({ element })
  }
  function pauseTrack() { track.current?.pause() }
  function resumeTrack() { void track.current?.play().catch(() => stopTrack()) }

  const audioInputDevices = useAudioInputDevices()
  const lastPerformance = useRef<Performance>(createPerformance())
  useEffect(() => {
    onStudioChange?.(performanceState === null)
    if (performanceState) lastPerformance.current = performanceState
  }, [performanceState, onStudioChange])

  useEffect(() => {
    if (connectionStatus === "blocked" && (audio.running || audio.status === "requesting")) {
      audio.stop()
    }
    if (songTransport.state === "playing" && audio.running) {
      audio.stop()
    }
  }, [audio, connectionStatus, songTransport.state])

  async function toggleLiveInput() {
    if (track.current) stopTrack()
    else if (audio.running) {
      audio.stop()
      return
    }

    stopSong()
    await audio.start({
      deviceId: audioInputDevices.selectedDeviceId || undefined,
    })
    void audioInputDevices.refresh()
  }

  if (!producer) {
    return <main className="stage-shell"><canvas ref={canvasRef} className="stage-canvas" /></main>
  }

  return (
    <div className={embedded ? "stage-host dashboard-stage" : "stage-host"}>
      {producer && (
        <div className="stage-audio-control">
          <button
            type="button"
            onClick={() => void toggleLiveInput()}
            data-active={audio.running && !track.current}
            disabled={connectionStatus !== "connected" && !audio.running}
          >
            {audio.running && !track.current ? "Stop Audio" : "Start Audio"}
          </button>
          <select
            aria-label="Live audio input device"
            value={audioInputDevices.selectedDeviceId}
            disabled={audio.running || audioInputDevices.status === "not-supported"}
            onChange={(event) => {
              audioInputDevices.setSelectedDeviceId(event.target.value)
            }}
          >
            {audioInputDevices.deviceOptions.map((device) => (
              <option key={device.deviceId || "system-default"} value={device.deviceId}>
                {device.label}
              </option>
            ))}
          </select>
          <span data-status={connectionStatus} role="status">{connectionStatus}</span>
          <span data-status={audio.status}>{audio.status}</span>
          {audio.error ? <span data-status="error">{audio.error}</span> : null}
          {audioInputDevices.error ? (
            <span data-status="error">{audioInputDevices.error}</span>
          ) : null}
          <span data-status={songTransport.state}>
            song {songTransport.state}
          </span>
        </div>
      )}
      <TrackControls play={playTrack} stop={stopTrack} pause={pauseTrack} resume={resumeTrack}
        status={trackStatus} disabled={connectionStatus !== "connected" || audio.status === "requesting"} />
      <nav className="perform-mode-select" aria-label="Show mode">
        <button type="button" aria-pressed={performanceState !== null} disabled={connectionStatus !== "connected"}
          onClick={() => updatePerformance(lastPerformance.current)}>Perform</button>
        <button type="button" aria-pressed={performanceState === null} disabled={connectionStatus !== "connected"}
          onClick={() => updatePerformance(null)}>Studio</button>
        <button type="button" ref={launch} disabled={connectionStatus !== "connected"}
          onClick={() => void enterFullscreen()}>Fullscreen Perform</button>
      </nav>
      <div className="stage-preview-canvas" ref={preview} data-fullscreen-perform={full}
        data-fullscreen-fallback={fallback} tabIndex={full ? 0 : -1}
        aria-label={full ? "Fullscreen performance: swipe sideways to change effects" : "Performance preview"}
        onKeyDown={(event) => {
          if (!full) return
          if (event.key === "Escape" && fallback) exitFullscreen()
          if (event.target !== event.currentTarget) return
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            switchPatch(event.key === "ArrowRight" ? 1 : -1)
          }
        }}>
        <canvas ref={canvasRef} className="stage-canvas" />
        {performanceState && <PerformSurface performance={performanceState} update={updatePerformance}
          disabled={connectionStatus !== "connected"} switchPatch={full ? switchPatch : undefined} />}
        {full && <nav className="fullscreen-transport" aria-label="Fullscreen performance controls">
          {performanceState && <>
            <button type="button" aria-label="Previous effect" disabled={connectionStatus !== "connected"}
              onClick={() => switchPatch(-1)}>‹</button>
            <select aria-label="Fullscreen effect" value={performanceState.patch} disabled={connectionStatus !== "connected"}
              onChange={event => updatePerformance(createPerformance(event.currentTarget.value))}>
              {patchIds.map(id => <option key={id} value={id}>{patches[id as keyof typeof patches].label}</option>)}
            </select>
            <button type="button" aria-label="Next effect" disabled={connectionStatus !== "connected"}
              onClick={() => switchPatch(1)}>›</button>
          </>}
          <button type="button" onClick={exitFullscreen} aria-label="Exit fullscreen">×</button>
        </nav>}
      </div>
      {performanceState && <PerformControls performance={performanceState} update={updatePerformance}
        disabled={connectionStatus !== "connected"} />}
    </div>
  )
}

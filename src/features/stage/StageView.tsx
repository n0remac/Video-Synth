"use client"

import { useEffect, useRef, useState } from "react"
import { useAudioInputDevices } from "@/features/audio/useAudioInputDevices"
import { useAudioAnalyser } from "@/features/audio/useAudioAnalyser"
import { TrackControls } from "../songs/TrackControls"
import { useStageRuntime } from "./useStageRuntime"
import { PerformControls, PerformSurface } from "../performance/PerformanceControls"
import { createPerformance } from "../performance/performanceState.mjs"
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
      </nav>
      <div className="stage-preview-canvas">
        <canvas ref={canvasRef} className="stage-canvas" />
        {performanceState && <PerformSurface performance={performanceState} update={updatePerformance}
          disabled={connectionStatus !== "connected"} />}
      </div>
      {performanceState && <PerformControls performance={performanceState} update={updatePerformance}
        disabled={connectionStatus !== "connected"} />}
    </div>
  )
}

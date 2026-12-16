"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createAudioAnalysisFrame } from "./audioAnalyserLogic"
import { createCaptureLifecycle } from "./captureLifecycle.mjs"
import type {
  AudioAnalyserStatus,
  AudioAnalysisFrame,
} from "./audioAnalyserTypes"
import type { AudioCircleSettings } from "@/features/network/protocolTypes"
import {
  sampleSpectrumRange,
  updateAudioRouteSignalState,
} from "@/features/controller/audio/audioRoutingLogic"
import type { AudioRouteFollowerState } from "@/features/controller/audio/audioRoutingLogic"

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext
}

export type AudioWorkletRouteConfig = {
  audioInstanceId: string
  settings: AudioCircleSettings
}

export type AudioWorkletTriggerEvent = {
  audioInstanceId: string
  color: string
  level: number
  riseAmount: number
  fallAmount: number
  timestamp: number
}

type AudioWorkletAnalysisMessage = {
  type: "analysis"
  frame: AudioAnalysisFrame
  triggers: AudioWorkletTriggerEvent[]
}

type UseAudioAnalyserOptions = {
  routes?: AudioWorkletRouteConfig[]
  onFrame?(frame: AudioAnalysisFrame): void
  onTrigger?(event: AudioWorkletTriggerEvent): void
}

type StartAudioAnalyserOptions = {
  deviceId?: string
  element?: HTMLAudioElement
}

export function useAudioAnalyser(options: UseAudioAnalyserOptions = {}) {
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const workletNodeRef = useRef<AudioWorkletNode | null>(null)
  const elementRef = useRef<HTMLAudioElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const lifecycleRef = useRef(createCaptureLifecycle())
  const routesRef = useRef<AudioWorkletRouteConfig[]>(options.routes ?? [])
  const fallbackRouteStatesRef = useRef(new Map<string, AudioRouteFollowerState>())
  const onFrameRef = useRef<UseAudioAnalyserOptions["onFrame"]>(
    options.onFrame,
  )
  const onTriggerRef = useRef<UseAudioAnalyserOptions["onTrigger"]>(
    options.onTrigger,
  )
  const lastDisplayFrameAtRef = useRef(0)
  const [status, setStatus] = useState<AudioAnalyserStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const [frame, setFrame] = useState<AudioAnalysisFrame | null>(null)

  useEffect(() => {
    routesRef.current = options.routes ?? []
    const routeIds = new Set(routesRef.current.map((route) => route.audioInstanceId))

    Array.from(fallbackRouteStatesRef.current.keys()).forEach((routeId) => {
      if (!routeIds.has(routeId)) {
        fallbackRouteStatesRef.current.delete(routeId)
      }
    })
    workletNodeRef.current?.port.postMessage({
      type: "routes",
      routes: routesRef.current,
    })
  }, [options.routes])

  useEffect(() => {
    onTriggerRef.current = options.onTrigger
  }, [options.onTrigger])

  useEffect(() => {
    onFrameRef.current = options.onFrame
  }, [options.onFrame])

  const stop = useCallback(() => {
    lifecycleRef.current.stop()
    elementRef.current?.pause()
    elementRef.current = null
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }

    workletNodeRef.current?.port.close()
    workletNodeRef.current?.disconnect()
    workletNodeRef.current = null
    lastDisplayFrameAtRef.current = 0
    fallbackRouteStatesRef.current.clear()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null

    void audioContextRef.current?.close()
    audioContextRef.current = null
    analyserRef.current = null
    setStatus("idle")
  }, [])

  const start = useCallback(async (
    startOptions: StartAudioAnalyserOptions = {},
  ) => {
    const AudioContextConstructor =
      window.AudioContext ??
      (window as WindowWithWebkitAudio).webkitAudioContext

    if (!AudioContextConstructor || (!startOptions.element && !navigator.mediaDevices?.getUserMedia)) {
      setStatus("not-supported")
      return
    }

    let lifecycle = 0
    try {
      stop()
      lifecycle = lifecycleRef.current.begin()
      setError(null)
      setStatus("requesting")

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      }

      if (startOptions.deviceId) {
        audioConstraints.deviceId = { exact: startOptions.deviceId }
      }

      const element = startOptions.element
      let audioContext: AudioContext
      let source: AudioNode
      if (element) {
        audioContext = new AudioContextConstructor()
        audioContextRef.current = audioContext
        elementRef.current = element
        source = audioContext.createMediaElementSource(element)
        source.connect(audioContext.destination)
        // Both calls must start in the user's Play click, before the first await.
        await Promise.all([audioContext.resume(), element.play()])
        if (!lifecycleRef.current.isCurrent(lifecycle)) return
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false })
        if (!lifecycleRef.current.acceptStream(lifecycle, stream)) return
        stream.getTracks().forEach((track) => track.addEventListener("ended", () => {
          if (lifecycleRef.current.isCurrent(lifecycle)) stop()
        }, { once: true }))
        streamRef.current = stream
        audioContext = new AudioContextConstructor()
        audioContextRef.current = audioContext
        source = audioContext.createMediaStreamSource(stream)
      }
      setStatus("running")

      if ("audioWorklet" in audioContext && audioContext.audioWorklet) {
        await audioContext.audioWorklet.addModule(
          "/worklets/audio-features-processor.js",
        )

        if (!lifecycleRef.current.isCurrent(lifecycle)) return
        const workletNode = new AudioWorkletNode(
          audioContext,
          "signal-paint-audio-processor",
        )
        const mutedOutput = audioContext.createGain()

        mutedOutput.gain.value = 0
        workletNode.port.onmessage = (event) => {
          const message = event.data as AudioWorkletAnalysisMessage

          if (message?.type !== "analysis" || element?.paused || !lifecycleRef.current.isCurrent(lifecycle)) {
            return
          }

          const analysis = element ? { ...message.frame, source: "song" as const } : message.frame
          onFrameRef.current?.(analysis)
          if (message.frame.timestamp - lastDisplayFrameAtRef.current >= 100) {
            lastDisplayFrameAtRef.current = message.frame.timestamp
            setFrame(message.frame)
          }
          message.triggers?.forEach((trigger) => {
            onTriggerRef.current?.(trigger)
          })
        }
        source.connect(workletNode)
        workletNode.connect(mutedOutput)
        mutedOutput.connect(audioContext.destination)
        workletNode.port.postMessage({
          type: "routes",
          routes: routesRef.current,
        })
        workletNodeRef.current = workletNode
        return
      }

      const analyser = audioContext.createAnalyser()
      const frequencyData = new Uint8Array(analyser.frequencyBinCount)
      const timeDomainData = new Float32Array(analyser.fftSize)

      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.82
      source.connect(analyser)
      analyserRef.current = analyser

      function tick() {
        if (!lifecycleRef.current.isCurrent(lifecycle)) return
        if (element?.paused) {
          animationFrameRef.current = requestAnimationFrame(tick)
          return
        }
        analyser.getByteFrequencyData(frequencyData)
        analyser.getFloatTimeDomainData(timeDomainData)
        const timestamp = performance.now()
        const baseFrame = createAudioAnalysisFrame(
          frequencyData,
          timestamp,
          64,
          {
            fftSize: analyser.fftSize,
            sampleRate: audioContext.sampleRate,
            timeDomainData,
          },
        )
        const routeSignals = routesRef.current.map((route) => {
          const rawLevel = sampleSpectrumRange(
            baseFrame.spectrum,
            route.settings.sampleStartPercent,
            route.settings.sampleEndPercent,
          )
          const result = updateAudioRouteSignalState({
            previousState:
              fallbackRouteStatesRef.current.get(route.audioInstanceId) ?? null,
            sampleValue: rawLevel,
            settings: route.settings,
            timestamp,
          })

          fallbackRouteStatesRef.current.set(route.audioInstanceId, result.follower)

          if (result.triggered) {
            onTriggerRef.current?.({
              audioInstanceId: route.audioInstanceId,
              color: route.settings.circleColor,
              level: result.level,
              riseAmount: result.riseAmount,
              fallAmount: result.fallAmount,
              timestamp,
            })
          }

          return {
            audioInstanceId: route.audioInstanceId,
            sampleStartPercent: route.settings.sampleStartPercent,
            sampleEndPercent: route.settings.sampleEndPercent,
            level: result.level,
            fastLevel: result.fastLevel,
            slowLevel: result.slowLevel,
            floor: result.floor,
            peak: result.peak,
            riseAmount: result.riseAmount,
            fallAmount: result.fallAmount,
            riseRate: result.riseRate,
            fallRate: result.fallRate,
            triggered: result.triggered,
          }
        })

        const frame: AudioAnalysisFrame = {
          ...baseFrame,
          source: element ? "song" : "analyser",
          routes: routeSignals,
        }

        onFrameRef.current?.(frame)
        if (timestamp - lastDisplayFrameAtRef.current >= 100) {
          lastDisplayFrameAtRef.current = timestamp
          setFrame(frame)
        }
        animationFrameRef.current = requestAnimationFrame(tick)
      }

      tick()
    } catch (caughtError) {
      if (!lifecycleRef.current.isCurrent(lifecycle)) return
      stop()
      setStatus("error")
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Unable to start audio input.",
      )
    }
  }, [stop])

  useEffect(() => stop, [stop])

  return {
    status,
    error,
    frame,
    running: status === "running",
    start,
    stop,
  }
}

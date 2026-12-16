"use client"

import { useEffect, useRef, type PointerEvent } from "react"
import { clampKnob, createPerformance, knobAt, noiseTextureIndex, noiseTextures, patches, patchIds, performanceGesture, sharedKnobs } from "./performanceState.mjs"
import type { Performance } from "./patchSettings"

type Props = { performance: Performance; update: (value: Performance) => void; disabled: boolean }

export function PerformSurface({ performance, update, disabled, switchPatch }: Props & { switchPatch?: (direction: number) => void }) {
  const drag = useRef<{ id: number; index: number | null; start: number; x: number; y: number; height: number; gesture: "swipe" | "knob" | null } | null>(null)
  const pending = useRef<Performance | null>(null)
  const scheduled = useRef(0)

  useEffect(() => () => {
    if (scheduled.current) cancelAnimationFrame(scheduled.current)
  }, [])

  useEffect(() => {
    drag.current = null
    pending.current = null
  }, [performance.patch, disabled])

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (disabled || drag.current || event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const index = knobAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, performance.patch)
    if (index === null && !switchPatch) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, index, start: index === null ? 0 : performance.knobs[index], x: event.clientX, y: event.clientY,
      height: Math.max(100, Math.min(switchPatch ? 480 : Infinity, rect.height * .72)), gesture: switchPatch ? null : "knob" }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (disabled || !active || active.id !== event.pointerId) return
    active.gesture ??= performanceGesture(event.clientX - active.x, event.clientY - active.y)
    if (active.gesture !== "knob" || active.index === null) return
    const value = clampKnob(active.start + (active.y - event.clientY) / active.height)
    const knobs = [...performance.knobs]
    knobs[active.index] = value
    pending.current = { patch: performance.patch, knobs }
    if (!scheduled.current) {
      scheduled.current = requestAnimationFrame(() => {
        scheduled.current = 0
        if (pending.current) update(pending.current)
        pending.current = null
      })
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (active?.id !== event.pointerId) return
    drag.current = null
    const dx = event.clientX - active.x
    if (!disabled && event.type === "pointerup" && active.gesture === "swipe" && Math.abs(dx) >= 44) {
      switchPatch?.(dx < 0 ? 1 : -1)
    }
  }

  return <div className="perform-surface" aria-hidden="true" onPointerDown={begin}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} />
}

export function PerformControls({ performance, update, disabled }: Props) {
  const patch = patches[performance.patch as keyof typeof patches]
  const names = [...sharedKnobs, ...patch.center]
  const zones = ["Top left", "Top right", "Bottom left", "Bottom right", "Center left", "Center right"]
  return <section className="perform-controls" aria-label="Performance controls">
    <label><span>Patch</span>
      <select value={performance.patch} disabled={disabled} onChange={(event) => update(createPerformance(event.currentTarget.value))}>
        {patchIds.map((id) => <option key={id} value={id}>{patches[id as keyof typeof patches].label}</option>)}
      </select>
    </label>
    <p>{patch.description}</p>
    <details>
      <summary>Knob guide</summary>
      <p>Drag up or down in a zone on the preview, or use the sliders here.</p>
      <div className="perform-knobs">
        {names.map((name, index) => name ? (
          <label key={zones[index]}><span>{zones[index]} · {name}</span>
            {performance.patch === "noise" && index === 4 ? (
              <select value={noiseTextureIndex(performance.knobs[index])} disabled={disabled}
                onChange={(event) => {
                  const knobs = [...performance.knobs]
                  knobs[index] = Number(event.currentTarget.value) / (noiseTextures.length - 1)
                  update({ patch: performance.patch, knobs })
                }}>
                {noiseTextures.map((label, texture) => <option key={label} value={texture}>{label}</option>)}
              </select>
            ) : <input type="range" min={0} max={1} step={.01} value={performance.knobs[index]}
              disabled={disabled}
              onChange={(event) => {
                const knobs = [...performance.knobs]
                knobs[index] = event.currentTarget.valueAsNumber
                update({ patch: performance.patch, knobs })
              }} />}
          </label>
        ) : null)}
      </div>
    </details>
  </section>
}

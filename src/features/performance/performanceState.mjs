export const patchIds = ["current", "pulse", "prism", "shape", "spiral", "noise"]

export const patches = {
  current: { label: "Current", description: "Stripes drift and bend with the music.", center: ["Stripe Density", "Wave Spacing"], defaults: [.46, .35, .50, .63, .37, .49] },
  pulse: { label: "Pulse", description: "Hits bloom into rings from the center.", center: ["Hit Threshold", null], defaults: [.55, .48, .22, .67, .40, .50] },
  prism: { label: "Prism", description: "Audio pulls colors apart at the edges.", center: ["Stripe Width", null], defaults: [.38, .33, .77, .69, .40, .50] },
  shape: { label: "Shape", description: "A single shape slowly turns and breathes.", center: ["Twist", "Taper"], defaults: [.48, .38, .46, .63, .50, .50] },
  noise: { label: "Noise", description: "Bass gathers Cloud wisps; treble sends gusts. Grain and Cells fill drifting islands.", center: ["Texture", "Scale"], defaults: [.54, .32, .64, .66, .50, .54] },
  spiral: { label: "Spiral", description: "A stream of shapes winds across the screen.", center: ["Tightness", "Radius"], defaults: [.45, .40, .82, .58, .45, .55] },
}

export const sharedKnobs = ["Intensity", "Motion", "Color", "Audio Response"]
export const clampKnob = (value) => Math.min(1, Math.max(0, value))

export const noiseTextures = ["Grain", "Cloud", "Cells"]
export const noiseTextureIndex = (knob) => Math.round(clampKnob(knob) * (noiseTextures.length - 1))

export function createPerformance(patch = "current") {
  return { patch, knobs: [...patches[patch].defaults] }
}

export function readPerformance(value) {
  if (value === null) return null
  if (!value || typeof value !== "object" || !patchIds.includes(value.patch) ||
      !Array.isArray(value.knobs) || value.knobs.length !== 6 ||
      !value.knobs.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1)) return undefined
  return { patch: value.patch, knobs: [...value.knobs] }
}

export function knobAt(x, y, patch) {
  if (y >= .34 && y <= .66 && x >= .25 && x <= .75) {
    const side = x < .5 ? 0 : 1
    return patches[patch].center[side] ? 4 + side : null
  }
  return (y < .5 ? 0 : 2) + (x < .5 ? 0 : 1)
}


export function adjacentPatch(patch, direction) {
  const index = patchIds.indexOf(patch)
  return patchIds[(index + Math.sign(direction) + patchIds.length) % patchIds.length]
}

export function performanceGesture(dx, dy) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return null
  return Math.abs(dx) > Math.abs(dy) ? "swipe" : "knob"
}

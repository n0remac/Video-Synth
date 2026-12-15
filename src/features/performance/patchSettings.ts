import { createDefaultEffectSettings } from "../effects/effectDefinitions.ts"
import type { AudioCircleSettings } from "../network/protocolTypes"
import { createDefaultAudioControlledShapeSettings } from "../shapeGenerator/shapeGeneratorTypes"
import { defaultTriggeredCircleRouting } from "../visualCv/visualCvDefaults"
import { noiseTextureIndex, type readPerformance } from "./performanceState.mjs"

export type Performance = Exclude<ReturnType<typeof readPerformance>, null | undefined>

function hueColor(hue: number, light = .64) {
  const channels = [0, 8, 4].map((n) => {
    const k = (n + hue / 30) % 12
    return Math.round(255 * (light - .82 * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16).padStart(2, "0")
  })
  return "#" + channels.join("")
}

export function getPerformanceSettings(studio: AudioCircleSettings, performance: Performance): AudioCircleSettings {
  const { patch, knobs: [intensity, motion, color, response, left, right] } = performance
  const tint = hueColor(color * 359)
  const shape = createDefaultAudioControlledShapeSettings()
  const effects = createDefaultEffectSettings(defaultTriggeredCircleRouting)
  effects["triggered-circles"].enabled = patch === "pulse"
  const visible = {
    ...studio,
    effects,
    centerShape: shape,
    circleColor: tint,
    circleGrowOnRise: false,
    circleFadeOnFall: false,
    circleShrinkOnFall: false,
    circleLevelControlsSize: false,
    performVisual: { patch, spin: 0, response },
  }

  if (patch === "current" || patch === "prism") {
    const stripes = effects["oscillator-stripes"]
    stripes.enabled = true
    stripes.color = tint
    stripes.parameters.speed = { value: .08 + motion * 1.5, source: "smooth", amount: 0 }
    stripes.parameters.frequency = { value: patch === "current" ? 5 + left * 35 : 17, source: "smooth", amount: 0 }
    stripes.parameters.width = { value: patch === "prism" ? .05 + left * .5 : .29, source: "smooth", amount: 0 }
    stripes.parameters.opacity = { value: .45 + intensity * .5, source: "smooth", amount: patch === "current" ? response * .12 : 0 }
    if (patch === "current") {
      const wave = effects["wave-displacement"]
      wave.enabled = true
      wave.parameters.amplitude = { value: intensity * .074, source: "smooth", amount: response * .38 }
      wave.parameters.wavelength = { value: 3 + (1 - right) * 18, source: "smooth", amount: 0 }
      wave.parameters.rate = { value: .12 + motion * 1.8, source: "smooth", amount: 0 }
    } else {
      const rgb = effects["rgb-split"]
      rgb.enabled = true
      rgb.parameters.separation = { value: intensity * .034, source: "rise", amount: response * .86 }
      rgb.parameters.spin = { value: motion * 105, source: "smooth", amount: 0 }
    }
  }

  if (patch === "noise") {
    const noise = effects["noise-machine"]
    noise.enabled = true
    noise.color = tint
    const values = {
      texture: noiseTextureIndex(left), scale: 18 * Math.pow(2 / 18, right),
      contrast: .5 + intensity * 1.8, speed: motion * motion * 2.2, response,
    }
    for (const [key, value] of Object.entries(values)) {
      noise.parameters[key] = { value, source: "smooth", amount: 0 }
    }
  }

  if (patch === "pulse") {
    Object.assign(visible.performVisual, {
      pulseIntensity: .20 + intensity * .67,
      pulseThreshold: .08 + left * .7,
      pulseMotion: .25 + motion * 1.50,
    })
  }

  if (patch === "shape" || patch === "spiral") {
    shape.enabled = true
    shape.mode = "3d"
    shape.color = tint
    shape.parameters.size = patch === "shape" ? .7 + intensity * 2.1 : .35 + intensity * .38
    if (patch === "shape") {
      shape.parameters.twist = (left - .5) * 150
      shape.parameters.taper = .35 + right * 1.3
      shape.rotation.x = 18
      shape.motionMappings.size = { ...shape.motionMappings.size, enabled: response > 0, source: "smooth", amount: response * .23 }
      visible.performVisual.spin = 4 + motion * 80
    } else {
      shape.positionMode = "spiral"
      Object.assign(shape.spiralMotion, {
        enabled: true, visualize: false,
        pathCount: 3, maxActiveShapes: 18 + Math.round(intensity * 22),
        startRadius: .34 + right * .9, radiusCvAmount: 0,
        degreesPerPulse: 30 + left * 300, moveRate: .35 + motion * 2.75,
        spawnSource: "rise", spawnRateHz: .34 + intensity * 1.1,
      })
    }
  }

  return visible
}

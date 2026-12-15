import type { VisualCvModulationSource, VisualCvTriggerSource, TriggeredCircleVisualCvRouting, VisualCvRouteSignal } from "../visualCv/visualCvTypes"
import { getVisualCvModulationValue } from "../visualCv/visualCvLogic.ts"
import { oscillatorStripes } from "../stage/modules/oscillatorStripes/OscillatorStripesModule.ts"
import { waveDisplacement } from "../stage/modules/waveDisplacement/WaveDisplacementModule.ts"
import { rgbSplit } from "../stage/modules/rgbSplit/RgbSplitModule.ts"
import type { EffectParameterDefinition, NumericEffectDefinition } from "./effectTypes"

import { noiseMachine } from "../stage/modules/noiseMachine/NoiseMachineModule.ts"

export const numericEffectDefinitions = [oscillatorStripes, waveDisplacement, rgbSplit, noiseMachine] as const
export type NumericEffectId = (typeof numericEffectDefinitions)[number]["id"]
export type EffectId = NumericEffectId | "triggered-circles"
export type EffectParameterSetting = { value: number; source: VisualCvModulationSource; amount: number }
export type NumericEffectSettings = { enabled: boolean; color: string; parameters: Record<string, EffectParameterSetting> }
export type TriggeredCirclesEffectSettings = { enabled: boolean; routing: TriggeredCircleVisualCvRouting }
type StoredNumericEffects = Partial<Record<NumericEffectId, NumericEffectSettings>>
export type SignalPaintEffectSettings = StoredNumericEffects & { "triggered-circles": TriggeredCirclesEffectSettings }
type ResolvedEffects = Required<SignalPaintEffectSettings>

export const effectDefinitions = [
  ...numericEffectDefinitions,
  { id: "triggered-circles", label: "Triggered Circles", kind: "trigger", parameters: [] },
] as const

export const modulationSources: readonly VisualCvModulationSource[] = ["level", "rise", "fall", "motion", "smooth", "envelope", "syncSine"]
export const triggerSources: readonly VisualCvTriggerSource[] = ["range", "envelope", "syncSine"]

function numericDefaults(definition: NumericEffectDefinition): NumericEffectSettings {
  return {
    enabled: false,
    color: definition.colorControl?.defaultValue ?? "#ffffff",
    parameters: Object.fromEntries(definition.parameters.map((parameter) => [parameter.key, {
      value: parameter.defaultValue, source: parameter.defaultSource, amount: parameter.defaultAmount,
    }])),
  }
}

export function createDefaultEffectSettings(routing: TriggeredCircleVisualCvRouting): ResolvedEffects {
  return resolveEffectSettings(undefined, routing)
}

export function resolveEffectSettings(settings: SignalPaintEffectSettings | undefined, legacyRouting: TriggeredCircleVisualCvRouting): ResolvedEffects {
  const numeric = Object.fromEntries(numericEffectDefinitions.map((definition) => {
    const defaults = numericDefaults(definition)
    const saved = settings?.[definition.id]
    return [definition.id, saved
      ? { ...saved, parameters: { ...defaults.parameters, ...saved.parameters } }
      : defaults]
  })) as Record<NumericEffectId, NumericEffectSettings>
  return {
    ...numeric,
    "triggered-circles": settings?.["triggered-circles"] ?? { enabled: true, routing: { ...legacyRouting } },
  }
}

export function resolveParameter(setting: EffectParameterSetting, definition: EffectParameterDefinition, signal: VisualCvRouteSignal | null): number {
  const cv = signal ? getVisualCvModulationValue(signal, setting.source) : 0
  return Math.min(definition.max, Math.max(definition.min, setting.value + cv * setting.amount * (definition.max - definition.min)))
}

export function isSignalPaintEffectSettings(value: unknown): value is SignalPaintEffectSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const effects = value as Record<string, unknown>
  for (const definition of effectDefinitions) {
    const item = effects[definition.id]
    // Patches saved before a numeric effect existed simply bypass it.
    if (item === undefined && definition.kind !== "trigger") continue
    if (typeof item !== "object" || item === null || typeof (item as { enabled?: unknown }).enabled !== "boolean") return false
    if (definition.kind === "trigger") {
      const routing = (item as { routing?: Record<string, unknown> }).routing
      if (!routing || !triggerSources.includes(routing.triggerSource as VisualCvTriggerSource) || !["sizeSource", "growSource", "releaseSource"].every((key) => modulationSources.includes(routing[key] as VisualCvModulationSource))) return false
      continue
    }
    const numeric = item as NumericEffectSettings
    if (typeof numeric.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(numeric.color) || typeof numeric.parameters !== "object" || numeric.parameters === null) return false
    for (const parameter of definition.parameters) {
      const setting = numeric.parameters[parameter.key]
      if (setting === undefined) continue
      if (!setting || !Number.isFinite(setting.value) || setting.value < parameter.min || setting.value > parameter.max || !modulationSources.includes(setting.source) || !Number.isFinite(setting.amount) || setting.amount < -1 || setting.amount > 1) return false
    }
  }
  return true
}

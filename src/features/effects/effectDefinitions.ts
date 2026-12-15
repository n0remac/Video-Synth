import type { VisualCvModulationSource, VisualCvTriggerSource, TriggeredCircleVisualCvRouting, VisualCvRouteSignal } from "../visualCv/visualCvTypes"
import { getVisualCvModulationValue } from "../visualCv/visualCvLogic.ts"

export type EffectId = "oscillator-stripes" | "wave-displacement" | "triggered-circles"
export type EffectKind = "generator" | "filter" | "trigger"
export type ParameterKey = "frequency" | "speed" | "width" | "opacity" | "amplitude" | "wavelength" | "rate"
export type EffectParameterDefinition = { key: ParameterKey; label: string; min: number; max: number; step: number; defaultValue: number; defaultSource: VisualCvModulationSource; defaultAmount: number }
export type EffectParameterSetting = { value: number; source: VisualCvModulationSource; amount: number }
export type NumericEffectSettings = { enabled: boolean; color: string; parameters: Record<string, EffectParameterSetting> }
export type TriggeredCirclesEffectSettings = { enabled: boolean; routing: TriggeredCircleVisualCvRouting }
export type SignalPaintEffectSettings = {
  "oscillator-stripes": NumericEffectSettings
  "wave-displacement": NumericEffectSettings
  "triggered-circles": TriggeredCirclesEffectSettings
}

export const effectDefinitions: ReadonlyArray<{ id: EffectId; label: string; kind: EffectKind; parameters: readonly EffectParameterDefinition[] }> = [
  { id: "oscillator-stripes", label: "Oscillator Stripes", kind: "generator", parameters: [
    { key: "frequency", label: "Stripe count", min: 1, max: 80, step: 1, defaultValue: 18, defaultSource: "smooth", defaultAmount: 0.5 },
    { key: "speed", label: "Motion speed", min: -4, max: 4, step: 0.05, defaultValue: 0.5, defaultSource: "rise", defaultAmount: 0.5 },
    { key: "width", label: "Stripe width", min: 0.02, max: 0.9, step: 0.01, defaultValue: 0.28, defaultSource: "envelope", defaultAmount: 0 },
    { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.01, defaultValue: 0.65, defaultSource: "level", defaultAmount: 0.7 },
  ] },
  { id: "wave-displacement", label: "Wave Displacement", kind: "filter", parameters: [
    { key: "amplitude", label: "Displacement", min: 0, max: 0.12, step: 0.001, defaultValue: 0.025, defaultSource: "level", defaultAmount: 0.7 },
    { key: "wavelength", label: "Wave count", min: 1, max: 40, step: 1, defaultValue: 12, defaultSource: "smooth", defaultAmount: 0.4 },
    { key: "rate", label: "Wave speed", min: -5, max: 5, step: 0.05, defaultValue: 0.8, defaultSource: "syncSine", defaultAmount: 0.3 },
  ] },
  { id: "triggered-circles", label: "Triggered Circles", kind: "trigger", parameters: [] },
] as const

export const modulationSources: readonly VisualCvModulationSource[] = ["level", "rise", "fall", "motion", "smooth", "envelope", "syncSine"]
export const triggerSources: readonly VisualCvTriggerSource[] = ["range", "envelope", "syncSine"]

export function createDefaultEffectSettings(routing: TriggeredCircleVisualCvRouting): SignalPaintEffectSettings {
  const numeric = (id: "oscillator-stripes" | "wave-displacement"): NumericEffectSettings => ({
    enabled: false,
    color: id === "oscillator-stripes" ? "#00d1ff" : "#ffffff",
    parameters: Object.fromEntries(effectDefinitions.find((definition) => definition.id === id)!.parameters.map((parameter) => [parameter.key, {
      value: parameter.defaultValue, source: parameter.defaultSource, amount: parameter.defaultAmount,
    }])),
  })
  return {
    "oscillator-stripes": numeric("oscillator-stripes"),
    "wave-displacement": numeric("wave-displacement"),
    "triggered-circles": { enabled: true, routing: { ...routing } },
  }
}

export function resolveEffectSettings(settings: SignalPaintEffectSettings | undefined, legacyRouting: TriggeredCircleVisualCvRouting): SignalPaintEffectSettings {
  return settings ?? createDefaultEffectSettings(legacyRouting)
}

export function resolveParameter(setting: EffectParameterSetting, definition: EffectParameterDefinition, signal: VisualCvRouteSignal | null): number {
  const cv = signal ? getVisualCvModulationValue(signal, setting.source) : 0
  return Math.min(definition.max, Math.max(definition.min, setting.value + cv * setting.amount * (definition.max - definition.min)))
}

export function isSignalPaintEffectSettings(value: unknown): value is SignalPaintEffectSettings {
  if (typeof value !== "object" || value === null) return false
  const effects = value as Record<string, unknown>
  for (const definition of effectDefinitions) {
    const item = effects[definition.id]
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
      if (!setting || !Number.isFinite(setting.value) || setting.value < parameter.min || setting.value > parameter.max || !modulationSources.includes(setting.source) || !Number.isFinite(setting.amount) || setting.amount < -1 || setting.amount > 1) return false
    }
  }
  return true
}

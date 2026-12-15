import type * as THREE from "three"
import type { VisualCvModulationSource } from "../visualCv/visualCvTypes"

export type EffectParameterDefinition = {
  key: string; label: string; min: number; max: number; step: number
  defaultValue: number; defaultSource: VisualCvModulationSource; defaultAmount: number
}

export type EffectViewport = { width: number; height: number; pixelRatio: number }
export type EffectContext = {
  three: typeof THREE
  scene: THREE.Scene
  world: { worldWidth: number; worldHeight: number }
}
export type EffectAudioBands = Readonly<{ bass: number; high: number }>
export type EffectFrame = {
  audioBands?: EffectAudioBands
  enabled: boolean
  color: string
  values: Readonly<Record<string, number>>
}
export type EffectRuntime = {
  update(frame: EffectFrame, dt: number): void
  resize?(viewport: EffectViewport): void
  dispose?(): void
}
export type NumericEffectDefinition = {
  id: string
  label: string
  parameters: readonly EffectParameterDefinition[]
  colorControl?: { label: string; defaultValue: string }
} & (
  | { kind: "generator"; create(context: EffectContext): EffectRuntime }
  | { kind: "filter"; order: number; create(context: EffectContext): EffectRuntime & {
    material: THREE.ShaderMaterial
    setInput(texture: THREE.Texture): void
  } }
)

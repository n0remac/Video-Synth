import * as THREE from "three"
import { numericEffectDefinitions, resolveParameter, type NumericEffectId, type NumericEffectSettings } from "../../effects/effectDefinitions"
import type { EffectAudioBands, EffectContext, EffectRuntime, EffectViewport, NumericEffectDefinition } from "../../effects/effectTypes"
import type { VisualCvRouteSignal } from "../../visualCv/visualCvTypes"
import { orderFilters, filterSteps } from "./filterOrder.ts"

type RegisteredEffect = NumericEffectDefinition & { id: NumericEffectId }
type Entry = { id: NumericEffectId; definition: NumericEffectDefinition; runtime: EffectRuntime; enabled: boolean }
type FilterRuntime = ReturnType<Extract<NumericEffectDefinition, { kind: "filter" }>["create"]>
type FilterEntry = { entry: Entry; order: number; runtime: FilterRuntime }

export class StageEffects {
  private readonly entries: Entry[] = []
  private readonly filters: FilterEntry[]
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null
  private readonly filterScene = new THREE.Scene()
  private readonly filterCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget | null] | null = null
  private viewport: EffectViewport

  constructor(context: EffectContext, viewport: EffectViewport) {
    this.viewport = viewport
    const filters: FilterEntry[] = []
    const definitions: readonly RegisteredEffect[] = numericEffectDefinitions
    for (const definition of definitions) {
      if (definition.kind === "filter") {
        const runtime = definition.create(context)
        const entry = { id: definition.id, definition, runtime, enabled: false }
        this.entries.push(entry)
        filters.push({ entry, order: definition.order, runtime })
      } else {
        this.entries.push({ id: definition.id, definition, runtime: definition.create(context), enabled: false })
      }
    }
    this.filters = orderFilters(filters)
    this.quad = filters.length ? new THREE.Mesh(new THREE.PlaneGeometry(2, 2), filters[0].runtime.material) : null
    if (this.quad) {
      this.quad.frustumCulled = false
      this.filterScene.add(this.quad)
    }
    this.resize(viewport)
  }

  private targetSize() {
    const { width, height, pixelRatio } = this.viewport
    const ratio = Math.min(pixelRatio, 2)
    return [Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio))] as const
  }

  resize(viewport: EffectViewport) {
    this.viewport = viewport
    for (const target of this.targets ?? []) target?.setSize(...this.targetSize())
    for (const { runtime } of this.entries) runtime.resize?.(viewport)
  }

  update(
    routes: ReadonlyMap<string, Readonly<Record<NumericEffectId, NumericEffectSettings>>>,
    signals: ReadonlyMap<string, VisualCvRouteSignal>,
    dt: number,
    audioBands?: EffectAudioBands,
  ) {
    for (const entry of this.entries) {
      let settings: NumericEffectSettings | undefined
      let signal: VisualCvRouteSignal | null = null
      // A show uses one route. In legacy multi-route mode the first enabled route owns the effect.
      for (const [routeId, effects] of routes) {
        const effect = effects[entry.id]
        if (effect.enabled) {
          settings = effect
          signal = signals.get(routeId) ?? null
          break
        }
      }
      if (!settings) {
        if (entry.enabled) entry.runtime.update({ enabled: false, color: "#ffffff", values: {} }, dt)
        entry.enabled = false
        continue
      }
      entry.enabled = true
      const values = Object.fromEntries(entry.definition.parameters.map((parameter) => [
        parameter.key, resolveParameter(settings.parameters[parameter.key], parameter, signal),
      ]))
      entry.runtime.update({ enabled: true, color: settings.color, values, audioBands }, dt)
    }
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const activeFilters = this.filters.filter(({ entry }) => entry.enabled)
    if (!this.quad || !activeFilters.length) {
      renderer.render(scene, camera)
      return
    }
    const quad = this.quad
    const finalTarget = renderer.getRenderTarget()
    const targets = this.targets ??= [new THREE.WebGLRenderTarget(...this.targetSize()), null]
    if (activeFilters.length > 1 && !targets[1]) {
      targets[1] = new THREE.WebGLRenderTarget(...this.targetSize(), { depthBuffer: false })
    }
    try {
      renderer.setRenderTarget(targets[0])
      renderer.render(scene, camera)
      for (const { filter, input, output } of filterSteps(activeFilters)) {
        filter.runtime.setInput(targets[input]!.texture)
        quad.material = filter.runtime.material
        renderer.setRenderTarget(output === null ? finalTarget : targets[output])
        renderer.render(this.filterScene, this.filterCamera)
      }
    } finally {
      renderer.setRenderTarget(finalTarget)
    }
  }

  dispose() {
    for (const target of this.targets ?? []) target?.dispose()
    this.quad?.geometry.dispose()
    for (const { runtime } of this.entries) runtime.dispose?.()
  }
}

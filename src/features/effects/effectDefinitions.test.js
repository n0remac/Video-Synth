import assert from "node:assert/strict"
import { test } from "node:test"
import { createDefaultEffectSettings, effectDefinitions, isSignalPaintEffectSettings, resolveEffectSettings, resolveParameter } from "./effectDefinitions.ts"
import { defaultTriggeredCircleRouting } from "../visualCv/visualCvDefaults.ts"

test("effect IDs and defaults remain stable for saved patches", () => {
  assert.deepEqual(effectDefinitions.map(({ id }) => id), ["oscillator-stripes", "wave-displacement", "rgb-split", "noise-machine", "triggered-circles"])
  const effects = createDefaultEffectSettings(defaultTriggeredCircleRouting)
  assert.equal(isSignalPaintEffectSettings(effects), true)
  assert.equal(effects["triggered-circles"].enabled, true)
  assert.equal(effects["oscillator-stripes"].enabled, false)
  assert.equal(effects["wave-displacement"].enabled, false)
})

test("old patches retain their circle routing and bypass new effects", () => {
  const legacyRouting = { ...defaultTriggeredCircleRouting, triggerSource: "envelope" }
  const effects = resolveEffectSettings(undefined, legacyRouting)
  assert.deepEqual(effects["triggered-circles"].routing, legacyRouting)
  assert.equal(effects["oscillator-stripes"].enabled, false)
  assert.equal(effects["wave-displacement"].enabled, false)
})

test("effect validation rejects unsafe parameters and CV routing", () => {
  const effects = createDefaultEffectSettings(defaultTriggeredCircleRouting)
  effects["wave-displacement"].parameters.amplitude.value = 2
  assert.equal(isSignalPaintEffectSettings(effects), false)
  effects["wave-displacement"].parameters.amplitude.value = 0.025
  effects["triggered-circles"].routing.triggerSource = "invalid"
  assert.equal(isSignalPaintEffectSettings(effects), false)
})

test("CV mapping clips to parameter bounds", () => {
  const definition = effectDefinitions[1].parameters[0]
  const signal = { level: 1 }
  assert.equal(resolveParameter({ value: 0.1, source: "level", amount: 1 }, definition, signal), definition.max)
  assert.equal(resolveParameter({ value: 0, source: "level", amount: -1 }, definition, signal), definition.min)
})

test("a pre-RGB patch keeps enabled effects and defaults RGB Split off", () => {
  const effects = createDefaultEffectSettings(defaultTriggeredCircleRouting)
  effects["wave-displacement"].enabled = true
  delete effects["rgb-split"]
  assert.equal(isSignalPaintEffectSettings(effects), true)
  const resolved = resolveEffectSettings(effects, defaultTriggeredCircleRouting)
  assert.equal(resolved["wave-displacement"].enabled, true)
  assert.equal(resolved["rgb-split"].enabled, false)
  assert.equal(resolved["noise-machine"].enabled, false)
  assert.equal(resolved["rgb-split"].parameters.separation.source, "rise")
})

test("RGB Split parameters must stay in the registered bounds", () => {
  const effects = createDefaultEffectSettings(defaultTriggeredCircleRouting)
  effects["rgb-split"].parameters.separation.value = 0.061
  assert.equal(isSignalPaintEffectSettings(effects), false)
})

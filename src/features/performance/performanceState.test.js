import assert from "node:assert/strict"
import { test } from "node:test"
import { createPerformance, knobAt, noiseTextureIndex, patchIds, patches, readPerformance } from "./performanceState.mjs"

test("six known patches start with six bounded independent knob values", () => {
  assert.deepEqual(patchIds, ["current", "pulse", "prism", "shape", "spiral", "noise"])
  for (const id of patchIds) {
    const state = createPerformance(id)
    assert.deepEqual(readPerformance(state), state)
    state.knobs[0] = 1
    assert.notEqual(patches[id].defaults[0], 1)
  }
  assert.equal(readPerformance(null), null)
  assert.equal(readPerformance({ patch: "other", knobs: [0, 0, 0, 0, 0, 0] }), undefined)
  assert.equal(readPerformance({ patch: "shape", knobs: [2, 0, 0, 0, 0, 0] }), undefined)
})

test("outer zones are stable and the unused center-right zone is inert", () => {
  for (const id of patchIds) {
    assert.equal(knobAt(.1, .1, id), 0)
    assert.equal(knobAt(.9, .1, id), 1)
    assert.equal(knobAt(.1, .9, id), 2)
    assert.equal(knobAt(.9, .9, id), 3)
    assert.equal(knobAt(.4, .5, id), 4)
  }
  assert.equal(knobAt(.6, .5, "pulse"), null)
  assert.equal(knobAt(.6, .5, "prism"), null)
  assert.equal(knobAt(.6, .5, "shape"), 5)
  assert.equal(knobAt(.6, .5, "noise"), 5)
})

test("noise texture has three stable stops and opens on Cloud", () => {
  assert.equal(noiseTextureIndex(createPerformance("noise").knobs[4]), 1)
  assert.deepEqual([0, .24, .25, .5, .74, .75, 1].map(noiseTextureIndex), [0, 0, 1, 1, 1, 2, 2])
})

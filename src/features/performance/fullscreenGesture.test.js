import assert from "node:assert/strict"
import { test } from "node:test"
import { adjacentPatch, performanceGesture } from "./performanceState.mjs"

test("fullscreen swipes wrap the patch picker in either direction", () => {
  assert.equal(adjacentPatch("current", -1), "noise")
  assert.equal(adjacentPatch("noise", 1), "current")
  assert.equal(adjacentPatch("pulse", 1), "prism")
})
test("horizontal switching and vertical knob drags are distinct", () => {
  assert.equal(performanceGesture(9, -9), null)
  assert.equal(performanceGesture(-48, 12), "swipe")
  assert.equal(performanceGesture(12, -48), "knob")
})

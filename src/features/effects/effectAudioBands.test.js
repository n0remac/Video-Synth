import assert from "node:assert/strict"
import { test } from "node:test"
import { getEffectAudioBands } from "./effectAudioBands.ts"

test("the noise band's inputs separate kick frequencies and treble", () => {
  const frame = { low: .3, high: .4, wledAudio: { bands: Array(16).fill(0) } }
  frame.wledAudio.bands.fill(1, 0, 3)
  assert.deepEqual(getEffectAudioBands(frame), { bass: 1, high: 0 })
  frame.wledAudio.bands.fill(0).fill(1, 11)
  assert.deepEqual(getEffectAudioBands(frame), { bass: 0, high: 1 })
  const fallback = getEffectAudioBands({ low: 1, high: .5 })
  assert.deepEqual(fallback, { bass: 1, high: .25 })
})

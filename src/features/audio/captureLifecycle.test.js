import test from "node:test"
import assert from "node:assert/strict"
import { createCaptureLifecycle } from "./captureLifecycle.mjs"

test("a pending microphone permission result is released after Stop Audio", () => {
  const lifecycle = createCaptureLifecycle()
  const request = lifecycle.begin()
  lifecycle.stop()
  let stopped = 0
  assert.equal(lifecycle.acceptStream(request, { getTracks: () => [{ stop() { stopped++ } }] }), false)
  assert.equal(stopped, 1)
})

test("only the latest microphone request can become active", () => {
  const lifecycle = createCaptureLifecycle()
  const first = lifecycle.begin()
  const second = lifecycle.begin()
  assert.equal(lifecycle.isCurrent(first), false)
  assert.equal(lifecycle.isCurrent(second), true)
})

import test from "node:test"
import assert from "node:assert/strict"
import { createShowRegistry, createShowStateStore } from "./showSessions.mjs"

test("show capabilities are isolated and scoped by role", () => {
  const registry = createShowRegistry()
  const first = registry.create()
  const second = registry.create()
  assert.notEqual(first.id, second.id)
  assert.equal(registry.authorize(first.id, first.viewKey, "stage"), first)
  assert.equal(registry.authorize(first.id, first.viewKey, "audio"), null)
  assert.equal(registry.authorize(first.id, first.controllerKey, "producer"), null)
  assert.equal(registry.authorize(first.id, first.controllerKey, "audio"), first)
  assert.equal(registry.authorize(second.id, first.hostKey, "producer"), null)
  assert.equal(registry.authorize(first.id, "wrong", "stage"), null)
})

test("producer lease allows reconnect after disconnect", () => {
  const registry = createShowRegistry()
  const show = registry.create()
  const first = {}
  const second = {}
  assert.equal(registry.claimProducer(show, first), true)
  assert.equal(registry.claimProducer(show, second), false)
  registry.releaseProducer(show, first)
  assert.equal(registry.claimProducer(show, second), true)
  registry.releaseProducer(show, first)
  assert.equal(show.producer, second)
})

test("audio settings and reconnect snapshots stay inside their show", () => {
  const state = createShowStateStore()
  const first = state.getOrCreate("first", "default", () => ({ settings: { gain: 1 }, updatedAt: 1 }))
  const second = state.getOrCreate("second", "default", () => ({ settings: { gain: 1 }, updatedAt: 1 }))
  state.set("first", "default", { settings: { gain: 3 }, updatedAt: 2 })
  assert.equal(state.getOrCreate("first", "default", () => null).settings.gain, 3)
  assert.equal(state.getOrCreate("second", "default", () => null).settings.gain, 1)
  assert.notEqual(first, second)
  assert.deepEqual(state.summaries("first"), [{ audioInstanceId: "default", updatedAt: 2 }])
  state.delete("first", "default")
  assert.deepEqual(state.summaries("first"), [])
  assert.equal(state.summaries("second").length, 1)
})

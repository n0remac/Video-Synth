import assert from "node:assert/strict"
import { test } from "node:test"
import * as three from "three"
import { noiseMachine } from "./NoiseMachineModule.ts"

test("Noise renders the requested texture and separates audio gestures", () => {
  const scene = new three.Scene()
  const world = { worldWidth: 16, worldHeight: 9 }
  const runtime = noiseMachine.create({ three, scene, world })
  const mesh = scene.children[0]
  const u = mesh.material.uniforms
  const frame = {
    enabled: true, color: "#557fe8",
    values: { texture: 1, scale: 5, contrast: 1.35, speed: 0, response: 1 },
    audioBands: { bass: 1, high: 0 },
  }
  runtime.update(frame, .05)
  assert.ok(mesh.visible)
  assert.equal(u.uTexture.value, 1)
  runtime.update(frame, .05)
  assert.ok(u.uBass.value > .4)
  assert.equal(u.uHigh.value, 0)
  assert.equal(u.uTime.value, 0)
  const next = { ...frame, values: { ...frame.values, texture: 2 }, audioBands: { bass: 0, high: 1 } }
  runtime.update(next, .05)
  assert.ok(u.uTexture.value > 1 && u.uTexture.value < 2)
  assert.ok(u.uHigh.value > .5)
  assert.ok(u.uBass.value < .4)
  for (let i = 0; i < 4; i++) runtime.update(next, .05)
  assert.equal(u.uTexture.value, 2)
  runtime.update({ ...next, values: { ...next.values, response: 0 } }, .05)
  assert.equal(u.uBass.value, 0)
  assert.equal(u.uHigh.value, 0)
  runtime.update({ enabled: false, color: "#ffffff", values: {} }, .05)
  assert.equal(mesh.visible, false)
  runtime.dispose()
  assert.equal(scene.children.length, 0)
})

test("the shared Noise clock pauses and changes speed without jumping", () => {
  const scene = new three.Scene()
  const runtime = noiseMachine.create({ three, scene, world: { worldWidth: 16, worldHeight: 9 } })
  const uniforms = scene.children[0].material.uniforms
  const frame = {
    enabled: true, color: "#557fe8",
    values: { texture: 1, scale: 5, contrast: 1.35, speed: .5, response: 0 },
  }
  runtime.update(frame, .05)
  assert.equal(uniforms.uTime.value, .025)
  const firstCloudTime = uniforms.uCloudTime.value
  const firstGroupTime = uniforms.uGroupTime.value
  assert.ok(firstGroupTime > 0)
  runtime.update({ ...frame, values: { ...frame.values, texture: 0, scale: 18, speed: 0 } }, .05)
  assert.equal(uniforms.uTime.value, .025)
  assert.equal(uniforms.uGroupTime.value, firstGroupTime)
  assert.ok(uniforms.uCloudTime.value > firstCloudTime, "cloud density evolves without wind")
  runtime.update({ ...frame, values: { ...frame.values, texture: 2, speed: 1 } }, .05)
  assert.ok(Math.abs(uniforms.uTime.value - .075) < 1e-9)
  assert.ok(uniforms.uGroupTime.value > firstGroupTime)
  assert.ok(uniforms.uGroupTime.value < uniforms.uTime.value)
  runtime.dispose()
})

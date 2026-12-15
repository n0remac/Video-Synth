import assert from "node:assert/strict"
import { test } from "node:test"
import { createCloudWeather, stepCloudWeather } from "./cloudWeather.mjs"

const step = (state, count, bass = 0, treble = 0, response = 1) => {
  for (let i = 0; i < count; i++) stepCloudWeather(state, bass, treble, response, .02)
}
const map = (state, key) => state.lanes.map(lane => lane[key])

test("a bass onset deposits density that holds through silence and only then disperses", () => {
  const weather = createCloudWeather()
  step(weather, 1, .42)
  const density = map(weather, "density")
  assert.ok(density[1] > density[0] && density[0] > 0)
  assert.deepEqual(map(weather, "forward"), [0, 0, 0])
  step(weather, 52)
  assert.deepEqual(map(weather, "density"), density)
  step(weather, 150)
  assert.ok(weather.lanes[1].density > 0 && weather.lanes[1].density < density[1])
  step(weather, 1, .42)
  assert.ok(weather.gathers === 2)
})

test("a treble gust leaves forward displacement after its speed fades", () => {
  const weather = createCloudWeather()
  step(weather, 1, 0, .56)
  let previous = map(weather, "forward")
  assert.ok(previous[1] > previous[0] && previous[0] > 0)
  assert.deepEqual(map(weather, "density"), [0, 0, 0])
  for (let i = 0; i < 400; i++) {
    step(weather, 1)
    const next = map(weather, "forward")
    assert.ok(next.every((distance, lane) => distance >= previous[lane]))
    previous = next
  }
  assert.ok(weather.lanes.every(lane => lane.forwardRate < 1e-10))
  assert.ok(weather.lanes[1].forward > .1)
  step(weather, 1, 0, .56)
  assert.ok(weather.lanes[0].sidewaysRate < 0 && weather.lanes[0].forwardRate > 0)
})

test("zero response blocks both kinds of onset", () => {
  const weather = createCloudWeather()
  step(weather, 48, 1, 1, 0)
  assert.equal(weather.gathers, 0)
  assert.equal(weather.gusts, 0)
  assert.deepEqual(map(weather, "density"), [0, 0, 0])
  assert.deepEqual(map(weather, "forward"), [0, 0, 0])
})

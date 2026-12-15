import assert from "node:assert/strict"
import { test } from "node:test"
import { filterSteps, orderFilters } from "./filterOrder.ts"

test("filters run in explicit order without sampling their output target", () => {
  const effects = [{ order: 20, id: "rgb" }, { order: 10, id: "wave" }, { order: 30, id: "next" }]
  const steps = filterSteps(orderFilters(effects))
  assert.deepEqual(steps.map(({ filter, input, output }) => [filter.id, input, output]), [
    ["wave", 0, 1], ["rgb", 1, 0], ["next", 0, null],
  ])
  assert.equal(effects[0].id, "rgb")
  assert.deepEqual(filterSteps([]), [])
  assert.deepEqual(filterSteps(["only"]), [{ filter: "only", input: 0, output: null }])
})

import assert from "node:assert/strict"
import { test } from "node:test"
import { createMaterial, growMaterial, materialSize, stepMaterial } from "./noiseMaterials.mjs"
const occupied = s => s.ages.reduce((n,a)=>n+(a>0),0)

test("Cells grows by recruiting neighbors, not by sweeping a mask across the grid", () => {
  const s=createMaterial("cells"), before=s.ages.slice()
  growMaterial(s,15)
  const added=s.ages.reduce((n,a,i)=>n+(a>0&&!before[i]),0)
  assert.equal(added,15)
  for (let i=0;i<s.ages.length;i++) {
    if (!s.ages[i] || before[i]) continue
    assert.ok([i-1,i+1,i-materialSize,i+materialSize].some(j=>before[j]>0))
  }
})

test("bass growth persists and a Cells gust coasts without recoil", () => {
  const s=createMaterial("cells"), start=occupied(s)
  stepMaterial(s,1,0,1,0,.02)
  const formed=occupied(s)
  assert.ok(formed>start)
  for (let i=0;i<40;i++) stepMaterial(s,0,0,1,0,.02)
  assert.ok(occupied(s)>=formed)
  stepMaterial(s,0,1,1,0,.02)
  const after=s.push
  for (let i=0;i<200;i++) {
    const prev=s.push
    stepMaterial(s,0,0,1,0,.02)
    assert.ok(s.push>=prev)
  }
  assert.ok(s.push>after && s.velocity<1e-6)
})

test("Pixels throw discrete sparks that keep moving after treble; mute makes none", () => {
  const s=createMaterial("pixels")
  stepMaterial(s,0,1,0,0,.02)
  assert.equal(s.sparks.length,0)
  for(let i=0;i<30;i++) stepMaterial(s,0,0,1,0,.02)
  stepMaterial(s,0,1,1,0,.02)
  assert.ok(s.sparks.length>0)
  const p=s.sparks[0], x=p.x
  for(let i=0;i<10;i++) stepMaterial(s,0,0,1,0,.02)
  assert.equal(p.x,(x+1)%materialSize)
})

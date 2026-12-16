export const materialSize = 32
const area = materialSize ** 2
const index = (x, y) => ((y + materialSize) % materialSize) * materialSize + ((x + materialSize) % materialSize)
const neighbors = [[1,0], [-1,0], [0,1], [0,-1]]

export function createMaterial(kind) {
  const state = { kind, seed: kind === "cells" ? 631 : 217, tick: 0, elapsed: 0,
    ages: new Uint8Array(area), image: new Uint8Array(area), sparks: [],
    bassFloor: 0, highFloor: 0, bassWait: 0, highWait: 0,
    push: 0, rise: 0, velocity: 0, sideways: 0, gusts: 0 }
  for (const [x,y] of [[14,10],[11,15],[16,17],[19,16],[18,22],[22,12],[9,19],[23,20],[13,22]]) {
    for (const [dx,dy] of [[0,0],[1,0],[0,1]]) state.ages[index(x+dx,y+dy)] = 23
  }
  paint(state)
  return state
}

function random(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0
  return s.seed / 4294967296
}
export function growMaterial(s, count) {
  const frontier = [], seen = new Uint8Array(area)
  for (let i=0;i<area;i++) {
    if (s.ages[i] < 9) continue
    const x=i%materialSize, y=Math.floor(i/materialSize)
    for (const [dx,dy] of neighbors) {
      const j=index(x+dx,y+dy)
      if (!s.ages[j] && !seen[j]) { seen[j]=1; frontier.push(j) }
    }
  }
  for (let n=0; n<count && frontier.length;n++) {
    const k=Math.floor(random(s)*frontier.length)
    s.ages[frontier[k]]=22+Math.floor(random(s)*23)
    const last=frontier.pop()
    if (k < frontier.length) frontier[k]=last
  }
}
function spark(s, strength) {
  const sign = (++s.gusts % 2) ? 1 : -1
  for (let i=0;i<area && s.sparks.length<80;i++) {
    if (s.ages[i]<12 || random(s)>.2*strength) continue
    const x=i%materialSize,y=Math.floor(i/materialSize)
    if (s.ages[index(x+1,y)]) continue
    s.sparks.push({x,y,dy:sign,life:6+Math.floor(strength*6)})
  }
}
function paint(s) {
  for (let i=0;i<area;i++) s.image[i]=Math.round(Math.min(1,s.ages[i]/12)*220)
  for (const p of s.sparks) {
    const i=index(p.x,p.y)
    s.image[i]=Math.max(s.image[i], Math.min(255,p.life*34))
  }
}

export function stepMaterial(s, bass, high, response, speed, dt) {
  let dirty=false
  s.bassWait=Math.max(0,s.bassWait-dt)
  s.highWait=Math.max(0,s.highWait-dt)
  if (response>0 && !s.bassWait && bass>.027 && bass-s.bassFloor>.017) {
    growMaterial(s,Math.ceil((3+bass*32)*response))
    s.bassWait=.27
    dirty=true
  }
  if (response>0 && !s.highWait && high>.020 && high-s.highFloor>.014) {
    const strength=response*Math.min(1,.5+high*1.8)
    if (s.kind==="pixels") spark(s,strength)
    else {
      s.velocity=Math.min(1,s.velocity+.64*strength)
      s.sideways += (++s.gusts % 2 ? 1 : -1)*.24*strength
    }
    s.highWait=.18
    dirty=true
  }
  const amount=1-Math.exp(-dt*3.5)
  s.bassFloor+=(bass-s.bassFloor)*amount
  s.highFloor+=(high-s.highFloor)*amount
  const coast=Math.exp(-dt*4.4)
  s.push+=s.velocity*(1-coast)/4.4
  s.rise+=s.sideways*(1-coast)/4.4
  s.velocity*=coast
  s.sideways*=coast
  s.elapsed+=dt
  const interval=.18/(1+speed*.38)
  if (s.elapsed >= interval) {
    s.elapsed-=interval
    s.tick++
    for (let i=0;i<area;i++) if (s.ages[i]) s.ages[i]--
    growMaterial(s, 2+Math.floor(speed*3))
    if (s.tick % 12 === 0) {
      const x=8+Math.floor(random(s)*17), y=7+Math.floor(random(s)*19)
      const i=index(x,y)
      if (!s.ages[i]) s.ages[i]=26
    }
    for (const p of s.sparks) {
      p.x=(p.x+1)%materialSize
      if (p.life%3===0) p.y=(p.y+p.dy+materialSize)%materialSize
      p.life--
    }
    s.sparks=s.sparks.filter(p=>p.life>0)
    dirty=true
  }
  if (dirty) paint(s)
  return dirty
}

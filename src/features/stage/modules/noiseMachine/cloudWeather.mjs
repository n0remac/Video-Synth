const makeLane = () => ({ density: 0, hold: 0, forward: 0, sideways: 0, forwardRate: 0, sidewaysRate: 0 })
const laneOrder = [1, 0, 2, 0, 1, 2]

export function createCloudWeather() {
  return {
    lanes: [makeLane(), makeLane(), makeLane()],
    bassFloor: 0, trebleFloor: 0,
    bassCooldown: 0, trebleCooldown: 0,
    gathers: 0, gusts: 0,
  }
}

export function stepCloudWeather(state, bass, treble, response, dt) {
  state.bassCooldown = Math.max(0, state.bassCooldown - dt)
  state.trebleCooldown = Math.max(0, state.trebleCooldown - dt)
  const gather = response > 0 && state.bassCooldown === 0 && bass > .027 && bass - state.bassFloor > .017
  const gust = response > 0 && state.trebleCooldown === 0 && treble > .020 && treble - state.trebleFloor > .014
  const follow = 1 - Math.exp(-dt * 3.5)
  state.bassFloor += (bass - state.bassFloor) * follow
  state.trebleFloor += (treble - state.trebleFloor) * follow

  if (gather) {
    const center = laneOrder[state.gathers++ % laneOrder.length]
    const dose = .18 * response * Math.min(1, .47 + bass * 1.6)
    state.bassCooldown = .28
    for (const [i, lane] of state.lanes.entries()) {
      const weight = Math.abs(center - i) === 0 ? 1 : Math.abs(center - i) === 1 ? .54 : .20
      lane.density = Math.min(.25, lane.density + dose * weight)
      lane.hold = Math.max(lane.hold, 1.35 + weight * .40)
    }
  }
  if (gust) {
    const event = state.gusts++
    const center = laneOrder[event % laneOrder.length]
    const sign = event % 2 ? -1 : 1
    const kick = .63 * response * Math.min(1, .45 + treble * 1.85)
    const lag = Math.min(...state.lanes.map(lane => lane.forward))
    state.trebleCooldown = .17
    for (const [i, lane] of state.lanes.entries()) {
      const focus = i === center ? 1 : .48
      // Limit accumulated shear between lanes, but never pull a lane backwards.
      const spread = Math.max(0, 1 - (lane.forward - lag) / .26)
      lane.forwardRate = Math.min(1.03, lane.forwardRate + kick * (.48 + .52 * focus * spread))
      lane.sidewaysRate += sign * kick * focus * .46
    }
  }

  const gustDecay = Math.exp(-dt * 4.4)
  const travel = (1 - gustDecay) / 4.4
  for (const lane of state.lanes) {
    // Density is held after a beat, then dissipates on its own slower timer.
    const decayTime = Math.max(0, dt - lane.hold)
    lane.hold = Math.max(0, lane.hold - dt)
    lane.density *= Math.exp(-decayTime / 5.4)

    lane.forward += lane.forwardRate * travel
    lane.sideways = Math.max(-.30, Math.min(.30, lane.sideways + lane.sidewaysRate * travel))
    lane.forwardRate *= gustDecay
    lane.sidewaysRate *= gustDecay
  }
}

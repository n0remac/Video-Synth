import { createPerformance } from "../features/performance/performanceState.mjs"
import { randomBytes } from "node:crypto"

const token = () => randomBytes(24).toString("base64url")

const hostRoles = new Set([
  "producer",
  "stage",
  "audio",
  "audio-patches",
  "controller",
  "color",
  "songs",
  "wled",
])
const controllerRoles = new Set(["audio", "audio-patches", "controller", "color"])

export function createShowRegistry() {
  const shows = new Map()

  function create() {
    const show = {
      id: token(),
      hostKey: token(),
      controllerKey: token(),
      viewKey: token(),
      producer: null,
      performance: createPerformance(),
      createdAt: Date.now(),
    }
    shows.set(show.id, show)
    return show
  }

  function authorize(id, key, role) {
    const show = shows.get(id)
    if (!show || typeof key !== "string") return null
    if (key === show.hostKey) return hostRoles.has(role) ? show : null
    if (key === show.controllerKey) return controllerRoles.has(role) ? show : null
    if (key === show.viewKey) return role === "stage" ? show : null
    return null
  }

  function claimProducer(show, socket) {
    if (show.producer && show.producer !== socket) return false
    show.producer = socket
    return true
  }

  function releaseProducer(show, socket) {
    if (show.producer === socket) show.producer = null
  }

  return { create, authorize, claimProducer, releaseProducer }
}

export function createShowStateStore() {
  const byShow = new Map()

  function instances(showId) {
    let entries = byShow.get(showId)
    if (!entries) {
      entries = new Map()
      byShow.set(showId, entries)
    }
    return entries
  }

  return {
    getOrCreate(showId, instanceId, createState) {
      const entries = instances(showId)
      if (!entries.has(instanceId)) entries.set(instanceId, createState())
      return entries.get(instanceId)
    },
    set(showId, instanceId, state) {
      instances(showId).set(instanceId, state)
    },
    delete(showId, instanceId) {
      instances(showId).delete(instanceId)
    },
    summaries(showId) {
      return Array.from(instances(showId).entries())
        .map(([audioInstanceId, state]) => ({
          audioInstanceId,
          updatedAt: state.updatedAt,
        }))
        .sort((left, right) => right.updatedAt - left.updatedAt)
    },
  }
}

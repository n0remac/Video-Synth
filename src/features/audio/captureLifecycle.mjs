export function createCaptureLifecycle() {
  let generation = 0
  return {
    begin() { return ++generation },
    stop() { generation += 1 },
    isCurrent(value) { return value === generation },
    acceptStream(value, stream) {
      if (value === generation) return true
      stream.getTracks().forEach((track) => track.stop())
      return false
    },
  }
}

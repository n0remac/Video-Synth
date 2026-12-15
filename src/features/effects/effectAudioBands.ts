import type { AudioAnalysisFrame } from "../network/protocolTypes"
import type { EffectAudioBands } from "./effectTypes"

export function getEffectAudioBands(frame: Pick<AudioAnalysisFrame, "low" | "high" | "wledAudio">): EffectAudioBands {
  // The analysis packet already includes frequency buckets, independent of whether WLED output is enabled.
  const b = frame.wledAudio?.bands
  const bass = b ? (b[0] + b[1] + b[2]) / 3 : frame.low
  const high = b ? (b[11] + b[12] + b[13] + b[14] + b[15]) / 5 : frame.high
  return { bass: bass * bass, high: high * high }
}

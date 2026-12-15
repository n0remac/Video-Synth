import { createCloudWeather, stepCloudWeather } from "./cloudWeather.mjs"
import type { NumericEffectDefinition } from "../../../effects/effectTypes"

const fragmentShader = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor, uCloudGather, uCloudGustForward, uCloudGustSide;
uniform float uAspect, uTime, uGroupTime, uCloudTime, uTexture, uScale, uContrast, uBass, uHigh;

float hash31(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float field(vec2 p, float z) {
  vec2 i = floor(p);
  vec2 f = smoothstep(vec2(0.), vec2(1.), fract(p));
  float a = hash31(vec3(i, z));
  float b = hash31(vec3(i + vec2(1., 0.), z));
  float c = hash31(vec3(i + vec2(0., 1.), z));
  float d = hash31(vec3(i + vec2(1.), z));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// An interpolated time coordinate, not a fresh seed on each frame.
float evolvingField(vec2 p, float t) {
  float slice = floor(t);
  return mix(field(p, slice), field(p, slice + 1.), smoothstep(0., 1., fract(t)));
}

float groupMask(vec2 uv, float time) {
  // Low spatial frequency gives neighboring pixels a shared silhouette.
  // Time evolves this silhouette in place instead of panning it across the screen.
  vec2 p = uv * 3.65 + vec2(12.7, 19.3);
  p += .22 * sin(p.yx * vec2(1.67, 1.92));
  float density = evolvingField(p, 7.35 + time);
  return smoothstep(.46, .60, density);
}

float grain(vec2 p, float t) {
  float phase = fract(t);
  return mix(hash31(vec3(floor(p), floor(t))),
             hash31(vec3(floor(p), floor(t) + 1.)), smoothstep(0., 1., phase));
}
float cells(vec2 p) {
  vec2 square = floor(p);
  vec2 f = fract(p);
  float nearest = 9., next = 9.;
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      vec2 g = vec2(float(x), float(y));
      vec2 id = square + g;
      vec2 seed = .23 + .54 * vec2(hash31(vec3(id, 53.)), hash31(vec3(id, 79.)));
      vec2 delta = g + seed - f;
      float d = dot(delta, delta);
      next = min(next, max(nearest, d));
      nearest = min(nearest, d);
    }
  }
  return .16 + .74 * (1. - smoothstep(.015, .28, sqrt(next) - sqrt(nearest)))
       + .1 * (1. - smoothstep(0., .85, sqrt(nearest)));
}
vec3 weatherLanes(float crosswind) {
  float below = 1. - smoothstep(-.42, -.04, crosswind);
  float above = smoothstep(.04, .42, crosswind);
  return vec3(below, 1. - below - above, above);
}
float cloudDensity(vec2 uv) {
  // A wind moves the entire density, while the three spatial scales evolve independently.
  const vec2 forward = vec2(.941, .337);
  const vec2 sideways = vec2(-.337, .941);
  // The stored offsets are distances already traveled, not values from the current audio frame.
  vec3 lanes = weatherLanes(dot(uv, sideways));
  vec2 gust = forward * dot(lanes, uCloudGustForward) + sideways * dot(lanes, uCloudGustSide);
  vec2 q = uv - gust - uTime * vec2(.145, .052);
  vec2 curl = sin(q.yx * vec2(5.4, 4.2) + vec2(uCloudTime * .71, -uCloudTime * .54));
  q += curl * .061;
  float body = evolvingField(q * vec2(3.0, 3.9) + vec2(12.7, 19.3), 7.35 + uCloudTime * .66);
  vec2 detail = q * vec2(3.45, 5.28) * (1. + uScale * .12);
  float wisps = evolvingField(detail + vec2(23.6, 16.2), 18.56 + uCloudTime * .91);
  float fray = evolvingField(detail * 2.12 + vec2(7.8, 32.4), 55.34 + uCloudTime * 1.37);
  // Sum before applying a cutoff: detail can create a new wisp or break a bridge.
  float density = .48 * body + .40 * wisps + .12 * fray;
  // Gather near-visible wisps and fill thin gaps rather than lifting the dark background uniformly.
  float fringe = smoothstep(.29, .48, density) * (1. - smoothstep(.67, .85, density));
  float local = .42 + .58 * evolvingField(q * 3.2 + vec2(38., 12.), 31.3 + uCloudTime * .40);
  return density + dot(lanes, uCloudGather) * fringe * local;
}
vec3 shade(float raw, float coverage, float treble) {
  float value = clamp(.48 + (raw + treble - .48) * uContrast, 0., 1.);
  vec3 dark = uColor * .045 + vec3(.007, .008, .016);
  vec3 light = mix(uColor, vec3(1.), value * value * .58);
  return mix(vec3(.005, .007, .012), mix(dark, light, value), coverage);
}
vec3 materialAt(float kind, vec2 uv, vec2 p, vec2 bend, float treble) {
  if (kind > .5 && kind < 1.5) {
    float density = cloudDensity(uv);
    // Cloud uses its own density for both color and silhouette; no shared group mask.
    return shade(smoothstep(.37, .83, density), smoothstep(.46, .65, density), 0.);
  }
  float raw = kind < .5
    ? grain(p * 11. + vec2(43., 16.), uTime * 2.7) * .78 + .11
    : cells(p * 1.15);
  return shade(raw, groupMask(uv + bend * uBass * .095, uGroupTime), treble);
}
void main() {
  vec2 uv = (vUv - .5) * vec2(uAspect, 1.);
  vec2 bend = sin(uv.yx * vec2(8., 6.) + vec2(uTime, -uTime * .83));
  vec2 p = (uv + bend * (.017 + uBass * .095)) * uScale + uTime * vec2(.32, -.19);
  float treble = uHigh > .001 ? uHigh * (grain(p * 15. + 27., uTime * 2.7) - .5) * .31 : 0.;
  float first = floor(uTexture);
  float blend = fract(uTexture);
  vec3 color = materialAt(first, uv, p, bend, treble);
  if (blend > .002) color = mix(color, materialAt(first + 1., uv, p, bend, treble), blend);
  gl_FragColor = vec4(color, 1.);
  #include <colorspace_fragment>
}
`

export const noiseMachine = {
  id: "noise-machine", label: "Noise", kind: "generator",
  colorControl: { label: "Noise color", defaultValue: "#557fe8" },
  parameters: [
    { key: "texture", label: "Texture (Grain / Cloud / Cells)", min: 0, max: 2, step: 1, defaultValue: 1, defaultSource: "smooth", defaultAmount: 0 },
    { key: "scale", label: "Texture scale", min: 2, max: 18, step: .1, defaultValue: 5, defaultSource: "smooth", defaultAmount: 0 },
    { key: "contrast", label: "Contrast", min: .5, max: 2.3, step: .01, defaultValue: 1.35, defaultSource: "smooth", defaultAmount: 0 },
    { key: "speed", label: "Motion speed", min: 0, max: 2.2, step: .01, defaultValue: .37, defaultSource: "smooth", defaultAmount: 0 },
    { key: "response", label: "Audio response", min: 0, max: 1, step: .01, defaultValue: .65, defaultSource: "smooth", defaultAmount: 0 },
  ],
  create({ three, scene, world }) {
    let weather = createCloudWeather()
    const uniforms = {
      uColor: { value: new three.Color("#557fe8") }, uAspect: { value: 1 }, uTime: { value: 0 },
      uGroupTime: { value: 0 }, uCloudTime: { value: 0 }, uTexture: { value: 1 }, uScale: { value: 5 }, uContrast: { value: 1.35 },
      uBass: { value: 0 }, uHigh: { value: 0 },
      uCloudGather: { value: new three.Vector3() },
      uCloudGustForward: { value: new three.Vector3() },
      uCloudGustSide: { value: new three.Vector3() },
    }
    const material = new three.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader,
    })
    const mesh = new three.Mesh(new three.PlaneGeometry(1, 1), material)
    mesh.position.z = -1.05
    mesh.renderOrder = -110
    mesh.visible = false
    scene.add(mesh)
    const resize = () => {
      mesh.scale.set(world.worldWidth * 1.2, world.worldHeight * 1.2, 1)
      uniforms.uAspect.value = world.worldWidth / Math.max(.001, world.worldHeight)
    }
    resize()
    return {
      resize,
      update({ enabled, color, values, audioBands }, dt) {
        const wasVisible = mesh.visible
        mesh.visible = enabled
        if (!enabled) {
          weather = createCloudWeather()
          return
        }
        const target = Math.round(values.texture)
        const response = values.response
        uniforms.uColor.value.set(color)
        uniforms.uContrast.value = values.contrast
        uniforms.uScale.value = values.scale
        uniforms.uTime.value += dt * values.speed
        // Motion can stop the wind, not the formation/dissolution of cloud density.
        uniforms.uCloudTime.value += dt * .17
        // Let performers speed up the texture without making the broad regions flicker.
        uniforms.uGroupTime.value += dt * .72 * values.speed / (.70 + values.speed)
        // Only run two texture generators during the brief crossfade.
        const move = (value: number, target: number, step: number) =>
          value + Math.sign(target - value) * Math.min(Math.abs(target - value), step)
        uniforms.uTexture.value = wasVisible ? move(uniforms.uTexture.value, target, dt * 9) : target
        // Other materials keep their existing mappings. When Cloud is not selected, its
        // past gusts can coast but audio cannot start new weather in another texture.
        const cloudResponse = target === 1 ? response : 0
        stepCloudWeather(weather, audioBands?.bass ?? 0, audioBands?.high ?? 0, cloudResponse, dt)
        const [a, b, c] = weather.lanes
        uniforms.uCloudGather.value.set(a.density, b.density, c.density)
        uniforms.uCloudGustForward.value.set(a.forward, b.forward, c.forward)
        uniforms.uCloudGustSide.value.set(a.sideways, b.sideways, c.sideways)
        uniforms.uBass.value += ((audioBands?.bass ?? 0) * response - uniforms.uBass.value) * (1 - Math.exp(-dt * 11))
        uniforms.uHigh.value += ((audioBands?.high ?? 0) * response - uniforms.uHigh.value) * (1 - Math.exp(-dt * 17))
        if (!response || !wasVisible) uniforms.uBass.value = uniforms.uHigh.value = 0
      },
      dispose() {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        material.dispose()
      },
    }
  },
} as const satisfies NumericEffectDefinition

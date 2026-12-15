import type * as THREE from "three"
import type { NumericEffectDefinition } from "../../../effects/effectTypes"

class OscillatorStripesModule {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private phase = 0

  constructor(three: typeof THREE, scene: THREE.Scene, world: { worldWidth: number; worldHeight: number }) {
    const material = new three.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCount: { value: 18 }, uWidth: { value: 0.28 }, uOpacity: { value: 0 },
        uColor: { value: new three.Color("#00d1ff") }, uPhase: { value: 0 },
      },
      vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader: `varying vec2 vUv; uniform float uCount; uniform float uWidth; uniform float uOpacity; uniform float uPhase; uniform vec3 uColor;
        void main(){float cycle=fract(vUv.x*uCount-uPhase); float edge=min(cycle,1.0-cycle); float stripe=1.0-smoothstep(uWidth*0.48,uWidth*0.52,edge); gl_FragColor=vec4(uColor,stripe*uOpacity);}`,
    })
    this.mesh = new three.Mesh(new three.PlaneGeometry(1, 1), material)
    this.mesh.visible = false
    this.mesh.position.z = -1
    this.mesh.renderOrder = -100
    scene.add(this.mesh)
    this.resize(world)
  }

  resize(world: { worldWidth: number; worldHeight: number }) {
    // The perspective camera sees a larger area at z=-1 than at the world origin.
    this.mesh.scale.set(world.worldWidth * 1.2, world.worldHeight * 1.2, 1)
  }

  setParameters({ enabled, frequency, speed, width, opacity, color }: { enabled: boolean; frequency: number; speed: number; width: number; opacity: number; color: string }) {
    this.mesh.visible = enabled
    const uniforms = this.mesh.material.uniforms
    uniforms.uCount.value = frequency
    uniforms.uWidth.value = width
    uniforms.uOpacity.value = opacity
    uniforms.uColor.value.set(color)
    this.speed = speed
  }

  private speed = 0

  update(dt: number) {
    this.phase += this.speed * dt
    this.mesh.material.uniforms.uPhase.value = this.phase
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

export const oscillatorStripes = { id: "oscillator-stripes", label: "Oscillator Stripes", kind: "generator", parameters: [
    { key: "frequency", label: "Stripe count", min: 1, max: 80, step: 1, defaultValue: 18, defaultSource: "smooth", defaultAmount: 0.5 },
    { key: "speed", label: "Motion speed", min: -4, max: 4, step: 0.05, defaultValue: 0.5, defaultSource: "rise", defaultAmount: 0.5 },
    { key: "width", label: "Stripe width", min: 0.02, max: 0.9, step: 0.01, defaultValue: 0.28, defaultSource: "envelope", defaultAmount: 0 },
    { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.01, defaultValue: 0.65, defaultSource: "level", defaultAmount: 0.7 },
  ],
  colorControl: { label: "Stripe color", defaultValue: "#00d1ff" },
  create({ three, scene, world }) {
    const module = new OscillatorStripesModule(three, scene, world)
    return {
      update({ enabled, color, values }, dt) {
        module.setParameters({
          enabled, color, frequency: values.frequency ?? 18, speed: values.speed ?? 0,
          width: values.width ?? 0.28, opacity: values.opacity ?? 0,
        })
        if (enabled) module.update(dt)
      },
      resize: () => module.resize(world),
      dispose: () => module.dispose(),
    }
  },
} as const satisfies NumericEffectDefinition

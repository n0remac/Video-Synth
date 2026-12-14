import * as THREE from "three"

export class OscillatorStripesModule {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private phase = 0

  constructor(scene: THREE.Scene, world: { worldWidth: number; worldHeight: number }) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCount: { value: 18 }, uWidth: { value: 0.28 }, uOpacity: { value: 0 },
        uColor: { value: new THREE.Color("#00d1ff") }, uPhase: { value: 0 },
      },
      vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader: `varying vec2 vUv; uniform float uCount; uniform float uWidth; uniform float uOpacity; uniform float uPhase; uniform vec3 uColor;
        void main(){float cycle=fract(vUv.x*uCount-uPhase); float edge=min(cycle,1.0-cycle); float stripe=1.0-smoothstep(uWidth*0.48,uWidth*0.52,edge); gl_FragColor=vec4(uColor,stripe*uOpacity);}`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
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

import * as THREE from "three"

export class WaveDisplacementModule {
  private readonly target: THREE.WebGLRenderTarget
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private phase = 0
  private speed = 0
  enabled = false

  constructor(width: number, height: number, pixelRatio: number) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true })
    const material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { uTexture: { value: this.target.texture }, uAmplitude: { value: 0 }, uCount: { value: 12 }, uPhase: { value: 0 }, uAspect: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position,1.0);}",
      fragmentShader: `varying vec2 vUv; uniform sampler2D uTexture; uniform float uAmplitude; uniform float uCount; uniform float uPhase; uniform float uAspect;
        void main(){float offset=sin(vUv.y*uCount*6.283185+uPhase)*uAmplitude/uAspect; vec2 uv=vec2(clamp(vUv.x+offset,0.0,1.0),vUv.y); gl_FragColor=texture2D(uTexture,uv);}`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    this.scene.add(this.mesh)
    this.resize(width, height, pixelRatio)
  }

  resize(width: number, height: number, pixelRatio: number) {
    const ratio = Math.min(pixelRatio, 2)
    this.target.setSize(Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio)))
    this.mesh.material.uniforms.uAspect.value = width / Math.max(height, 1)
  }

  setParameters({ enabled, amplitude, wavelength, rate }: { enabled: boolean; amplitude: number; wavelength: number; rate: number }) {
    this.enabled = enabled
    this.mesh.material.uniforms.uAmplitude.value = amplitude
    this.mesh.material.uniforms.uCount.value = wavelength
    this.speed = rate
  }

  update(dt: number) {
    this.phase += this.speed * dt
    this.mesh.material.uniforms.uPhase.value = this.phase
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.setRenderTarget(this.target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.target.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

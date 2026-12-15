import type { NumericEffectDefinition } from "../../../effects/effectTypes"

export const waveDisplacement = { id: "wave-displacement", label: "Wave Displacement", kind: "filter", parameters: [
    { key: "amplitude", label: "Displacement", min: 0, max: 0.12, step: 0.001, defaultValue: 0.025, defaultSource: "level", defaultAmount: 0.7 },
    { key: "wavelength", label: "Wave count", min: 1, max: 40, step: 1, defaultValue: 12, defaultSource: "smooth", defaultAmount: 0.4 },
    { key: "rate", label: "Wave speed", min: -5, max: 5, step: 0.05, defaultValue: 0.8, defaultSource: "syncSine", defaultAmount: 0.3 },
  ],
  order: 10,
  create({ three }) {
    let phase = 0
    const material = new three.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uInput: { value: null }, uAmplitude: { value: 0 }, uCount: { value: 12 }, uPhase: { value: 0 }, uAspect: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position,1.0);}",
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D uInput;
        uniform float uAmplitude, uCount, uPhase, uAspect;
        void main(){
          float offset=sin(vUv.y*uCount*6.283185+uPhase)*uAmplitude/uAspect;
          gl_FragColor=texture2D(uInput,vec2(clamp(vUv.x+offset,0.0,1.0),vUv.y));
          #include <colorspace_fragment>
        }`,
    })
    return {
      material,
      setInput: (texture) => { material.uniforms.uInput.value = texture },
      resize: ({ width, height }) => { material.uniforms.uAspect.value = Math.max(width, 1) / Math.max(height, 1) },
      update({ enabled, values }, dt) {
        if (!enabled) return
        phase += values.rate * dt
        material.uniforms.uAmplitude.value = values.amplitude
        material.uniforms.uCount.value = values.wavelength
        material.uniforms.uPhase.value = phase
      },
      dispose: () => material.dispose(),
    }
  },
} as const satisfies NumericEffectDefinition

import type { NumericEffectDefinition } from "../../../effects/effectTypes"

export const rgbSplit = {
  id: "rgb-split",
  label: "RGB Split",
  kind: "filter",
  order: 20,
  parameters: [
    { key: "separation", label: "Channel separation", min: 0, max: 0.06, step: 0.001, defaultValue: 0, defaultSource: "rise", defaultAmount: 0.65 },
    { key: "spin", label: "Spin (degrees/s)", min: 0, max: 120, step: 1, defaultValue: 0, defaultSource: "smooth", defaultAmount: 0 },
    { key: "angle", label: "Split angle", min: -180, max: 180, step: 1, defaultValue: 0, defaultSource: "syncSine", defaultAmount: 0 },
  ],
  create({ three }) {
    const material = new three.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uInput: { value: null }, uOffset: { value: new three.Vector2() } },
      vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position,1.0);}",
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D uInput;
        uniform vec2 uOffset;
        void main(){
          vec4 center=texture2D(uInput,vUv);
          float red=texture2D(uInput,vUv+uOffset).r;
          float blue=texture2D(uInput,vUv-uOffset).b;
          gl_FragColor=vec4(red,center.g,blue,center.a);
          #include <colorspace_fragment>
        }`,
    })
    let xScale = 1
    let rotation = 0
    return {
      material,
      setInput: (texture) => { material.uniforms.uInput.value = texture },
      resize: ({ width, height }) => { xScale = Math.max(height, 1) / Math.max(width, 1) },
      update({ enabled, values }, dt) {
        if (!enabled) return
        rotation = (rotation + values.spin * dt) % 360
        const angle = (rotation + values.angle) * Math.PI / 180
        material.uniforms.uOffset.value.set(
          values.separation * Math.cos(angle) * xScale,
          values.separation * Math.sin(angle),
        )
      },
      dispose: () => material.dispose(),
    }
  },
} as const satisfies NumericEffectDefinition

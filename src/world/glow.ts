// Lights that carry through the haze: a halo that never shrinks below a readable size, and a faint upright shaft.
import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, type ColorRepresentation } from 'three'
import { fogUniforms } from './haze'

export class Glow {
  group = new Group()
  power = { value: 1 }
  constructor(color: ColorRepresentation, hdr: number, size: number, reach: number, beam: number) {
    const uColor = { value: new Color(color).multiplyScalar(hdr) }
    const common = { transparent: true, depthWrite: false, fog: true, blending: AdditiveBlending } as const
    const halo = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      ...common,
      uniforms: { ...fogUniforms(), uColor, uPower: this.power, uSize: { value: size }, uReach: { value: reach } },
      vertexShader: `uniform float uSize; varying vec2 vUv;
        #include <fog_pars_vertex>
        void main(){ vUv = position.xy; vec4 mvPosition = modelViewMatrix * vec4(0., 0., 0., 1.);
          float s = max(uSize, -mvPosition.z * .045);
          float near = 1. - min(uSize * .9 / length(mvPosition.xyz), .3); // slide along the sight line so the ground does not slice it
          mvPosition.xyz *= near; mvPosition.xy += position.xy * s * near;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uPower, uReach; varying vec2 vUv;
        #include <fog_pars_fragment>
        void main(){ float d = length(vUv); float a = pow(max(1. - d, 0.), 2.6) * .55 + smoothstep(.16, .0, d) * 1.6;
          gl_FragColor = vec4(uColor * a * uPower * (1. - fogAmount(uReach)), 1.); }`,
    }))
    halo.frustumCulled = false
    halo.renderOrder = 6
    this.group.add(halo)
    if (beam > 0) {
      const g = new PlaneGeometry(2, 1)
      g.translate(0, 0.5, 0)
      const shaft = new Mesh(g, new ShaderMaterial({
        ...common,
        uniforms: { ...fogUniforms(), uColor, uPower: this.power, uH: { value: beam }, uReach: { value: reach } },
        vertexShader: `uniform float uH; varying vec2 vUv;
          #include <fog_pars_vertex>
          void main(){ vUv = vec2(position.x, position.y);
            vec3 o = (modelMatrix * vec4(0., 0., 0., 1.)).xyz; vec3 to = cameraPosition - o; to.y = 0.;
            vec3 side = normalize(cross(vec3(0., 1., 0.), to));
            float wd = .35 + length(to) * .012;
            vec4 mvPosition = viewMatrix * vec4(o + side * position.x * wd * (1. + position.y * 1.5) + vec3(0., position.y * uH, 0.), 1.);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform vec3 uColor; uniform float uPower, uReach; varying vec2 vUv;
          #include <fog_pars_fragment>
          void main(){ float a = pow(max(1. - abs(vUv.x), 0.), 2.) * pow(max(1. - vUv.y, 0.), 1.8) * .16 * smoothstep(5., 22., length(vFogView));
            gl_FragColor = vec4(uColor * a * uPower * (1. - fogAmount(uReach)), 1.); }`,
      }))
      shaft.frustumCulled = false
      shaft.renderOrder = 6
      this.group.add(shaft)
    }
  }
}

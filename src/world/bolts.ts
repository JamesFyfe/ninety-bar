// Lightning that means it: the ground shader draws the warned circle, this draws the leaders, the strike and the flash.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3 } from 'three'
import { groundHeight } from '../game/terrain'
import { fogUniforms } from './haze'
import { NOISE } from './glsl'
import { MAX_BOLTS } from './ground'
import { CHIP, PUFF, SPARK } from './particles'
import type { Stage } from './stage'

const WARN = 1.6
/** One trunk and five branches as flat strips; the shader bends them and turns them to the camera. */
function strips() {
  const SEG = 40, pos: number[] = [], info: number[] = [], idx: number[] = []
  for (let b = 0; b < 6; b++) for (let i = 0; i <= SEG; i++) for (const side of [-1, 1]) {
    pos.push(side, i / SEG, b)
    info.push(b === 0 ? 0 : 0.12 + b * 0.15)
    const k = pos.length / 3 - 1
    if (i < SEG && side < 0) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aRoot', new BufferAttribute(new Float32Array(info), 1))
  g.setIndex(idx)
  return g
}

interface Slot { mesh: Mesh; seed: { value: number }; power: { value: number }; foot: { value: Vector3 }; age: number; id: number; fizz: number }

export class Bolts {
  group = new Group()
  /** 0..1 brightness of a strike right now */
  flash = 0
  at = new Vector3()
  private slots: Slot[] = []

  constructor() {
    const g = strips()
    for (let i = 0; i < MAX_BOLTS; i++) {
      const seed = { value: 0 }, power = { value: 0 }, foot = { value: new Vector3() }
      const mesh = new Mesh(g, new ShaderMaterial({
        fog: true, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
        uniforms: { ...fogUniforms(), uSeed: seed, uPower: power, uFoot: foot },
        vertexShader: `attribute float aRoot; uniform float uSeed; uniform vec3 uFoot; varying float vSide, vLen, vMain;
          ${NOISE}
          #include <fog_pars_vertex>
          vec3 path(float h){ // h: 0 at the ground, 1 in the cloud
            vec3 p = vec3(0.);
            float wide = smoothstep(0., .3, h);
            p.xz += (vec2(n2(vec2(h * 5., uSeed)), n2(vec2(h * 5., uSeed + 9.))) - .5) * 26. * wide;
            p.xz += (vec2(n2(vec2(h * 26., uSeed + 3.)), n2(vec2(h * 26., uSeed + 5.))) - .5) * 5. * (.12 + wide);
            p.y = h * 62.; return p;
          }
          vec3 at(float t){
            if (aRoot < .001) return path(t);
            float b = aRoot * 40. + uSeed; vec3 o = path(aRoot + .1);
            float len = 7. + 11. * n2(vec2(b, 1.)), a = 6.283 * n2(vec2(b, 4.)) * 2.;
            return o + vec3(cos(a) * t * len, -t * len * .8, sin(a) * t * len) + (vec3(n2(vec2(t * 8., b)), n2(vec2(t * 8., b + 2.)), n2(vec2(t * 8., b + 6.))) - .5) * 4.5 * smoothstep(0., .1, t);
          }
          void main(){
            float t = position.y; vec3 p = at(t) + uFoot, d = normalize(at(t + .012) - at(t - .012));
            vMain = 1. - step(.001, aRoot); vSide = position.x; vLen = t;
            vec3 to = cameraPosition - p; vec3 side = normalize(cross(d, to));
            float w = (vMain > .5 ? .62 : .34 * (1. - t)) * (1. + length(to) * .012);
            vec4 mvPosition = viewMatrix * vec4(p + side * position.x * w, 1.);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uPower; varying float vSide, vLen, vMain;
          #include <fog_pars_fragment>
          void main(){ float x = abs(vSide), core = smoothstep(.2, .06, x), halo = pow(1. - x, 3.) * .3;
            vec3 c = vec3(5., 6., 8.) * core * (vMain > .5 ? 1. : .5 * (1. - vLen)) + vec3(.7, 1., 2.4) * halo;
            gl_FragColor = vec4(c * uPower * (1. - .7 * fogAmount(.5)), 1.); }`,
      }))
      mesh.frustumCulled = false
      mesh.renderOrder = 7
      mesh.visible = false
      this.group.add(mesh)
      this.slots.push({ mesh, seed, power, foot, age: 9, id: -1, fizz: 0 })
    }
  }

  update(s: Stage) {
    const { bolts } = s.run, { dt, fx } = s
    const live = s.mode === 'surface'
    this.flash = 0
    for (let i = 0; i < MAX_BOLTS; i++) {
      const b = live ? bolts[i] : undefined, o = this.slots[i]
      o.age += dt
      if (!b) s.ground.setBolt(i, 0, 0, 0, 0)
      else {
        const y = groundHeight(b.x, b.z, s.seed)
        if (b.mode === 'warning') {
          s.ground.setBolt(i, b.x, b.z, b.radius, Math.min(1, b.timer / WARN))
          // leaders: thin sparks drawn up off the ground, faster as it comes
          const hurry = 1.4 - Math.min(1, b.timer / WARN)
          for (o.fizz += dt * 42 * hurry; o.fizz > 1; o.fizz--) {
            const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * b.radius
            fx.spawn(SPARK, b.x + Math.cos(a) * r, y + 0.2, b.z + Math.sin(a) * r, 0, 3 + Math.random() * 6 * hurry, 0, 0.5, 0.022, 0.008, 1.6, 2.6, 6, 1, -3, 0.5)
          }
        } else {
          if (o.id !== b.id) {
            o.id = b.id
            o.age = 0
            o.seed.value = (b.id * 7.31) % 50
            o.foot.value.set(b.x, y, b.z)
            const [r, g, bl] = s.look.dust
            fx.burst(SPARK, 34, b.x, y + 0.3, b.z, 15, 0.8, 0.04, 0.01, 3.5, 5, 9, 1, 12, 0.9)
            fx.burst(CHIP, 26, b.x, y + 0.3, b.z, 9, 1.6, 0.13, 0.1, 0.05, 0.04, 0.035, 1, 9, 0.4)
            for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.283; fx.spawn(PUFF, b.x + Math.cos(a), y + 0.4, b.z + Math.sin(a), Math.cos(a) * b.radius * 1.8, 0.6, Math.sin(a) * b.radius * 1.8, 1.9, 0.5, 2.1, r, g, bl, 0.65, 0, 1.8) }
            s.shake(0.9 * Math.max(0.15, 1 - Math.hypot(b.x - s.focus.x, b.z - s.focus.z) / 45))
          }
          s.ground.setBolt(i, b.x, b.z, b.radius, -Math.min(0.999, Math.max(0.001, o.age * 2.2)))
        }
      }
      // two beats and a fade; with reduced motion, one soft swell
      const t = o.age
      const p = t > 0.7 ? 0 : s.reduced ? Math.exp(-t * 5) * 0.5 : t < 0.07 ? 1 : t < 0.12 ? 0.25 : Math.exp(-(t - 0.12) * 8)
      o.power.value = p
      o.mesh.visible = p > 0.01
      if (t > 0.12 && t < 0.14) o.seed.value += 0.11
      if (p > this.flash) { this.flash = p; this.at.copy(o.foot.value) }
    }
  }
}

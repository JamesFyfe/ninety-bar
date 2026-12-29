// One pooled, instanced particle system for steam, smoke, sparks, chips and dust. One draw call.
import { CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from 'three'
import { groundHeight } from '../game/terrain'
import { fogUniforms } from './haze'
import { NOISE } from './glsl'

export const PUFF = 0, SPARK = 1, CHIP = 2
const MAX = 900

export class Particles {
  mesh: Mesh
  private px = new Float32Array(MAX * 4) // xyz size
  private v = new Float32Array(MAX * 4) // velocity, groundY
  private c = new Float32Array(MAX * 4) // rgb alpha
  private m = new Float32Array(MAX * 2) // kind, spin phase
  private life = new Float32Array(MAX)
  private age = new Float32Array(MAX)
  private s0 = new Float32Array(MAX)
  private s1 = new Float32Array(MAX)
  private a0 = new Float32Array(MAX)
  private grav = new Float32Array(MAX)
  private drag = new Float32Array(MAX)
  private next = 0
  private attrs: InstancedBufferAttribute[]

  constructor(private seed: number) {
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(2, 2)
    g.index = q.index
    g.attributes.position = q.attributes.position
    g.instanceCount = MAX
    this.attrs = [
      new InstancedBufferAttribute(this.px, 4), new InstancedBufferAttribute(this.v, 4),
      new InstancedBufferAttribute(this.c, 4), new InstancedBufferAttribute(this.m, 2),
    ]
    ;['aPos', 'aVel', 'aCol', 'aKind'].forEach((n, i) => { this.attrs[i].setUsage(DynamicDrawUsage); g.setAttribute(n, this.attrs[i]) })
    this.mesh = new Mesh(g, new ShaderMaterial({
      side: DoubleSide, fog: true, transparent: true, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: fogUniforms(),
      vertexShader: `
        attribute vec4 aPos, aVel, aCol; attribute vec2 aKind;
        varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vHigh;
        #include <fog_pars_vertex>
        void main(){
          vUv = position.xy; vCol = aCol; vKind = aKind.x; vSeed = aKind.y;
          vec4 mvPosition = viewMatrix * vec4(aPos.xyz, 1.);
          float s = aPos.w * step(.001, aCol.a);
          if (aKind.x > .5 && aKind.x < 1.5) {
            vec3 vv = mat3(viewMatrix) * aVel.xyz; float l = length(vv.xy);
            vec2 d = l > .001 ? vv.xy / l : vec2(0., 1.);
            mvPosition.xy += (d * position.y * (1. + l * 1.6 / (.4 + s * 20.)) + vec2(-d.y, d.x) * position.x) * s;
          } else {
            float r = aKind.y * 6.28 + (aKind.x > 1.5 ? length(aVel.xyz) * .6 + aPos.y * 4. : 0.);
            mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r));
            mvPosition.xy += R * position.xy * s;
          }
          vHigh = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.) * viewMatrix).y - aVel.w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vHigh;
        ${NOISE}
        #include <fog_pars_fragment>
        void main(){
          float d = length(vUv), a, add = 0.; vec3 col = vCol.rgb;
          if (vKind < .5) {
            float n = n2(vUv * 1.9 + vSeed * 91.) * .65 + n2(vUv * 4.3 + vSeed * 37.) * .35;
            a = smoothstep(1., .1, d + (n - .5) * .75);
            a *= a * smoothstep(1., .65, d) * smoothstep(-.1, .7, vHigh) * smoothstep(.6, 2.6, -vFogView.z);
            col *= .72 + .5 * n;
          } else if (vKind < 1.5) { a = smoothstep(1., .1, abs(vUv.x)) * smoothstep(1., .3, abs(vUv.y)); add = 1.; }
          else { a = step(abs(vUv.x) + abs(vUv.y) * (.6 + vSeed * .5), .8); col *= .6 + .6 * step(vUv.x, vUv.y * .4); }
          a *= vCol.a;
          if (a < .004) discard;
          float f = fogAmount(add > .5 ? .7 : 1.);
          vec3 lit = add > .5 ? col * (1. - f) : mix(col, hazeTint(fogDir()), f);
          gl_FragColor = vec4(lit * a, a * (1. - add));
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
  }

  spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number, r: number, g: number, b: number, a: number, grav = 0, drag = 1.5) {
    const i = this.next
    this.next = (i + 1) % MAX
    const k = i * 4
    this.px[k] = x; this.px[k + 1] = y; this.px[k + 2] = z; this.px[k + 3] = s0
    this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.v[k + 3] = groundHeight(x, z, this.seed)
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.c[k + 3] = 0
    this.m[i * 2] = kind; this.m[i * 2 + 1] = Math.random()
    this.life[i] = life; this.age[i] = 0; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a
    this.grav[i] = grav; this.drag[i] = drag
  }

  /** Radial burst. */
  burst(kind: number, n: number, x: number, y: number, z: number, speed: number, life: number,
    s0: number, s1: number, r: number, g: number, b: number, a: number, grav = 0, drag = 1.5) {
    for (let i = 0; i < n; i++) {
      const t = Math.random() * 6.283, u = Math.random() * 1.3 - 0.3, w = Math.sqrt(1 - Math.min(1, u * u)), sp = speed * (0.4 + Math.random() * 0.8)
      this.spawn(kind, x, y, z, Math.cos(t) * w * sp, u * sp, Math.sin(t) * w * sp, life * (0.6 + Math.random() * 0.6), s0, s1, r, g, b, a, grav, drag)
    }
  }

  update(dt: number) {
    const { px, v, c, m } = this
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue
      const k = i * 4
      const t = (this.age[i] += dt) / this.life[i]
      if (t >= 1) { this.life[i] = 0; c[k + 3] = 0; continue }
      const d = Math.exp(-this.drag[i] * dt)
      v[k] *= d; v[k + 2] *= d; v[k + 1] = v[k + 1] * d - this.grav[i] * dt
      px[k] += v[k] * dt; px[k + 1] += v[k + 1] * dt; px[k + 2] += v[k + 2] * dt
      if (m[i * 2] > 0.5 && px[k + 1] < v[k + 3] + 0.04) { px[k + 1] = v[k + 3] + 0.04; v[k + 1] *= -0.3; v[k] *= 0.6; v[k + 2] *= 0.6 }
      px[k + 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t)
      c[k + 3] = this.a0[i] * Math.min(1, t * 8) * (m[i * 2] > 1.5 ? Math.min(1, (1 - t) * 6) : 1 - t)
    }
    for (const a of this.attrs) a.needsUpdate = true
  }
}

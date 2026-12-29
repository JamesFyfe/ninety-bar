// The first light. Seven grown valves closed over it, inside broken rings taller than the lander.
// Sealed: a shut bud that breathes. Opening: the valves lean out. Waiting: the light stands open and looks at you.
// Answer: it climbs and calls. Silence: it goes out, and the valves close over the place where it was.
import { AdditiveBlending, Color, CylinderGeometry, Group, Mesh, ShaderMaterial, SphereGeometry } from 'three'
import { groundHeight } from '../game/terrain'
import { clamp, ease, lerp, smooth } from './geo'
import { Glow } from './glow'
import { arcShape, grownMaterial, grownUniforms, valveShape } from './grown'
import { fogUniforms } from './haze'
import { NOISE } from './glsl'
import { PUFF, SPARK } from './particles'
import type { Stage } from './stage'

const VALVES = 7, HEIGHT = 10.5
export const HEART_CLEAR = 4.6 // the drawn rover keeps this far from the middle
const BLUE = new Color(0.35, 0.75, 1.35), GOLD = new Color(1.5, 1.05, 0.5), ASH = new Color(0.05, 0.07, 0.1)
const tint = new Color()

export class Heart {
  group = new Group()
  private valves: Group[] = []
  private u = grownUniforms()
  private rings: Mesh[] = []
  private light: Mesh<SphereGeometry, ShaderMaterial>
  private lu = { uTime: { value: 0 }, uPower: { value: 1 }, uTint: { value: new Color() }, uIris: { value: 0 } }
  private beam: Mesh<CylinderGeometry, ShaderMaterial>
  private bu = { uTime: { value: 0 }, uPower: { value: 0 }, uTint: { value: new Color() } }
  private glow = new Glow('#8fd0ff', 5, 7, 0.16, 60)
  private open = 0; private power = 0.3; private rise = 0; private after = 0; private motes = 0; private placed = ''; private last = 'sealed'
  /** world position of the light, and how bright it is */
  y = 0; bright = 0

  constructor() {
    const skin = grownMaterial(this.u, 22), valve = valveShape(22, HEIGHT, 1.55)
    for (let i = 0; i < VALVES; i++) {
      const turn = new Group(), lean = new Group(), o = new Mesh(valve, skin)
      o.castShadow = true
      turn.rotation.y = (i / VALVES) * Math.PI * 2 + Math.PI / VALVES // a gap faces the way in
      lean.position.set(0, -0.7, 2.35)
      lean.scale.set(1, i % 2 ? 0.9 : 1, 1)
      lean.add(o)
      turn.add(lean)
      this.group.add(turn)
      this.valves.push(lean)
    }
    // Rings: grown arcs of different ages, none of them whole. The gap faces the way in.
    for (const [R, t, from, to, tilt, y] of [[8.6, 0.5, 0.42, 2.95, 0.16, -1.2], [12.4, 0.72, 0.75, 2.75, -0.2, -2.6], [16.5, 0.95, 1.7, 2.95, 0.12, -3.6], [15.2, 0.8, 0.24, 1.0, -0.1, -3.2]]) {
      const o = new Mesh(arcShape(R, t, from, to, 34), skin)
      o.castShadow = true
      o.rotation.set(tilt, 0, tilt * 0.6)
      o.position.set(0, y, R > 10 ? 1.6 : -0.6)
      this.rings.push(o)
      this.group.add(o)
    }
    this.light = new Mesh(new SphereGeometry(1.5, 48, 32), new ShaderMaterial({
      fog: true, uniforms: { ...fogUniforms(), ...this.lu },
      vertexShader: `varying vec3 vN2, vO;
        #include <fog_pars_vertex>
        void main(){ vO = position; vN2 = normalMatrix * normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime, uPower, uIris; uniform vec3 uTint; varying vec3 vN2, vO;
        ${NOISE}
        #include <fog_pars_fragment>
        void main(){ // an eye without a face: bright threads running in to a dark centre that turns to you
          float f = clamp(dot(normalize(vN2), -normalize(vFogView)), 0., 1.);
          float threads = fbm3(vec3(vO.xy * 1.6, vO.z * 1.6 + uTime * .16) + fbm3(vO * 1.1 - uTime * .1));
          float iris = smoothstep(.97 - .2 * uIris, 1. - .06 * uIris, f + (threads - .5) * .05);
          float body = .25 + 1.5 * pow(threads, 2.) + 1.4 * pow(1. - f, 2.);
          float collar = exp(-pow((f - .9 + .13 * uIris) * 14., 2.)) * 2.2 * uIris;
          vec3 c = uTint * (body + collar) * uPower * (1. - .96 * iris * uIris) + vec3(.004, .006, .009);
          gl_FragColor = vec4(mix(c, hazeTint(fogDir()), fogAmount(.4)), 1.); }`,
    }))
    this.group.add(this.light)
    const cg = new CylinderGeometry(1, 1, 1, 40, 1, true)
    cg.translate(0, 0.5, 0)
    this.beam = new Mesh(cg, new ShaderMaterial({
      fog: true, transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, uniforms: { ...fogUniforms(), ...this.bu },
      vertexShader: `varying float vH; varying vec3 vN2, vO;
        #include <fog_pars_vertex>
        void main(){ vH = position.y; vN2 = normalMatrix * vec3(position.x, 0., position.z); vO = position; float w = 1.1 + position.y * 5.;
          vec4 mvPosition = modelViewMatrix * vec4(position.x * w, position.y * 120., position.z * w, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime, uPower; uniform vec3 uTint; varying float vH; varying vec3 vN2, vO;
        ${NOISE}
        #include <fog_pars_fragment>
        void main(){ float e = abs(dot(normalize(vN2), normalize(vFogView)));
          float n = fbm2(vec2(atan(vO.z, vO.x) * 2.5, vH * 7. - uTime * .9));
          float a = pow(e, 2.6) * (.3 + 1.1 * n) * smoothstep(1., .2, vH) * smoothstep(0., .02, vH);
          gl_FragColor = vec4(uTint * a * uPower * (1. - fogAmount(.25)), 1.); }`,
    }))
    this.beam.frustumCulled = false
    this.beam.renderOrder = 6
    this.group.add(this.beam, this.glow.group)
  }

  update(s: Stage) {
    const h = s.run.heart, { dt } = s
    this.group.visible = !!h
    if (!h) { s.ground.heart.z = 0; return }
    const key = `${h.x},${h.z}`
    if (key !== this.placed) {
      this.placed = key
      // seat it on the lowest ground under it; the gap in the rings faces the lander
      let y = Infinity
      for (let i = 0; i < 8; i++) y = Math.min(y, groundHeight(h.x + Math.cos(i * 0.785) * 3, h.z + Math.sin(i * 0.785) * 3, s.seed))
      this.group.position.set(h.x, y, h.z)
      this.group.rotation.y = Math.atan2(-h.x, -h.z)
      this.last = h.stage
    }
    const t = s.time, stage = h.stage, over = stage === 'answer' || stage === 'silence'
    if (stage !== this.last) {
      const x = h.x, z = h.z, y = this.group.position.y
      if (stage === 'answer') { s.shake(1); s.fx.burst(SPARK, 90, x, y + 5, z, 16, 2.2, 0.06, 0.02, 5, 4, 2, 1, -1, 0.7) }
      if (stage === 'silence') { s.shake(0.8); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283; s.fx.spawn(PUFF, x + Math.cos(a) * 3, y + 0.6, z + Math.sin(a) * 3, Math.cos(a) * 9, 0.6, Math.sin(a) * 9, 3, 0.8, 3.4, 0.1, 0.09, 0.1, 0.6, 0, 1.3) } }
      if (stage === 'waiting') s.shake(0.6)
      this.after = 0
      this.last = stage
    }
    this.after += dt
    const breath = 0.5 + 0.5 * Math.sin(t * (s.reduced ? 0.6 : 1.1))
    const opening = stage === 'sealed' && h.progress > 0
    const toOpen = stage === 'sealed' ? smooth(0, 1, h.progress) * 0.62 + breath * 0.012 : stage === 'waiting' ? 0.7 + breath * 0.02 : stage === 'answer' ? 1 : -0.02
    this.open += (toOpen - this.open) * ease(stage === 'silence' ? 0.55 : opening ? 6 : 1.8, dt)
    const toPower = stage === 'sealed' ? 0.3 + breath * 0.2 + h.progress * 0.8 : stage === 'waiting' ? 1.1 + breath * 0.25 : stage === 'answer' ? 2.1 + 0.3 * Math.sin(t * 5) : 0
    this.power += (toPower - this.power) * ease(stage === 'silence' ? 0.7 : 2.4, dt)
    this.rise += ((stage === 'answer' ? smooth(0.2, 4, this.after) : 0) - this.rise) * ease(3, dt)
    tint.copy(BLUE)
    if (over) tint.lerp(stage === 'answer' ? GOLD : ASH, smooth(0, 1.8, this.after))

    const judder = (opening || over) && !s.reduced ? Math.sin(t * 61) * 0.004 : 0
    for (let i = 0; i < VALVES; i++) {
      const v = this.valves[i], own = 1 + 0.12 * Math.sin(i * 2.4)
      v.rotation.x = 0.03 + this.open * 0.68 * own + judder * (i & 1 ? 1 : -1)
      v.rotation.y = Math.sin(t * 0.4 + i) * 0.015 * this.open
    }
    for (let i = 0; i < this.rings.length; i++) {
      const o = this.rings[i]
      o.position.y = o.userData.y ?? (o.userData.y = o.position.y)
      o.position.y += (stage === 'answer' ? 1.1 * smooth(0, 4, this.after) : stage === 'silence' ? -1.6 * smooth(0.5, 6, this.after) : 0) * (1 + i * 0.4)
    }
    this.u.uTime.value = t * (opening ? 2 : 1)
    this.u.uGlow.value = 0.5 + this.power * 1.9
    this.u.uTint.value.copy(tint)
    this.y = lerp(3.9, 5.2, smooth(0.1, 0.7, this.open)) + breath * 0.15 + this.rise * 8
    const shrink = stage === 'silence' ? 1 - 0.9 * smooth(0.3, 4.5, this.after) : 1
    this.light.position.y = this.glow.group.position.y = this.y
    this.light.scale.setScalar((0.8 + 0.35 * clamp(this.open)) * shrink * (1 + this.rise * 0.25))
    this.lu.uTime.value = t
    this.lu.uPower.value = this.power * 1.25
    this.lu.uTint.value.copy(tint)
    this.lu.uIris.value = clamp(this.open * 1.5) * (stage === 'answer' ? 0.35 : 1)
    this.glow.power.value = this.power * (0.1 + 0.9 * clamp(this.open * 1.3)) * 0.5
    this.bu.uTime.value = t
    this.bu.uTint.value.copy(tint)
    this.bu.uPower.value = stage === 'answer' ? smooth(0.4, 2, this.after) * 1.5 : stage === 'silence' ? 0 : 0.13 * this.power * clamp(this.open * 1.4 + 0.12)
    this.beam.position.y = this.y - 0.4
    this.beam.visible = this.bu.uPower.value > 0.004
    this.bright = this.power

    // what the ground and the seams do about it
    s.ground.heart.set(h.x, h.z, 19, this.power * 1.1)
    if (stage === 'answer') { s.ground.seam.lerp(GOLD, ease(1, dt)); s.ground.seamPower = lerp(s.ground.seamPower, 2.1, ease(1, dt)) }
    else if (stage === 'silence') { s.ground.seam.lerp(ASH, ease(0.4, dt)); s.ground.seamPower = lerp(s.ground.seamPower, 0.12, ease(0.7, dt)) }

    // drifting light: up and out while it lives, falling ash once it is dark
    const d = Math.hypot(h.x - s.focus.x, h.z - s.focus.z)
    if (d < 90) {
      const rate = stage === 'silence' ? 16 : (3 + this.open * 26) * (stage === 'answer' ? 1.8 : 1)
      for (this.motes += dt * rate; this.motes > 1; this.motes--) {
        const a = Math.random() * 6.283, r = 1 + Math.random() * 7, y = this.group.position.y
        if (stage === 'silence') s.fx.spawn(PUFF, h.x + Math.cos(a) * r * 1.6, y + 9 + Math.random() * 3, h.z + Math.sin(a) * r * 1.6, 0, -1.2, 0, 4, 0.05, 0.12, 0.3, 0.3, 0.33, 0.8, 0, 0.2)
        else s.fx.spawn(SPARK, h.x + Math.cos(a) * r, y + 0.5 + Math.random() * 3, h.z + Math.sin(a) * r, -Math.sin(a) * 0.9, 1.2 + this.open * 2, Math.cos(a) * 0.9, 2.6, 0.03, 0.012, tint.r * 3.5, tint.g * 3.5, tint.b * 3.5, 1, -0.6, 0.3)
      }
    }
  }
}

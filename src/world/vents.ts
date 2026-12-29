// Vents: a crusted throat inside a ring painted by the ground shader. Quiet wisps, then glow, then a column.
import { Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, PointLight, ShaderMaterial, Vector2, DoubleSide, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three'
import { groundHeight } from '../game/terrain'
import type { GameState, Vent } from '../game/types'
import { ease, rng } from './geo'
import { fogUniforms } from './haze'
import { NOISE } from './glsl'
import { MAX_VENTS } from './ground'
import { CHIP, PUFF, SPARK } from './particles'
import type { Stage } from './stage'

interface Item { y: number; glow: number; col: Mesh; u: Record<string, { value: number }>; power: number; wisps: number; throat: MeshStandardMaterial; last: Vent['mode'] }

export class Vents {
  group = new Group()
  private items: Item[] = []
  private light = new PointLight(0xff6a1c, 0, 30, 1.3)

  constructor(run: GameState) {
    const r = rng(run.seed + 5)
    const crust = new MeshStandardMaterial({ color: '#2c1d10', roughness: 0.95, flatShading: true })
    for (const vent of run.vents.slice(0, MAX_VENTS)) {
      const y = groundHeight(vent.x, vent.z, run.seed), R = Math.min(1.5, vent.radius * 0.3)
      const g = new LatheGeometry([[R * 1.75, -0.5], [R * 1.4, 0.05], [R * 1.05, 0.5], [R * 0.78, 0.68], [R * 0.6, 0.55], [R * 0.45, 0.05]].map((p) => new Vector2(...(p as [number, number]))), 18)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.17 * Math.sin(a * 3 + vent.id) + 0.1 * Math.sin(a * 7 + 2)
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * (0.8 + 0.45 * Math.sin(a * 2 + vent.id * 2) * (p.getY(i) > 0.1 ? 1 : 0)) , p.getZ(i) * k)
      }
      const mound = new Mesh(g, crust)
      mound.position.set(vent.x, y, vent.z)
      mound.rotation.y = r() * 6
      mound.castShadow = mound.receiveShadow = true
      crust.side = DoubleSide
      const throat = new MeshStandardMaterial({ color: '#050302', emissive: new Color(1, 0.26, 0.03), emissiveIntensity: 0.4, roughness: 1 })
      const plug = new Mesh(new CylinderGeometry(R * 0.75, R * 0.75, 0.1, 20), throat)
      plug.position.y = 0.1
      mound.add(plug)

      const u = { uPower: { value: 0 }, uTime: { value: 0 }, uSeed: { value: vent.id * 3.7 } }
      const cg = new CylinderGeometry(1, 1, 1, 36, 40, true)
      cg.translate(0, 0.5, 0)
      const col = new Mesh(cg, new ShaderMaterial({
        fog: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
        uniforms: { ...fogUniforms(), ...u, uR: { value: R * 0.8 }, uWide: { value: vent.radius * 1.15 } },
        vertexShader: `uniform float uPower, uTime, uSeed, uR, uWide; varying vec2 vU; varying vec3 vNn; varying float vH;
          ${NOISE}
          #include <fog_pars_vertex>
          void main(){ float h = position.y, a = atan(position.z, position.x); vH = h;
            float top = 17. * (.25 + .75 * smoothstep(0., .7, uPower));
            float w = mix(uR, uWide, pow(h, 1.05)) * (.8 + .5 * n3(vec3(position.xz * 1.6, h * 4. - uTime * 3. + uSeed)));
            vec3 p = vec3(position.x * w, h * top + .3, position.z * w);
            p.x += (n2(vec2(h * 3. - uTime * 1.4, uSeed)) - .5) * h * 2.4;
            vU = vec2(a, h * top); vNn = normalMatrix * vec3(position.x, 0., position.z);
            vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uPower, uTime, uSeed; varying vec2 vU; varying vec3 vNn; varying float vH;
          ${NOISE}
          #include <fog_pars_fragment>
          void main(){
            float e = abs(dot(normalize(vNn), normalize(vFogView)));
            vec2 ring = vec2(cos(vU.x), sin(vU.x)) * 1.7;
            float n = fbm3(vec3(ring, vU.y * .42 - uTime * 6. + uSeed)), f = n3(vec3(ring * 3., vU.y * 1.1 - uTime * 11.));
            float a = smoothstep(.0, .75, e) * smoothstep(.12, .5, n + .25 * f + .28 * (1. - vH)) * smoothstep(1., .45, vH) * uPower;
            vec3 hot = mix(vec3(5., 1.9, .3), vec3(2., .42, .04), smoothstep(0., .3, vH + n * .2 - .08));
            vec3 ash = mix(vec3(.5, .22, .07), vec3(.07, .038, .024), smoothstep(.3, .75, n));
            vec3 c = mix(hot, ash, smoothstep(.1, .62, vH + n * .25 - .1));
            c = mix(c, hazeTint(fogDir()), fogAmount(.72));
            gl_FragColor = vec4(c * a, a);
          }`,
      }))
      col.position.set(vent.x, y, vent.z)
      col.frustumCulled = false
      col.renderOrder = 3
      col.visible = false
      this.group.add(mound, col)
      this.items.push({ y, glow: 0.1, col, u, power: 0, wisps: Math.random(), throat, last: vent.mode })
    }
    this.group.add(this.light)
  }

  update(s: Stage) {
    let best = -1, bestScore = 0
    const vents = s.run.vents, { dt, fx } = s, [dr, dg, db] = s.look.dust
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], v = vents[i]
      if (!v) continue
      const d = Math.hypot(v.x - s.focus.x, v.z - s.focus.z)
      const show = s.mode === 'show'
      const mode = show ? 'quiet' : v.mode
      const pulse = 0.55 + 0.45 * Math.sin(s.time * 15)
      const glow = mode === 'erupting' ? 1.25 : mode === 'warning' ? 0.65 + 0.4 * pulse : 0.24
      it.glow += (glow - it.glow) * ease(mode === 'quiet' ? 1.5 : 10, dt)
      it.power += ((mode === 'erupting' ? 1 : 0) - it.power) * ease(mode === 'erupting' ? 7 : 2.4, dt)
      s.ground.setVent(i, v.x, v.z, v.radius, it.glow)
      it.throat.emissiveIntensity = it.glow * it.glow * 7
      it.col.visible = it.power > 0.01
      it.u.uPower.value = it.power
      it.u.uTime.value = s.time
      const score = it.glow / (6 + d)
      if (score > bestScore) { bestScore = score; best = i }

      if (d < 80) {
        const near = Math.max(0, 1 - d / 34)
        if (mode === 'erupting' && it.last !== 'erupting') {
          fx.burst(CHIP, 34, v.x, it.y + 0.8, v.z, 13, 2, 0.16, 0.12, 0.05, 0.03, 0.022, 1, 9, 0.35)
          for (let k = 0; k < 30; k++) { const a = (k / 30) * 6.283; fx.spawn(PUFF, v.x + Math.cos(a), it.y + 0.4, v.z + Math.sin(a), Math.cos(a) * v.radius * 1.7, 0.4, Math.sin(a) * v.radius * 1.7, 2.2, 0.6, 2.2, dr * 1.35, dg * 1.5, db * 1.5, 0.7, 0, 1.7) }
          s.shake(0.75 * near)
        }
        const rate = mode === 'erupting' ? 34 : mode === 'warning' ? 20 : 5
        for (it.wisps += dt * rate; it.wisps > 1; it.wisps--) {
          const a = Math.random() * 6.283, q = Math.random()
          if (mode === 'erupting') {
            if (q < 0.5) fx.spawn(SPARK, v.x, it.y + 0.6, v.z, Math.cos(a) * 4 * Math.random(), 11 + Math.random() * 9, Math.sin(a) * 4 * Math.random(), 1.3, 0.045, 0.02, 7, 2.2, 0.35, 1, 9, 0.5)
            else fx.spawn(PUFF, v.x, it.y + 1, v.z, Math.cos(a) * 2.6, 9, Math.sin(a) * 2.6, 2.1, 0.7, 3.2, 0.2, 0.1, 0.05, 0.6, 0, 0.9)
          } else {
            const w = mode === 'warning' ? 1 : 0, rr = q < 0.35 ? 0.3 : v.radius * Math.random()
            const x = v.x + Math.cos(a) * rr, z = v.z + Math.sin(a) * rr
            fx.spawn(PUFF, x, groundHeight(x, z, s.seed) + 0.25, z, 0.15, 0.7 + w * 2.2, 0.1, 2.4 - w, 0.14, 0.85 + w * 0.3, 0.2 + dr * 1.05, 0.12 + dg * 1.6, 0.06 + db * 2, 0.3 + w * 0.3, 0, 0.3)
          }
        }
        if (mode !== 'quiet') s.shake(dt * near * (mode === 'erupting' ? 2.2 : 0.9))
      }
      it.last = mode
    }
    if (best >= 0) {
      const v = vents[best], it = this.items[best]
      this.light.position.set(v.x, it.y + 2.2, v.z)
      this.light.intensity = Math.max(0, it.glow - 0.3) * 80
    }
  }
}

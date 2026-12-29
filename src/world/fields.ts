// Endless volumes of drifting quads that wrap around the camera: motes, ground haze, gust streaks, rain, cloud.
import {
  CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, ShaderMaterial, Vector3, type Texture,
} from 'three'
import { groundHeight } from '../game/terrain'
import { fogUniforms } from './haze'
import { ease, rng, smooth } from './geo'
import { NOISE } from './glsl'
import { PUFF } from './particles'
import { HEIGHT_SPAN } from './ground'
import type { Stage } from './stage'

interface Opt { count: number; box: [number, number, number]; size: [number, number]; color: [number, number, number]; streak?: number; puffy?: boolean; hug?: boolean; fogReach?: number }

class Field {
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  scroll = new Vector3()
  dir = new Vector3(0, 1, 0)
  u
  constructor(o: Opt, seed: number, height: Texture) {
    const r = rng(seed), g = new InstancedBufferGeometry(), q = new PlaneGeometry(2, 2)
    g.index = q.index
    g.attributes.position = q.attributes.position
    const base = new Float32Array(o.count * 4)
    for (let i = 0; i < base.length; i++) base[i] = r()
    g.setAttribute('aBase', new InstancedBufferAttribute(base, 4))
    g.instanceCount = o.count
    this.u = {
      ...fogUniforms(), uScroll: { value: this.scroll }, uDir: { value: this.dir }, uBox: { value: new Vector3(...o.box) },
      uSize: { value: new Vector3(o.size[0], o.size[1], o.streak ?? 0) }, uColor: { value: new Vector3(...o.color) },
      uAlpha: { value: 0 }, tHeight: { value: height }, uTime: { value: 0 }, uReach: { value: o.fogReach ?? 1 },
    }
    this.mesh = new Mesh(g, new ShaderMaterial({
      defines: { HEIGHT_SPAN: HEIGHT_SPAN.toFixed(1), ...(o.streak ? { STREAK: 1 } : {}), ...(o.puffy ? { PUFFY: 1 } : {}), ...(o.hug ? { HUG: 1 } : {}) },
      side: DoubleSide, fog: true, transparent: true, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: this.u,
      vertexShader: `
        attribute vec4 aBase; uniform vec3 uScroll, uDir, uBox, uSize; uniform sampler2D tHeight;
        varying vec2 vUv; varying float vFade, vSeed; varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){
          vUv = position.xy; vSeed = aBase.w;
          vec3 p = aBase.xyz * uBox + uScroll * (.7 + .6 * aBase.w);
          vec3 rel = mod(p - cameraPosition + uBox * .5, uBox) - uBox * .5;
          vec3 e = 1. - smoothstep(.36, .5, abs(rel) / uBox);
          vec3 w = rel + cameraPosition;
          #ifdef HUG
            w.y = texture2D(tHeight, w.xz / HEIGHT_SPAN + .5).x + .3 + aBase.y * uBox.y; e.y = 1.;
          #endif
          vFade = e.x * e.y * e.z;
          float s = mix(uSize.x, uSize.y, aBase.w * aBase.w);
          vec4 mvPosition = viewMatrix * vec4(w, 1.);
          #ifdef STREAK
            vec3 d = mat3(viewMatrix) * uDir;
            vec3 side = normalize(cross(d, mvPosition.xyz) + 1e-5);
            mvPosition.xyz += d * position.y * uSize.z * (.5 + aBase.w) + side * position.x * s;
          #else
            float a = aBase.w * 40.; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
            mvPosition.xy += R * position.xy * s * (1. + .0 * a);
          #endif
          gl_Position = projectionMatrix * mvPosition;
          vWorld = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz + cameraPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uAlpha, uTime, uReach; varying vec2 vUv; varying float vFade, vSeed; varying vec3 vWorld; uniform sampler2D tHeight;
        ${NOISE}
        #include <fog_pars_fragment>
        void main(){
          #ifdef STREAK
            float a = smoothstep(1., 0., abs(vUv.x)) * smoothstep(1., .2, abs(vUv.y)) * smoothstep(0., 1.1, vWorld.y - texture2D(tHeight, vWorld.xz / HEIGHT_SPAN + .5).x);
          #else
            float d = length(vUv), a = smoothstep(1., 0., d);
            #ifdef PUFFY
              a *= smoothstep(.25, .8, fbm2(vUv * 1.7 + vSeed * 77. + uTime * .03) + .25 * (1. - d));
              a *= smoothstep(1.5, 9., -vFogView.z) * smoothstep(0., 2.8, vWorld.y - texture2D(tHeight, vWorld.xz / HEIGHT_SPAN + .5).x);
            #else
              a *= smoothstep(1., 4., -vFogView.z);
            #endif
          #endif
          a *= uAlpha * vFade;
          if (a < .003) discard;
          vec3 c = mix(uColor, hazeTint(fogDir()), fogAmount(uReach));
          gl_FragColor = vec4(c * a, a);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
  }
  alpha(v: number) { this.u.uAlpha.value = v; this.mesh.visible = v > 0.004 }
}

export class Weather {
  group = new Group()
  private motes: Field
  private low: Field
  private streaks: Field
  private sheets: Field
  private rain: Field
  private cloud: Field
  private wasWarning = false
  private streak = 0

  constructor(height: Texture) {
    this.motes = new Field({ count: 420, box: [34, 14, 34], size: [0.01, 0.026], color: [0.95, 0.5, 0.2] }, 1, height)
    this.low = new Field({ count: 34, box: [90, 2.6, 90], size: [5, 12], color: [0.62, 0.27, 0.085], puffy: true, hug: true }, 2, height)
    this.streaks = new Field({ count: 620, box: [44, 11, 44], size: [0.012, 0.05], color: [1.5, 0.95, 0.45], streak: 1.5 }, 3, height)
    this.sheets = new Field({ count: 46, box: [60, 9, 60], size: [0.6, 1.7], color: [1.0, 0.55, 0.2], streak: 9 }, 4, height)
    this.rain = new Field({ count: 900, box: [34, 34, 34], size: [0.012, 0.034], color: [2.0, 1.75, 1.1], streak: 0.9 }, 5, height)
    this.cloud = new Field({ count: 90, box: [110, 90, 110], size: [9, 26], color: [0.92, 0.62, 0.2], puffy: true }, 6, height)
    for (const f of [this.motes, this.low, this.streaks, this.sheets, this.rain, this.cloud]) this.group.add(f.mesh)
    this.rain.dir.set(0.06, 1, 0).normalize()
  }

  update(s: Stage) {
    const { dt, run, focus } = s
    const g = run.gust
    const gx = Math.sin(g.angle), gz = -Math.cos(g.angle)
    const near = 1 - smooth(12, 60, s.altitude)

    const wind = 0.35 + s.gust * 13
    this.motes.scroll.x += (s.gust > 0.02 ? gx * wind : 0.35) * dt
    this.motes.scroll.z += (s.gust > 0.02 ? gz * wind : 0.12) * dt
    this.motes.scroll.y += (0.05 + Math.sin(s.time * 0.3) * 0.05) * dt
    this.motes.alpha(0.75 * near)

    this.low.scroll.x += (0.5 + gx * s.gust * 10) * dt
    this.low.scroll.z += (0.2 + gz * s.gust * 10) * dt
    this.low.u.uTime.value = s.time
    this.low.alpha(0.42 * near)

    // Gust: thin telegraph streaks first, then sheets and a wall of dust rolling over the rover.
    const live = s.mode === 'surface'
    const want = live ? (g.warning ? 0.32 : g.strength) : 0
    this.streak += (want - this.streak) * ease(g.warning ? 3 : 7, dt)
    const sp = (g.warning ? 9 : 24) * dt
    for (const f of [this.streaks, this.sheets]) {
      f.dir.set(gx, 0.02, gz)
      f.scroll.x += gx * sp
      f.scroll.z += gz * sp
    }
    this.streaks.alpha(this.streak * 0.8)
    this.sheets.alpha(Math.max(0, this.streak - 0.3) * 0.6)
    if (live && g.warning && !this.wasWarning) {
      for (let i = 0; i < 54; i++) {
        const row = Math.random(), side = (Math.random() - 0.5) * 62, back = -36 - row * 9
        const x = focus.x + gx * back - gz * side, z = focus.z + gz * back + gx * side
        const b = 0.8 + Math.random() * 0.4
        s.fx.spawn(PUFF, x, groundHeight(x, z, s.seed) + Math.random() ** 1.6 * 6, z, gx * 24, 0, gz * 24, 3.4, 3, 6.5, 0.8 * b, 0.4 * b, 0.14 * b, 0.8, 0, 0)
      }
    }
    this.wasWarning = g.warning

    // Falling through the deck: cloud, then acid rain that boils off halfway down, then murk.
    const air = s.mode === 'descent' || s.mode === 'ascent' ? 1 : 0
    const f = s.altFrac
    // Scroll is slower than the true fall so the layers stay readable.
    this.cloud.scroll.y -= run.craft.vy * 0.15 * dt * air
    this.cloud.u.uTime.value = s.time
    this.cloud.alpha(air * (0.2 + 0.6 * smooth(0.4, 0.75, f)) * smooth(0.12, 0.35, f))
    const rain = air * smooth(0.3, 0.55, f) * (1 - smooth(0.85, 0.97, f))
    this.rain.scroll.y += 9 * dt
    this.rain.u.uSize.value.z = 0.15 + 1.1 * smooth(0.32, 0.65, f)
    this.rain.alpha(rain * 0.75)
  }
}

// Terrain: chunked grid sampled from groundHeight, with plates, cracks, sulfur and metal frost in the shader.
// Crack patterns are baked once to a tiling texture so they are mip-mapped instead of shimmering.
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RedFormat, RepeatWrapping,
  RGBAFormat, ShaderMaterial, UnsignedByteType, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { regionOf } from '../game/regions'
import { grainHeading, groundHeight, riftCoords, WORLD_RADIUS } from '../game/terrain'
import type { GameState, SampleKind } from '../game/types'
import { NOISE } from './glsl'
import { LOOKS } from './look'
import type { Stage } from './stage'

const CELL = 0.8 // a quarter of the finest noise cell, so its lattice points land on vertices
const QUADS = 40
const HALF = 5.5
const REACH = 176

/** Drawn height. Identical to the sim wherever the rover can go (5 m past the rim); beyond, the wall eases off so it
 *  stays below the clouds instead of cutting shapes into them. */
export function drawnHeight(x: number, z: number, seed: number) {
  const over = Math.max(0, Math.hypot(x, z) - WORLD_RADIUS)
  const h = groundHeight(x, z, seed)
  return over > 8 ? h - over * over * 0.05 + 3.2 + (over - 8) * 0.22 : h
}
export const MAX_VENTS = 24
export const MAX_BOLTS = 4
export const HEIGHT_SPAN = 352

const BAKE = `
varying vec2 vUv;
${NOISE}
float pn(vec2 p, float per){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h12(a), h12(vec2(b.x, a.y)), f.x), mix(h12(vec2(a.x, b.y)), h12(b), f.x), f.y);
}
float pf(vec2 u, float per){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * pn(u * per + float(i) * 3., per); per *= 2.; a *= .5; } return s / .97; }
// x: distance to the nearest plate edge, y: plate id, zw: offset from plate centre
vec4 plates(vec2 p, float per){
  vec2 n = floor(p), f = fract(p), mg, mr, id; float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), c = mod(n + g, per), r = g + .08 + .84 * h22(c + per * 3.) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = c; }
  }
  md = 8.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), r = g + .08 + .84 * h22(mod(n + g, per) + per * 3.) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr)));
  }
  return vec4(md, h12(id + 9.), mr);
}
void surface(vec2 u, out float height, out vec4 info){
  vec2 warp = vec2(pf(u, 9.), pf(u + .37, 9.)) - .5;
  vec4 big = plates(u * 6. + warp * .55, 6.);
  vec4 sub = plates(u * 19. + warp * 1.1, 19.);
  float fine = pf(u + .11, 40.), mid = pf(u + .53, 12.);
  float crack = smoothstep(.0, .085, big.x + (fine - .5) * .05);
  float hair = smoothstep(.0, .06, sub.x) ;
  float hairOn = smoothstep(.42, .62, mid);
  vec2 tilt = vec2(h12(vec2(big.y * 71., 1.)), h12(vec2(big.y * 37., 5.))) - .5;
  height = crack * .55 + dot(big.zw, tilt) * .38 + big.y * .16 + mix(1., hair, hairOn) * .1 + fine * .16 + mid * .1;
  info = vec4(big.y, crack, mix(1., hair, hairOn), fine);
}`

export function bakeGround(gl: WebGLRenderer) {
  const size = 1024
  const make = (type: typeof HalfFloatType | typeof UnsignedByteType, mips: boolean) => {
    const t = new WebGLRenderTarget(size, size, { type, format: RGBAFormat, depthBuffer: false, generateMipmaps: mips })
    t.texture.wrapS = t.texture.wrapT = RepeatWrapping
    if (mips) { t.texture.minFilter = LinearMipmapLinearFilter; t.texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()) }
    return t
  }
  const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  const h = make(HalfFloatType, false), relief = make(UnsignedByteType, true), info = make(UnsignedByteType, true)
  const prev = gl.getRenderTarget()
  const run = (frag: string, target: WebGLRenderTarget) => {
    const m = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { tH: { value: h.texture } }, depthTest: false, depthWrite: false })
    const q = new FullScreenQuad(m)
    gl.setRenderTarget(target)
    q.render(gl)
    m.dispose()
    q.dispose()
  }
  run(`${BAKE} void main(){ float x; vec4 i; surface(vUv, x, i); gl_FragColor = vec4(x, 0., 0., 1.); }`, h)
  run(`varying vec2 vUv; uniform sampler2D tH; void main(){ float e = 1. / ${size}.;
    float c = texture2D(tH, vUv).x;
    vec2 g = vec2(texture2D(tH, vUv + vec2(e, 0.)).x - texture2D(tH, vUv - vec2(e, 0.)).x, texture2D(tH, vUv + vec2(0., e)).x - texture2D(tH, vUv - vec2(0., e)).x);
    float wide = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .785; wide += texture2D(tH, vUv + vec2(cos(a), sin(a)) * e * 9.).x; }
    float ao = clamp(1. - (wide / 8. - c) * 1.9, 0., 1.);
    gl_FragColor = vec4(clamp(-g * 3.2 * .5 + .5, 0., 1.), ao, clamp(c, 0., 1.)); }`, relief)
  run(`${BAKE} void main(){ float x; vec4 i; surface(vUv, x, i); gl_FragColor = i; }`, info)
  gl.setRenderTarget(prev)
  h.dispose()
  return { relief, info }
}

const STAIN: Record<SampleKind, Color> = {
  basalt: new Color(0.11, 0.04, 0.018), glass: new Color(0.05, 0.055, 0.03), frost: new Color(0.03, 0.03, 0.034), signal: new Color(0.03, 0.034, 0.045),
  sulfide: new Color(0.1, 0.08, 0.02), zircon: new Color(0.08, 0.04, 0.03), ripple: new Color(0.08, 0.07, 0.05), recorder: new Color(0.03, 0.03, 0.03), keystone: new Color(0.03, 0.034, 0.045),
}

export class Ground {
  group = new Group()
  /** Coarse ground height for soft haze: covers HEIGHT_SPAN metres, centred on the lander. */
  height: DataTexture
  private material: MeshStandardMaterial
  private vents = Array.from({ length: MAX_VENTS }, () => new Vector4(0, 0, 0, 0))
  private rover = new Vector4(0, 0, 0, 1)
  private shade = new Vector4(0, 0, 0, 0) // rover shadow, lander shadow, time, seam pulse travelled
  private bolts = Array.from({ length: MAX_BOLTS }, () => new Vector4(0, 0, 0, 0))
  private kind = new Vector4() // dune, highland, rift, seam power
  private wind = new Vector4() // sin and cos of the grain heading
  /** x, z, reach, light: the ground around the heart */
  heart = new Vector4(0, 0, 0, 0)
  seam = new Color(1.5, 0.2, 0.03)
  seamPower = 1
  private jobs: (() => void)[] = []

  constructor(run: GameState, private baked: ReturnType<typeof bakeGround>) {
    const look = LOOKS[regionOf(run.seed)], a = grainHeading(run.seed)
    this.kind.set(...look.kind, 1)
    this.wind.set(Math.sin(a), Math.cos(a), 0, 0)
    this.material = new MeshStandardMaterial({ roughness: 0.9, metalness: 0 })
    this.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        tRelief: { value: this.baked.relief.texture }, tInfo: { value: this.baked.info.texture },
        uVents: { value: this.vents }, uRover: { value: this.rover }, uShade: { value: this.shade },
        uBolts: { value: this.bolts }, uKind: { value: this.kind }, uWind: { value: this.wind }, uHeart: { value: this.heart }, uSeam: { value: this.seam },
      })
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aStain; attribute vec2 aLie; varying vec4 vStain; varying vec2 vLie; varying vec3 vW, vN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStain = aStain; vLie = aLie; vW = position; vN = normal;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          uniform sampler2D tRelief, tInfo; uniform vec4 uVents[${MAX_VENTS}], uRover, uShade, uBolts[${MAX_BOLTS}], uKind, uWind, uHeart; uniform vec3 uSeam;
          varying vec4 vStain; varying vec2 vLie; varying vec3 vW, vN;
          float gRough, gMetal, gRelief; vec3 gGlow, gNormal, gBump;`)
        .replace('#include <color_fragment>', `
          vec2 w = vW.xz;
          vec4 A = texture2D(tRelief, w / 15.), I = texture2D(tInfo, w / 15.);
          vec2 w2 = mat2(.8, .6, -.6, .8) * w / 47.;
          vec4 B = texture2D(tRelief, w2), J = texture2D(tInfo, w2);
          float macro = texture2D(tInfo, w2 * .37 + .3).w * .5 + J.w * .5;
          float up = clamp(vN.y, 0., 1.);
          float ao = A.z * mix(1., B.z, .5);
          float soft = uKind.x; // ash buries the plates
          gRelief = 1. - soft * .82; gBump = vec3(0.); gGlow = vec3(0.);
          ao = mix(ao, .92 + .08 * ao, soft);
          float crack = min(I.y, mix(1., smoothstep(.0, .4, J.y), .85));
          vec3 rock = mix(vec3(.0085, .0058, .0048), vec3(.030, .0195, .0145), I.x * .65 + I.w * .5);
          rock = mix(rock, vec3(.038, .0165, .009), smoothstep(.5, .75, macro) * .55);
          crack = mix(crack, 1., soft * .97); I.z = mix(I.z, 1., soft);
          // sulfur gathers in the joints and bleeds onto the plates
          float sul = smoothstep(.44, .68, macro + (I.w - .5) * .5);
          sul *= 1. - soft * .8 - uKind.y * .75 - uKind.z * .6;
          float joint = smoothstep(.9, .2, crack) * (.12 * (1. - soft) + .8 * sul) + smoothstep(.8, .2, I.z) * .3 * sul;
          vec3 sulfur = mix(vec3(.17, .105, .014), vec3(.44, .335, .05), I.w);
          diffuseColor.rgb = mix(rock, sulfur, clamp(joint, 0., 1.) * .8);
          diffuseColor.rgb *= mix(1., .16, smoothstep(.28, .0, crack)); // black gap in the middle of the joint
          gRough = .92 - .16 * I.x; gMetal = 0.;
          // metal frost on the heights
          if (uKind.x > .5) {
            float down = w.x * uWind.x - w.y * uWind.y, across = w.x * uWind.y + w.y * uWind.x;
            float bend = (J.w - .5) * .5 + sin(across * .5 + sin(across * .17) * 2.) * .16;
            float ph = (down + bend) * 10.6, ph2 = (down + bend * 1.6 + sin(across * .16) * .8) * 2.1;
            float near = smoothstep(2.4, .5, fwidth(ph)), far = smoothstep(2.2, .4, fwidth(ph2));
            float rp = ph - .6 * sin(ph), rp2 = ph2 - .6 * sin(ph2);
            float lee = dot(vN.xz, vec2(uWind.x, -uWind.y)); // + on the steep, sheltered side
            float flatness = smoothstep(.62, .3, lee);
            gBump += vec3(uWind.x, 0., -uWind.y) * (cos(rp) * .34 * near + cos(rp2) * .16 * far) * (.35 + .65 * flatness);
            vec3 ash = mix(vec3(.015, .0125, .0112), vec3(.044, .0355, .029), smoothstep(.25, .8, macro * .7 + I.w * .3));
            ash = mix(ash, vec3(.088, .068, .051), smoothstep(-.02, -.3, lee) * .55); // pale, wind-packed windward side
            ash *= mix(1., .42, smoothstep(.12, .5, lee)); // lee side, loose and dark
            ash *= 1. + (.3 * sin(rp) * near + .22 * sin(rp2) * far) * flatness;
            diffuseColor.rgb = mix(ash, diffuseColor.rgb, .06 + .25 * joint);
            gRough = .97;
          }
          if (uKind.y > .5) {
            float grain = I.x * .5 + I.w * .5;
            vec3 pale = mix(vec3(.062, .046, .038), vec3(.135, .105, .084), grain);
            // layered risers between the frosted treads
            float bed = vW.y * 2.3 + (J.w - .5) * 1.6 + (I.w - .5) * .5, riser = smoothstep(.965, .84, up);
            crack = mix(crack, 1., .55); ao = mix(ao, 1., .3);
            float band = fract(bed), band2 = h12(vec2(floor(bed), 3.));
            vec3 cliff = mix(vec3(.016, .0105, .009), vec3(.068, .035, .021), band2) * (.55 + .45 * smoothstep(.0, .25, band) * smoothstep(1., .8, band));
            diffuseColor.rgb = mix(mix(pale, diffuseColor.rgb, .25), cliff, riser);
          }
          if (uKind.z > .5) {
            float bed = vW.y * 1.3 + (J.w - .5) * 2., wall = smoothstep(.9, .7, up);
            vec3 cliff = mix(vec3(.016, .009, .0085), vec3(.070, .027, .017), h12(vec2(floor(bed), 7.))) * (.5 + .5 * smoothstep(0., .2, fract(bed)));
            diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.62, .5, .5), cliff, wall);
            // molten seams: the plate pattern stretched along the canyon, so every line runs downhill to the heart
            vec2 rv = vec2(vLie.y / 26., vLie.x / 88.);
            vec4 S = texture2D(tInfo, rv + (I.w - .5) * .006), S2 = texture2D(tInfo, rv * vec2(1.9, 1.3) + .37);
            float core = smoothstep(.34, .0, S.y) * smoothstep(.38, .56, S.w + S.x * .2) + .35 * smoothstep(.25, .0, S2.y) * smoothstep(.45, .6, S2.w);
            float halo = smoothstep(1., .3, S.y);
            float bedM = smoothstep(25., 11., abs(vLie.y)) * smoothstep(.68, .9, up) * smoothstep(9., 22., length(w));
            float run = .5 + .5 * sin(vLie.x * .17 - uShade.w + S.x * 1.4);
            float hotter = mix(.35, 1., smoothstep(-30., 90., vLie.x)) * uKind.w;
            gGlow += uSeam * (core * (.3 + 1.25 * run * run * run) + halo * .05 * (.4 + run)) * bedM * hotter;
            diffuseColor.rgb *= 1. - .85 * min(core, 1.) * bedM;
          }
          float bare = 1. - soft * .95 - uKind.z * .97, icy = uKind.y;
          float fr = bare * smoothstep(mix(1.7, -3.4, icy), mix(3.3, 2.4, icy), vW.y + (I.w - .5) * 2.2 + (macro - .5) * mix(2.5, 9., icy)) * smoothstep(mix(.8, .9, icy), mix(.96, .985, icy), up) * smoothstep(.25, .75, crack);
          vec3 silver = mix(vec3(.185, .195, .21), vec3(.30, .32, .35), icy) * (.6 + .8 * I.w);
          diffuseColor.rgb = mix(diffuseColor.rgb, silver, fr * .82);
          gRough = mix(gRough, .4, fr); gMetal = fr * .6;
          diffuseColor.rgb = mix(diffuseColor.rgb, vStain.rgb * (.6 + .8 * I.w), vStain.a * (.45 + .55 * crack));
          // vents: scorched disc, sulfur ring at the true danger radius
          if (uHeart.z > 0.) { // polished ground, grown in rings around the heart
            vec2 o = w - uHeart.xy; float d = length(o), k = smoothstep(uHeart.z, uHeart.z * .55, d + (J.w - .5) * 5.);
            float wob = d + sin(atan(o.y, o.x) * 5. + d * .35) * .3 + (J.w - .5) * .35;
            float g = fract(wob * .62), groove = smoothstep(.07, .0, min(g, 1. - g));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.011, .014, .019), vec3(.03, .036, .046), g), k * .92);
            gRough = mix(gRough, .3, k); gRelief *= 1. - k * .75;
            gBump += vec3(o.x, 0., o.y) / max(d, .1) * (g - .5) * .5 * k;
            float wave = .35 + .65 * pow(.5 + .5 * sin(d * .55 - uShade.z * 1.7), 3.);
            gGlow = gGlow * (1. - k) + vec3(.35, .75, 1.35) * groove * k * wave * uHeart.w;
          }
          for (int i = 0; i < ${MAX_VENTS}; i++) {
            vec4 v = uVents[i]; if (v.z <= 0.) continue;
            vec2 o = w - v.xy; float d = length(o); if (d > v.z + 1.5) continue;
            float inside = smoothstep(v.z, v.z - 1.6, d);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .011, .008) + sulfur * .25 * I.w, inside * .72);
            float ang = atan(o.y, o.x), n = I.w - .5;
            float band = smoothstep(.34, .2, abs(d - v.z + .15 + n * .35));
            band *= .3 + .7 * smoothstep(.32, .42, abs(fract(ang * 14. / 6.2832) - .5) + n * .25);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .60, .12), band * .9);
            float hot = smoothstep(1., .2, crack) + .4 * smoothstep(1., .3, I.z);
            gGlow += vec3(1.5, .32, .03) * hot * inside * v.w * v.w * (1.4 + 2. * smoothstep(v.z * .6, 0., d));
            gGlow += vec3(1.4, .5, .05) * band * v.w * v.w * 1.1;
          }
          // lightning: a cold, closing double ring, nothing like the broken yellow one
          for (int i = 0; i < ${MAX_BOLTS}; i++) {
            vec4 b = uBolts[i]; if (b.z <= 0.) continue;
            vec2 o = w - b.xy; float d = length(o); if (d > b.z + .6) continue;
            float ang = atan(o.y, o.x) / 6.28318, k = clamp(b.w, 0., 1.), blink = .75 + .25 * sin(uShade.z * mix(34., 12., k));
            float aa = fwidth(d) + .02;
            float rim = smoothstep(.17 + aa, .17 - aa, abs(d - b.z + .17));
            float close = smoothstep(.09 + aa, .09 - aa, abs(d - b.z * k)) * step(.35, fract(ang * 9. + uShade.z * .25));
            float ticks = step(b.z * .8, d) * step(d, b.z * .93) * step(.72, fract(ang * 24. - uShade.z * .12));
            float fill = smoothstep(b.z, 0., d) * .07 + .05 + .16 * pow(I.w, 3.) * step(d, b.z);
            float in1 = step(d, b.z);
            diffuseColor.rgb *= 1. - .82 * in1 * step(0., b.w);
            gGlow += b.w >= 0. ? vec3(.5, .7, 2.6) * (rim * 2.4 * blink + close * 1.5 + ticks * .9 + fill * (1.6 - k) * in1)
              : vec3(1.6, 2.1, 3.6) * smoothstep(b.z, 0., d) * 2.5 * (1. + b.w);
          }
          // soft contact shade under the machines
          vec2 q = w - uRover.xy; q = vec2(q.x * uRover.w + q.y * uRover.z, -q.x * uRover.z + q.y * uRover.w);
          vec2 e = max(abs(q) - vec2(.62, .95), 0.);
          float sh = uShade.x * .8 * exp(-dot(e, e) * 2.2);
          sh = max(sh, uShade.y * .72 * smoothstep(4.6, .8, length(w)));
          diffuseColor.rgb *= (1. - sh) * (.35 + .65 * ao);
          gGlow *= 1. - sh * .5;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
        .replace('#include <normal_fragment_maps>', `
          vec2 nn = (A.xy - .5) * 2.1 + (B.xy - .5) * 1.1;
          nn *= mix(1., .55, gMetal * 2.) * gRelief;
          gNormal = normalize(vN + vec3(nn.x, 0., nn.y) + gBump);
          normal = normalize((viewMatrix * vec4(gNormal, 0.)).xyz);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;')
    }
    const N = 256, d = new Uint16Array(N * N)
    this.height = new DataTexture(d, N, N, RedFormat, HalfFloatType, undefined, ClampToEdgeWrapping, ClampToEdgeWrapping, LinearFilter, LinearFilter)
    this.height.needsUpdate = true
    this.build(run)
    for (let j0 = 0; j0 < N; j0 += 8) this.jobs.push(() => {
      for (let j = j0; j < j0 + 8; j++) for (let i = 0; i < N; i++) {
        d[j * N + i] = DataUtils.toHalfFloat(drawnHeight(((i + 0.5) / N - 0.5) * HEIGHT_SPAN, ((j + 0.5) / N - 0.5) * HEIGHT_SPAN, run.seed))
      }
      if (j0 + 8 >= N) this.height.needsUpdate = true
    })
  }

  private build(run: GameState) {
    const side = QUADS + 1, pad = side + 2
    const rift = regionOf(run.seed) === 'rift'
    const chunks: [number, () => void][] = []
    const h = new Float32Array(pad * pad)
    const index = new Uint16Array(QUADS * QUADS * 6)
    let k = 0
    for (let j = 0; j < QUADS; j++) for (let i = 0; i < QUADS; i++) {
      const a = j * side + i, b = a + 1, c = a + side, d = c + 1
      if ((i + j) & 1) index.set([a, c, b, b, c, d], k)
      else index.set([a, c, d, a, d, b], k)
      k += 6
    }
    const sharedIndex = new BufferAttribute(index, 1)
    const span = QUADS * CELL
    for (let cj = -HALF; cj < HALF; cj++) for (let ci = -HALF; ci < HALF; ci++) {
      const cx = (ci + 0.5) * span, cz = (cj + 0.5) * span
      if (Math.hypot(cx, cz) > REACH) continue
      chunks.push([Math.hypot(cx, cz), () => {
      const x0 = ci * span, z0 = cj * span
      for (let j = 0; j < pad; j++) for (let i = 0; i < pad; i++) h[j * pad + i] = drawnHeight(x0 + (i - 1) * CELL, z0 + (j - 1) * CELL, run.seed)
      const pos = new Float32Array(side * side * 3), nor = new Float32Array(side * side * 3), st = new Float32Array(side * side * 4), lie = new Float32Array(side * side * 2)
      const near = run.deposits.filter((d) => Math.abs(d.x - cx) < span / 2 + 4 && Math.abs(d.z - cz) < span / 2 + 4)
      for (let j = 0, p = 0, q = 0; j < side; j++) for (let i = 0; i < side; i++, p += 3, q += 4) {
        const o = (j + 1) * pad + i + 1, x = x0 + i * CELL, z = z0 + j * CELL
        pos[p] = x; pos[p + 1] = h[o]; pos[p + 2] = z
        const nx = (h[o - 1] - h[o + 1]) / (2 * CELL), nz = (h[o - pad] - h[o + pad]) / (2 * CELL), l = Math.hypot(nx, 1, nz)
        if (rift) { const c = riftCoords(x, z, run.seed); lie[(p / 3) * 2] = c.along; lie[(p / 3) * 2 + 1] = c.off }
        nor[p] = nx / l; nor[p + 1] = 1 / l; nor[p + 2] = nz / l
        for (const d of near) {
          const a = Math.max(0, 1 - Math.hypot(d.x - x, d.z - z) / 3.4)
          if (a > st[q + 3]) { const c = STAIN[d.kind]; st[q] = c.r; st[q + 1] = c.g; st[q + 2] = c.b; st[q + 3] = Math.min(0.9, a * 1.5) }
        }
      }
      const g = new BufferGeometry()
      g.setIndex(sharedIndex)
      g.setAttribute('position', new BufferAttribute(pos, 3))
      g.setAttribute('normal', new BufferAttribute(nor, 3))
      g.setAttribute('aStain', new BufferAttribute(st, 4))
      g.setAttribute('aLie', new BufferAttribute(lie, 2))
      const m = new Mesh(g, this.material)
      m.receiveShadow = true
      m.matrixAutoUpdate = false
      this.group.add(m)
      }])
    }
    chunks.sort((a, b) => a[0] - b[0])
    for (const c of chunks) this.jobs.push(c[1])
  }

  /** Builds more of the ground for about `ms`. The descent starts in thick cloud, so the land can arrive in slices. */
  work(ms: number) {
    const end = performance.now() + ms
    while (this.jobs.length && performance.now() < end) this.jobs.shift()!()
  }

  setBolt(i: number, x: number, z: number, r: number, k: number) { this.bolts[i]?.set(x, z, r, k) }
  setVent(i: number, x: number, z: number, r: number, glow: number) { this.vents[i]?.set(x, z, r, glow) }

  update(s: Stage) {
    const r = s.rover
    this.rover.set(r.root.position.x, r.root.position.z, Math.sin(r.root.rotation.y), Math.cos(r.root.rotation.y))
    this.shade.set(r.root.visible ? 1 : 0, Math.max(0, 1 - s.altitude / 9), s.time, this.shade.w + s.dt * (s.reduced ? 0.7 : 1.9) * Math.max(0.3, this.seamPower))
    this.kind.w = this.seamPower
  }

  dispose() { this.jobs.length = 0; this.height.dispose() }
}

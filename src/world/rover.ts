// The rover: a white pressure sphere slung on six wheels. Everything it suffers shows on the model.
import {
  CapsuleGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion,
  SphereGeometry, SpotLight, TorusGeometry, Vector2, Vector3, ConeGeometry, ShaderMaterial, AdditiveBlending, DoubleSide,
} from 'three'
import { groundHeight } from '../game/terrain'
import type { GameEvent, PartId, SampleKind, UpgradeId } from '../game/types'
import { useApp } from '../runtime'
import { CARGO } from './finds'
import { NOISE } from './glsl'
import { at, box, clamp, ease, merge, rod, smooth, wrapAngle } from './geo'
import { fogUniforms } from './haze'
import { HEART_CLEAR } from './heart'
import { rampDeck } from './lander'
import { CHIP, PUFF, SPARK } from './particles'
import type { Stage } from './stage'

const WR = 0.42, WX = 1.02
const WZ = [-1.12, 0.02, 1.14]
const HUB_Y = 0.86 // chassis height above the wheel plane
const ARM: [number, number, number] = [0.5, 0.98, -0.98]
const L1 = 0.86, L2 = 0.8
const SLOTS = 12
const KINDS = Object.keys(CARGO) as SampleKind[]

/** Adds dents, scorching and heat glow, driven by shared uniforms, to a standard material. */
function wear(mat: MeshStandardMaterial, u: Record<string, { value: number }>, o: { dent?: boolean; hot: number; rim?: number }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uDamage; varying vec3 vObj; varying float vDent;\n${NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; vDent = 0.;
        ${o.dent ? `vDent = smoothstep(.93 - uDamage * .42, 1.02 - uDamage * .32, n3(position * 2.3 + 5.) + .18 * n3(position * 6.)) * uDamage;
        transformed -= normalize(position - vec3(0., 1.42, 0.)) * vDent * .2;` : ''}`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uDamage, uHeat; varying vec3 vObj; varying float vDent;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = fbm3(vObj * 2.6 + 9.), speck = n3(vObj * 13.);
        float low = smoothstep(1.5, .5, vObj.y);
        diffuseColor.rgb *= 1. - .3 * low * grime;
        float burn = smoothstep(.98 - uDamage * .62, 1.12 - uDamage * .5, grime + speck * .16 + vDent * .45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022, .015, .012), clamp(burn, 0., 1.) * .93);
        diffuseColor.rgb *= 1. - vDent * .55;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1., .055, .008) * uHeat * uHeat * ${o.hot.toFixed(2)} * (.35 + grime);
        ${o.rim ? `totalEmissiveRadiance += vec3(.5, .8, .9) * ${o.rim.toFixed(2)} * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.5) * (1. - burn);` : ''}`)
  }
  mat.customProgramCacheKey = () => `wear${o.dent}${o.hot}${o.rim}`
  return mat
}

const v = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q = new Quaternion(), m4 = new Matrix4(), one = new Vector3(1, 1, 1)

export class RoverModel {
  root = new Group()
  /** 0 = out on the surface, 1 = stowed in the lander */
  boarded = 0
  body = new Group()
  /** where it is drawn: the sim's position, eased off the lander's legs and the heart's foot */
  x = 0; z = 0
  get height() { return this.y }
  private wear = { uDamage: { value: 0 }, uHeat: { value: 0 } }
  private wheels: Group[] = []
  private spin = [0, 0, 0, 0, 0, 0]
  private links: Mesh[] = []
  private hubY = [0, 0, 0, 0, 0, 0]
  private yaw = new Group()
  private upper = new Group()
  private fore = new Group()
  private wrist = new Group()
  private bit = new Group()
  private tip = new Object3D()
  private deploy = 0
  private cargo: InstancedMesh
  private cells: InstancedMesh
  private lamps: MeshStandardMaterial
  private eye: MeshStandardMaterial
  private spot = new SpotLight(0xdff1ff, 0, 34, 0.52, 0.75, 1.1)
  private cones: ShaderMaterial
  private mast = new Group()
  private whip = new Object3D()
  private droop = 0; private droopV = 0
  /** repair gestures, each eased 0..1 */
  private g = { clamp: 0, bleed: 0, teeth: 0, tune: 0, timing: 0 }
  private squeeze = 0; private lean = 0; private notch = 0; private lastAt = 0; private kick = 0; private dial = 0; private lastHits = 0
  private collar = new Group()
  private rings: Mesh[] = []
  private ringMat = new MeshStandardMaterial({ color: '#000000', emissive: '#5fe6d8', transparent: true, opacity: 0, depthWrite: false })
  private kits: [UpgradeId, number, Mesh][] = []
  private y = 0; private vy = 0; private pitch = 0; private roll = 0
  private lastHeading = 0; private turn = 0; private lastSpeed = 0; private accel = 0
  private first = true
  private timers = { steam: 0, drip: 0, spark: 0, dust: 0, smoke: 0, drill: 0, static: 0 }
  private dead = 0
  private shownCargo = -1

  constructor() {
    const std = (color: number | string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness })
    const ceramic = wear(std('#dde8ee', 0.38, 0), this.wear, { dent: true, hot: 0.05, rim: 0.1 })
    const plate = wear(std('#dde8ee', 0.38, 0), this.wear, { hot: 0.05, rim: 0.1 }) // same paint on parts too small to dent
    const tealPlate = wear(std('#04877f', 0.45, 0.1), this.wear, { hot: 0.04, rim: 0.12 })
    const metal = wear(std('#4d5257', 0.5, 0.75), this.wear, { hot: 0.36 })
    const dark = wear(std('#1b1d20', 0.75, 0.3), this.wear, { hot: 0.09 })
    const teal = wear(std('#04877f', 0.45, 0.1), this.wear, { dent: true, hot: 0.04, rim: 0.12 })
    this.eye = std('#050a0c', 0.08, 0.2)
    this.eye.emissive.set('#1fb8ae')
    this.lamps = std('#ffffff', 0.4, 0)
    this.lamps.emissive.set('#e6f5ff')
    const mesh = (g: ReturnType<typeof merge>, m: MeshStandardMaterial, parent: Object3D) => {
      const o = new Mesh(g, m)
      o.castShadow = true
      parent.add(o)
      return o
    }

    // Body, in chassis space: y = 0 is the wheel contact plane.
    const C = 1.42
    mesh(merge([
      at(new SphereGeometry(0.86, 48, 32), [0, C, 0], [0, 0, 0], [1, 0.94, 1.04]),
      at(new CylinderGeometry(0.3, 0.38, 0.16, 24), [0, C + 0.82, 0.1]), // hatch
    ]), ceramic, this.body)
    mesh(merge([
      box(0.3, 0.3, 0.75, [-0.86, 1.0, 0.25]), box(0.3, 0.3, 0.75, [0.86, 1.0, 0.25]), // side pods
      at(new CylinderGeometry(0.15, 0.15, 0.3, 20), [0.86, 1.0, -0.13], [Math.PI / 2, 0, 0]),
      at(new CylinderGeometry(0.15, 0.15, 0.3, 20), [-0.86, 1.0, -0.13], [Math.PI / 2, 0, 0]),
    ]), plate, this.body)
    mesh(merge([
      at(new TorusGeometry(0.868, 0.055, 10, 56), [0, C, 0], [Math.PI / 2, 0, 0], [1, 1.04, 1.5]), // belt
    ]), teal, this.body)
    mesh(merge([
      at(new TorusGeometry(0.315, 0.035, 8, 28), [0, C + 0.12, -0.83], [-0.13, 0, 0]), // eye ring
      box(0.04, 0.1, 0.5, [-1.02, 1.03, 0.25]), box(0.04, 0.1, 0.5, [1.02, 1.03, 0.25]),
      at(new CylinderGeometry(0.31, 0.31, 0.03, 24), [0, C + 0.9, 0.1]),
    ]), tealPlate, this.body)
    const fins = []
    for (let i = 0; i < 7; i++) fins.push(box(0.035, 0.42, 0.34, [-0.36 + i * 0.12, C + 0.56, 0.72], [-0.62, 0, 0]))
    mesh(merge([
      ...fins,
      rod([-0.45, C + 0.44, 0.62], [0.45, C + 0.44, 0.62], 0.045), rod([-0.45, C + 0.62, 0.86], [0.45, C + 0.62, 0.86], 0.03),
      box(1.35, 0.16, 1.9, [0, 0.74, 0.0]), box(0.9, 0.14, 2.35, [0, 0.72, 0]), // spine
      rod([-0.62, 0.82, -0.5], [-0.62, 1.12, -0.3], 0.06), rod([0.62, 0.82, -0.5], [0.62, 1.12, -0.3], 0.06),
      rod([-0.62, 0.82, 0.5], [-0.62, 1.12, 0.3], 0.06), rod([0.62, 0.82, 0.5], [0.62, 1.12, 0.3], 0.06),
      at(new CylinderGeometry(0.17, 0.2, 0.22, 16), [ARM[0], ARM[1] - 0.12, ARM[2]]), // arm turret
      rod([-0.62, 0.86, -1.02], [0.3, 0.86, -1.02], 0.05), // light bar
      rod([-0.62, 0.78, 1.12], [-0.62, 1.36, 1.42], 0.03), rod([0.62, 0.78, 1.12], [0.62, 1.36, 1.42], 0.03), // rack posts
      rod([-0.64, 1.36, 1.42], [0.64, 1.36, 1.42], 0.028), rod([-0.64, 0.84, 1.18], [0.64, 0.84, 1.18], 0.04), box(1.3, 0.05, 0.5, [0, 0.8, 1.28]),
    ]), metal, this.body)
    mesh(merge([
      at(new TorusGeometry(0.862, 0.014, 6, 56), [0, C, 0], [0, 0.55, 0], [1.005, 0.945, 1.04]), // panel seams
      at(new TorusGeometry(0.862, 0.014, 6, 56), [0, C, 0], [0, -0.55, 0], [1.005, 0.945, 1.04]),
      at(new CylinderGeometry(0.31, 0.36, 0.12, 24), [0, C + 0.12, -0.8], [Math.PI / 2 - 0.13, 0, 0]),
      box(0.5, 0.2, 1.4, [0, 0.62, 0]),
      at(new TorusGeometry(0.385, 0.02, 6, 28), [0, C + 0.755, 0.1], [Math.PI / 2, 0, 0]),
    ]), dark, this.body)
    const eye = mesh(merge([at(new SphereGeometry(0.29, 24, 14, 0, 6.283, 0, 1.15), [0, C + 0.1, -0.76], [-Math.PI / 2 - 0.13, 0, 0], [1, 0.62, 1])]), this.eye, this.body)
    eye.castShadow = false
    mesh(merge([-0.55, 0.12].map((x) => at(new CylinderGeometry(0.1, 0.07, 0.12, 18), [x, 0.88, -1.09], [-Math.PI / 2, 0, 0]))), this.lamps, this.body).castShadow = false

    // Whip antenna, with a rung added for each antenna upgrade.
    this.mast.position.set(-0.38, C + 0.66, 0.38)
    mesh(merge([at(new CylinderGeometry(0.05, 0.065, 0.12, 12), [0, 0.03, 0]), rod([0, 0, 0], [0, 1.2, 0], 0.022, 0.01, 6)]), metal, this.mast)
    mesh(merge([at(new SphereGeometry(0.05, 10, 8), [0, 1.22, 0])]), tealPlate, this.mast)
    this.whip.position.y = 1.22
    this.mast.add(this.whip)
    this.body.add(this.mast)
    const kit = (id: UpgradeId, level: number, g: ReturnType<typeof merge>, m: MeshStandardMaterial, parent: Object3D = this.body) => this.kits.push([id, level, mesh(g, m, parent)])
    for (let i = 0; i < 3; i++) kit('antenna', i + 1, merge([rod([-0.2 + i * 0.045, 0.95 - i * 0.17, 0], [0.2 - i * 0.045, 0.95 - i * 0.17, 0], 0.012, 0.012, 5), rod([0, 0.95 - i * 0.17, -0.1], [0, 0.95 - i * 0.17, 0.1], 0.01, 0.01, 5)]), metal, this.mast)
    // Other upgrades that show: hull straps, coolant bottles, thicker springs.
    for (let i = 0; i < 3; i++) kit('hull', i + 1, merge([at(new TorusGeometry(0.875, 0.028, 6, 48, 1.9), [0, C, 0], [0, Math.PI / 2 + (i - 1) * 0.5, 0.62], [1.03, 0.955, 1])]), metal)
    for (let i = 0; i < 3; i++) kit('coolant', i + 1, merge([at(new CapsuleGeometry(0.075, 0.3, 4, 12), [-0.98, 1.27, 0.02 + i * 0.2], [0.25, 0, 0.35])]), tealPlate)
    kit('suspension', 1, merge([-1, 1].flatMap((x) => [-0.75, 0.75].map((z) => at(new TorusGeometry(0.1, 0.022, 5, 14), [x * 0.72, 0.8, z], [Math.PI / 2, 0, 0])))), tealPlate)
    kit('suspension', 3, merge([-1, 1].flatMap((x) => [-0.75, 0.75].map((z) => at(new TorusGeometry(0.1, 0.022, 5, 14), [x * 0.72, 0.88, z], [Math.PI / 2, 0, 0])))), tealPlate)

    // Seal repair: a clamp ring that closes round the belt.
    const jaws = []
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + Math.PI; jaws.push(box(0.2, 0.24, 0.14, [Math.sin(a) * 0.98, 0, Math.cos(a) * 1.02], [0, a, 0]), at(new CylinderGeometry(0.045, 0.045, 0.24, 8), [Math.sin(a) * 1.08, 0, Math.cos(a) * 1.12], [Math.PI / 2, 0, -a])) }
    mesh(merge([at(new TorusGeometry(0.93, 0.045, 8, 48), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1.04, 1.6]), ...jaws]), metal, this.collar)
    this.collar.position.set(0, C + 0.17, 0)
    this.collar.visible = false
    this.body.add(this.collar)
    // Antenna repair: rings leaving the tip.
    const wave = new TorusGeometry(1, 0.03, 6, 40)
    for (let i = 0; i < 3; i++) { const o = new Mesh(wave, this.ringMat); o.visible = false; o.renderOrder = 6; this.whip.add(o); this.rings.push(o) }

    // Sample rack: sockets up to cargoMax, a coloured core per sample.
    const cellMat = std('#2a2d31', 0.6, 0.6)
    this.cells = new InstancedMesh(new CylinderGeometry(0.105, 0.105, 0.08, 14), cellMat, SLOTS)
    const cargoMat = std('#ffffff', 0.35, 0.05)
    cargoMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * .28;') }
    this.cargo = new InstancedMesh(new CapsuleGeometry(0.088, 0.2, 5, 14), cargoMat, SLOTS)
    for (let i = 0; i < SLOTS; i++) {
      this.slot(i)
      this.cells.setMatrixAt(i, m4.compose(v, q.setFromAxisAngle(v2.set(1, 0, 0), 0.5), one))
      this.cargo.setColorAt(i, CARGO.basalt)
    }
    this.cells.count = this.cargo.count = 0
    this.cells.frustumCulled = this.cargo.frustumCulled = false
    this.body.add(this.cells, this.cargo)

    // Drill arm: turret, two links, a driven bit.
    this.yaw.position.set(...ARM)
    mesh(merge([box(0.13, 0.13, L1, [0.03, 0, -L1 / 2]), at(new CylinderGeometry(0.1, 0.1, 0.26, 14), [0, 0, 0], [0, 0, Math.PI / 2])]), plate, this.upper)
    mesh(merge([box(0.1, 0.1, L2, [-0.03, 0, -L2 / 2]), at(new CylinderGeometry(0.085, 0.085, 0.24, 14), [0, 0, 0], [0, 0, Math.PI / 2])]), metal, this.fore)
    mesh(merge([at(new CylinderGeometry(0.13, 0.13, 0.36, 16), [0, 0.02, 0]), at(new CylinderGeometry(0.08, 0.1, 0.1, 12), [0, -0.2, 0])]), tealPlate, this.wrist)
    const flutes = [at(new CylinderGeometry(0.075, 0.012, 0.52, 10), [0, -0.27, 0])]
    for (let i = 0; i < 7; i++) flutes.push(at(new TorusGeometry(0.09 - i * 0.0095, 0.016, 5, 14, 5.2), [0, -0.05 - i * 0.068, 0], [Math.PI / 2 + 0.25, 0, i * 1.1]))
    mesh(merge(flutes), metal, this.bit)
    this.bit.position.y = -0.24
    this.tip.position.y = -0.52
    this.bit.add(this.tip)
    this.wrist.add(this.bit)
    this.fore.position.z = -L1
    this.wrist.position.z = -L2
    this.fore.add(this.wrist)
    this.upper.add(this.fore)
    this.yaw.add(this.upper)
    this.body.add(this.yaw)

    // Wheels: open-tread drums with raised cleats.
    const cleats = []
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; cleats.push(box(0.4, 0.05, 0.07, [0, Math.cos(a) * WR, Math.sin(a) * WR], [a, (i & 1 ? 1 : -1) * 0.22, 0])) }
    const tread = merge([
      at(new LatheGeometry([[0.2, -0.19], [0.36, -0.19], [0.4, -0.13], [0.41, 0], [0.4, 0.13], [0.36, 0.19], [0.2, 0.19]].map((p) => new Vector2(...(p as [number, number]))), 28), [0, 0, 0], [0, 0, Math.PI / 2]),
      ...cleats,
    ])
    const spokes = []
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; spokes.push(rod([0, 0, 0], [0, Math.cos(a) * 0.33, Math.sin(a) * 0.33], 0.045, 0.03, 6)) }
    const hub = merge([at(new CylinderGeometry(0.13, 0.13, 0.42, 16), [0, 0, 0], [0, 0, Math.PI / 2]), ...spokes])
    const link = merge([at(new CylinderGeometry(0.05, 0.05, 1, 8), [0, 0, 0.5], [Math.PI / 2, 0, 0]), at(new SphereGeometry(0.08, 10, 8), [0, 0, 0])])
    dark.side = DoubleSide
    for (let i = 0; i < 6; i++) {
      const w = new Group(), roll = new Group()
      mesh(tread, dark, roll)
      mesh(hub, plate, roll)
      w.add(roll)
      w.position.set(i % 2 ? WX : -WX, WR, WZ[i >> 1])
      this.wheels.push(w)
      this.links.push(mesh(link, metal, this.root))
      this.root.add(w)
    }

    // Headlights: one real light, two visible shafts of lit dust.
    this.spot.position.set(-0.2, 1.1, -1.2)
    this.spot.target.position.set(-0.1, -0.4, -12)
    this.body.add(this.spot, this.spot.target)
    this.cones = new ShaderMaterial({
      fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { ...fogUniforms(), uPower: { value: 0 } },
      vertexShader: `varying float vL; varying vec3 vNn;
        #include <fog_pars_vertex>
        void main(){ vL = -position.z / 9.; vNn = normalMatrix * normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uPower; varying float vL; varying vec3 vNn;
        #include <fog_pars_fragment>
        void main(){ float e = abs(dot(normalize(vNn), normalize(vFogView)));
          float a = pow(max(e, 0.), 2.2) * pow(max(1. - vL, 0.), 2.4) * .17;
          gl_FragColor = vec4(vec3(.85, .95, 1.) * a * uPower * (1. - fogAmount(1.)), 1.); }`,
    })
    for (const x of [-0.55, 0.12]) {
      const c = new Mesh(at(new ConeGeometry(1.7, 9, 28, 1, true), [0, 0, -4.5], [Math.PI / 2, 0, 0]), this.cones)
      c.position.set(x, 0.88, -1.12)
      c.rotation.x = -0.1
      c.renderOrder = 6
      this.body.add(c)
    }
    this.root.add(this.body)
  }

  private slot(i: number) { return v.set(-0.45 + (i % 4) * 0.3, 0.95 + Math.floor(i / 4) * 0.27, 1.22 + Math.floor(i / 4) * 0.13) }

  event(e: GameEvent, s: Stage) {
    const fx = s.fx
    if (e.type === 'partBroke') {
      this.socket(e.part, v)
      fx.burst(SPARK, 26, v.x, v.y, v.z, 7, 0.6, 0.02, 0.01, 4, 2, 0.6, 1, 9, 1)
      fx.burst(PUFF, 8, v.x, v.y, v.z, 2.4, 1.1, 0.15, 0.9, 0.12, 0.08, 0.06, 0.7, -0.4)
      s.shake(0.45)
    } else if (e.type === 'repaired') {
      this.socket(e.part, v)
      fx.burst(PUFF, 6, v.x, v.y, v.z, 1.5, 0.8, 0.12, 0.6, 0.8, 0.85, 0.85, 0.5)
    } else if (e.type === 'repairHit') {
      this.kick = 1
      v.set(0, 1.4, 0).applyMatrix4(this.body.matrixWorld)
      fx.burst(SPARK, 12, v.x, v.y + 0.7, v.z, 4, 0.4, 0.015, 0.01, 4, 3.2, 1.8, 1, 6, 1)
    } else if (e.type === 'repairMiss') { s.shake(0.3); this.vy -= 0.6 }
    else if (e.type === 'flush') {
      v.set(0, 1.9, 0.75).applyMatrix4(this.body.matrixWorld)
      fx.burst(PUFF, 34, v.x, v.y, v.z, 5.5, 1.7, 0.25, 1.9, 0.86, 0.93, 0.95, 0.75, -1.2, 2.4)
    } else if (e.type === 'dropped') {
      v.set(0, 1.1, 1.6).applyMatrix4(this.body.matrixWorld)
      const c = CARGO[e.kind]
      fx.burst(CHIP, 8, v.x, v.y, v.z, 2.5, 1.6, 0.09, 0.09, c.r * 0.5, c.g * 0.5, c.b * 0.5, 1, 7, 0.5)
    } else if (e.type === 'lost') {
      v.set(0, 1.3, 0).applyMatrix4(this.body.matrixWorld)
      fx.burst(PUFF, 26, v.x, v.y, v.z, 4, 2.2, 0.4, 2.2, 0.34, 0.2, 0.12, 0.6, -0.5)
      fx.burst(CHIP, 24, v.x, v.y, v.z, 6, 2, 0.09, 0.09, 0.5, 0.52, 0.52, 1, 8, 0.6)
      fx.burst(SPARK, 40, v.x, v.y, v.z, 8, 0.9, 0.025, 0.01, 5, 2, 0.5, 1, 8, 1)
      s.shake(0.8)
    }
  }

  /** World position a broken part vents from. */
  private socket(p: PartId, out: Vector3) {
    if (p === 'seal') out.set(0.55, 1.95, -0.3)
    else if (p === 'cooler') out.set(-0.3, 1.9, 0.85)
    else if (p === 'motor') out.set(1.0, 0.75, 0.05)
    else if (p === 'antenna') return this.whip.getWorldPosition(out)
    else return this.tip.getWorldPosition(out)
    return out.applyMatrix4(this.body.matrixWorld)
  }

  update(s: Stage) {
    const { run, dt } = s, r = run.rover
    const show = s.mode === 'show'
    let x = r.x, z = r.z, h = r.heading, speed = r.speed
    if (show) { x = s.rampX * 6.2 - s.rampZ * 1.2; z = s.rampZ * 6.2 + s.rampX * 1.2; h = Math.atan2(s.rampX, -s.rampZ) + 0.55; speed = 0 }
    if (!show) {
      const out = Math.hypot(x, z)
      if (out < 6.6 && out > 0.01) {
        const ramp = smooth(0.86, 0.97, (x * s.rampX + z * s.rampZ) / out), least = 4 - ramp * 0.9
        const k = (least + (out / 6.6) ** 2 * (6.6 - least)) / out
        x *= k; z *= k
      }
      const hrt = s.heart && run.heart
      if (hrt) {
        const dx = x - hrt.x, dz = z - hrt.z, d = Math.hypot(dx, dz)
        if (d < 6.5 && d > 0.01) { const k = (HEART_CLEAR + (d / 6.5) ** 2 * (6.5 - HEART_CLEAR)) / d; x = hrt.x + dx * k; z = hrt.z + dz * k }
      }
    }
    this.x = x; this.z = z
    // Rolls out of (or into) the lander in half a second while the sim is already live.
    const want = s.mode === 'descent' ? 1 : s.mode === 'ascent' ? 1 : 0
    this.boarded = show ? 0 : want ? (s.mode === 'descent' ? 1 : Math.min(1, this.boarded + dt / 0.7)) : Math.max(0, this.boarded - dt / 0.45)
    this.root.visible = this.boarded < 1
    const b = this.boarded * this.boarded
    x *= 1 - b; z *= 1 - b

    if (this.first) { this.lastHeading = h; this.first = false; this.y = groundHeight(x, z, s.seed) }
    const dh = wrapAngle(h - this.lastHeading)
    this.lastHeading = h
    this.turn += ((dt > 0 ? clamp(dh / dt, -3, 3) : 0) - this.turn) * ease(10, dt)
    this.accel += ((dt > 0 ? clamp((speed - this.lastSpeed) / dt, -12, 12) : 0) - this.accel) * ease(6, dt)
    this.lastSpeed = speed

    this.root.position.set(x, 0, z)
    this.root.rotation.y = -h
    this.root.scale.setScalar(1 - 0.35 * b)

    // Wheels sit on the real ground; the body rides the plane through them on a soft spring.
    const sin = Math.sin(h), cos = Math.cos(h)
    let sum = 0, fr = 0, side = 0
    for (let i = 0; i < 6; i++) {
      const lx = i % 2 ? WX : -WX, lz = WZ[i >> 1]
      const wx = x + lx * cos - lz * sin, wz = z + lx * sin + lz * cos
      // it can climb the ramp instead of sinking into it
      const gy = groundHeight(wx, wz, s.seed) + (show ? 0 : rampDeck(wx * s.rampZ - wz * s.rampX, wx * s.rampX + wz * s.rampZ))
      this.hubY[i] = gy
      sum += gy / 6
      fr -= (gy * Math.sign(lz) * (i >> 1 === 1 ? 0 : 1)) / 4
      side += (gy * Math.sign(lx)) / 6
    }
    const lift = b * 0.9
    const ty = sum + lift
    if (Math.abs(this.y - ty) > 1.5) { this.y = ty; this.vy = 0 }
    this.vy += ((ty - this.y) * 190 - this.vy * 17) * dt
    this.y += this.vy * dt
    this.pitch += (Math.atan2(fr * 2, 2.26) + this.accel * 0.008 - this.pitch) * ease(12, dt)
    const push = s.gust * Math.sin(run.gust.angle - h) * 0.09
    this.roll += (Math.atan2(side * 2, WX * 2) - this.turn * speed * 0.006 - push - this.roll) * ease(11, dt)

    this.dead = run.phase === 'lost' && !show ? Math.min(1, this.dead + dt * 1.4) : 0
    const buzz = r.drilling && !show && !s.reduced ? Math.sin(s.time * 71) * 0.008 : 0
    this.gestures(s, show)
    this.body.position.set(0, this.y - this.dead * 0.26 + buzz - this.squeeze * 0.05, 0)
    this.body.rotation.set(this.pitch + this.dead * 0.07 - this.kick * this.g.timing * 0.06, 0, this.roll + this.dead * 0.13 + this.lean * 0.16)
    if (run.lossCause === 'crushed') this.body.scale.set(1 + this.dead * 0.04, 1 - this.dead * 0.2, 1)
    else this.body.scale.set(1, 1, 1)

    const motor = run.parts.motor.broken && !show
    for (let i = 0; i < 6; i++) {
      const w = this.wheels[i], right = i % 2 === 1, lx = right ? WX : -WX, row = i >> 1
      w.position.y = this.hubY[i] + WR + lift
      w.rotation.y = -this.turn * 0.22 * (row === 0 ? 1 : row === 2 ? -1 : 0)
      const jam = motor && i === 3 ? 0.08 : 1
      if (i === 3) this.spin[i] -= this.kick * this.g.timing * dt * 14
      this.spin[i] -= ((speed - this.turn * lx * 0.8) / WR) * dt * jam
      w.children[0].rotation.x = this.spin[i]
      w.rotation.z = this.dead * (right ? -0.22 : 0.18)
      const l = this.links[i]
      v.set(lx * 0.62, HUB_Y - 0.1, WZ[row] * 0.55).applyEuler(this.body.rotation).add(this.body.position)
      l.position.copy(v)
      v2.set(lx * 0.86, w.position.y, WZ[row])
      v3.copy(v2).sub(v)
      const len = v3.length()
      l.quaternion.setFromUnitVectors(v.set(0, 0, 1), v3.divideScalar(len))
      l.scale.set(1, 1, len)
    }

    // Condition. In the menus the rover is shown clean.
    const hull = show ? 1 : clamp(run.hull / run.maxHull)
    this.wear.uDamage.value += ((1 - hull) * 0.95 - this.wear.uDamage.value) * ease(5, dt)
    this.wear.uHeat.value += ((show ? 0 : smooth(72, 100, run.heat)) - this.wear.uHeat.value) * ease(4, dt)
    const flick = hull < 0.3 && Math.sin(s.time * 31) + Math.sin(s.time * 13.7) > 1.1 ? 0.25 : 1
    const power = (1 - this.dead) * flick
    this.lamps.emissiveIntensity = 0.1 + 5 * power
    this.eye.emissiveIntensity = 0.55 * power
    this.spot.intensity = show ? 40 : 75 * power * (1 - b)
    this.cones.uniforms.uPower.value = power
    const sway = Math.sin(s.time * 3) * 0.03
    // A dead antenna hangs off its foot and swings; a good one whips.
    const down = run.parts.antenna.broken && !show ? 1 - this.g.tune * 0.85 : 0
    this.droopV += ((down - this.droop) * 60 - this.droopV * 5 - this.accel * down * 0.6) * dt
    this.droop += this.droopV * dt
    const twitch = down > 0.5 && !s.reduced && Math.sin(s.time * 9) + Math.sin(s.time * 23.7) > 1.6 ? 0.12 : 0
    this.mast.rotation.set(clamp(this.accel * 0.03 + s.gust * 0.6 * Math.cos(run.gust.angle - h), -0.9, 0.9) * -1 + this.droop * 0.75, 0, -s.gust * 0.6 * Math.sin(run.gust.angle - h) + this.turn * 0.08 + sway + this.droop * 1.75 + twitch + this.g.tune * this.dial * 0.45)
    const { upgrades } = useApp.getState().meta
    for (const [id, level, o] of this.kits) o.visible = (upgrades[id] ?? 0) >= level

    this.arm(s, show)
    this.rack(s, show)
    this.root.updateMatrixWorld(true)
    if (!show && this.boarded === 0) this.emit(s)
  }

  /** One small thing the rover does with itself for each repair. */
  private gestures(s: Stage, show: boolean) {
    const { dt } = s, rep = show || s.run.phase !== 'surface' ? null : s.run.repair, g = this.g, k = ease(8, dt)
    g.clamp += ((rep?.kind === 'clamp' ? 1 : 0) - g.clamp) * k
    g.bleed += ((rep?.kind === 'bleed' ? 1 : 0) - g.bleed) * k
    g.teeth += ((rep?.kind === 'teeth' ? 1 : 0) - g.teeth) * k
    g.tune += ((rep?.kind === 'tune' ? 1 : 0) - g.tune) * k
    g.timing += ((rep?.kind === 'timing' ? 1 : 0) - g.timing) * k
    this.kick *= 1 - ease(4, dt)
    // seal: the ring closes as pressure builds, and the whole sphere is squeezed with it
    this.squeeze += ((rep?.kind === 'clamp' ? rep.pressure : 0) - this.squeeze) * ease(18, dt)
    this.collar.visible = g.clamp > 0.03
    if (this.collar.visible) {
      this.collar.scale.setScalar(1 + (1 - g.clamp) * 0.5 + 0.17 * (1 - this.squeeze))
      this.collar.rotation.y += (((rep?.kind === 'clamp' ? rep.hits : 0) * 0.7) - this.collar.rotation.y) * k
    }
    // cooler: it rocks from side to side to walk the bubble out
    this.lean += ((rep?.kind === 'bleed' ? clamp(rep.bubble, -1, 1) * -1 : 0) - this.lean) * ease(7, dt)
    // drill: one jerk of the bit per tooth
    if (rep?.kind === 'teeth') { if (rep.at !== this.lastAt) { this.notch += 1.26; this.lastAt = rep.at } } else this.lastAt = 0
    // antenna: the mast stands up and searches, sending rings that sharpen as the wave is found
    if (rep?.kind === 'tune') this.dial += (clamp(rep.dial, -1, 1) - this.dial) * ease(8, dt)
    this.ringMat.opacity = g.tune
    this.ringMat.emissiveIntensity = 0.7 + (rep?.kind === 'tune' ? rep.match : 0) * 4.5
    for (let i = 0; i < this.rings.length; i++) {
      const o = this.rings[i], t = (s.time * 0.8 + i / 3) % 1
      o.visible = g.tune > 0.04
      if (!o.visible) continue
      o.scale.setScalar(0.08 + t * 0.85)
      o.scale.z = 0.08 + (1 - t) * 0.9
      o.rotation.set(0, 0, 0)
      o.position.y = t * 0.5
      o.rotation.x = Math.PI / 2
    }
    // motor: a push on the jammed wheel at each strike
    const hits = rep && 'hits' in rep ? rep.hits : 0
    if (hits > this.lastHits) this.kick = 1
    this.lastHits = hits
  }

  private arm(s: Stage, show: boolean) {
    const { run, dt } = s
    const on = run.rover.drilling && !show
    this.deploy += ((on ? 1 : 0) - this.deploy) * ease(on ? 7 : 4, dt)
    let ty = 0, tp = 0.15, tl = 1.1
    const d = run.nearDeposit === null ? undefined : run.deposits.find((o) => o.id === run.nearDeposit)
    if (d) {
      v.set(d.x, groundHeight(d.x, d.z, s.seed) + 0.75, d.z)
      this.body.updateWorldMatrix(true, false)
      v.applyMatrix4(m4.copy(this.body.matrixWorld).invert()).sub(this.yaw.position)
      v.y += 0.35 - run.deposits[run.deposits.indexOf(d)].progress * 0.35
      ty = clamp(Math.atan2(-v.x, -v.z), -1.9, 1.9)
      const flat = Math.max(0.5, Math.hypot(v.x, v.z) - 0.25)
      tl = clamp(Math.hypot(flat, v.y), 0.5, L1 + L2 - 0.02)
      tp = Math.atan2(clamp(v.y, -0.7, 0.8), flat)
    }
    // Setting the teeth: hold the bit up in front of the eye.
    const teeth = this.g.teeth
    if (teeth > 0.01) { ty = -0.35; tp = 0.42; tl = 1.05 }
    const a = Math.acos(clamp((L1 * L1 + tl * tl - L2 * L2) / (2 * L1 * tl), -1, 1))
    const c = Math.acos(clamp((L1 * L1 + L2 * L2 - tl * tl) / (2 * L1 * L2), -1, 1))
    const k = Math.max(this.deploy, teeth), broken = run.parts.drill.broken && !show
    // Stowed: folded back along the right-hand side.
    this.yaw.rotation.y = -2.75 * (1 - k) + ty * k
    const up = 0.38 * (1 - k) + (tp + a) * k - (broken ? 0.18 : 0)
    const el = -2.75 * (1 - k) + (c - Math.PI) * k
    this.upper.rotation.x = up
    this.fore.rotation.x = el
    this.wrist.rotation.x = (1.2 * (1 - k)) + (-(up + el) + 0.25 + teeth * 1.25) * k
    this.bit.rotation.z = broken ? 0.75 * (1 - teeth) : 0
    if (teeth > 0.01) this.bit.rotation.y += (this.notch - this.bit.rotation.y) * ease(16, dt)
    if (on && !broken) this.bit.rotation.y -= dt * 26
  }

  private rack(s: Stage, show: boolean) {
    const n = show ? 0 : Math.min(SLOTS, s.run.cargo.length)
    this.cells.count = Math.min(SLOTS, s.run.cargoMax)
    let key = n
    for (let i = 0; i < n; i++) key = (key * 31 + KINDS.indexOf(s.run.cargo[i]) + 1) % 1e12
    if (key === this.shownCargo) return
    this.shownCargo = key
    this.cargo.count = n
    q.setFromAxisAngle(v2.set(1, 0, 0), 0.5)
    for (let i = 0; i < n; i++) {
      this.slot(i).add(v3.set(0, 0.13, 0.05))
      this.cargo.setMatrixAt(i, m4.compose(v, q, one))
      this.cargo.setColorAt(i, CARGO[s.run.cargo[i]])
    }
    this.cargo.instanceMatrix.needsUpdate = true
    if (this.cargo.instanceColor) this.cargo.instanceColor.needsUpdate = true
  }

  private emit(s: Stage) {
    const { run, dt, fx } = s, p = run.parts, t = this.timers, r = run.rover
    if (run.phase !== 'surface' && run.phase !== 'lost') return
    const ex = v3.setFromMatrixColumn(this.body.matrixWorld, 0) // rover's right
    const rx = ex.x, rz = ex.z
    if (p.seal.broken) for (t.steam += dt * 60; t.steam > 1; t.steam--) {
      this.socket('seal', v)
      const j = 7 + Math.random() * 3
      fx.spawn(PUFF, v.x, v.y, v.z, rx * j * 0.8 + (Math.random() - 0.5) * 1.4, j * 0.62, rz * j * 0.8 + (Math.random() - 0.5) * 1.4, 0.75, 0.06, 0.85, 1.05, 1.02, 0.96, 0.75, 0, 2.6)
    }
    if (p.cooler.broken) for (t.drip += dt * 26; t.drip > 1; t.drip--) {
      v.set((Math.random() - 0.5) * 0.9, 1.75, 0.95).applyMatrix4(this.body.matrixWorld)
      fx.spawn(CHIP, v.x, v.y, v.z, (Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8, 1.1, 0.045, 0.03, 0.08, 0.85, 0.6, 1, 7, 0.4)
      if (Math.random() < 0.3) fx.spawn(PUFF, v.x, v.y - 0.9, v.z, 0, 0.7, 0, 1.2, 0.15, 0.7, 0.3, 0.75, 0.6, 0.35)
    }
    if (p.motor.broken) for (t.spark += dt * (Math.abs(r.speed) > 0.3 ? 34 : 9); t.spark > 1; t.spark--) {
      this.socket('motor', v)
      fx.spawn(SPARK, v.x, v.y, v.z, rx * 3 + (Math.random() - 0.5) * 4, 1 + Math.random() * 3.5, rz * 3 + (Math.random() - 0.5) * 4, 0.45, 0.022, 0.01, 6, 2.6, 0.6, 1, 10, 0.8)
      if (Math.random() < 0.35) fx.spawn(PUFF, v.x, v.y, v.z, rx * 0.4, 1.3, rz * 0.4, 1.6, 0.15, 0.9, 0.05, 0.035, 0.03, 0.7, 0, 0.8)
    }
    if (p.antenna.broken) for (t.static += dt * 13; t.static > 1; t.static--) {
      if (Math.sin(s.time * 9) + Math.sin(s.time * 23.7) < 0.2) continue // comes in crackles
      this.whip.getWorldPosition(v)
      fx.burst(SPARK, 3, v.x, v.y, v.z, 3, 0.28, 0.02, 0.008, 2.4, 4.6, 7, 1, 2, 1.5)
      this.mast.getWorldPosition(v)
      fx.spawn(SPARK, v.x, v.y, v.z, (Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.3, 0.018, 0.008, 2.4, 4.6, 7, 1, 8, 1)
    }
    if (p.drill.broken) for (t.drill += dt * 5; t.drill > 1; t.drill--) {
      this.socket('drill', v)
      if (Math.random() < 0.5) fx.burst(SPARK, 4, v.x, v.y, v.z, 2.5, 0.35, 0.016, 0.01, 5, 2.6, 0.8, 1, 9, 1)
    }
    else if (r.drilling) {
      this.tip.getWorldPosition(v)
      for (t.drill += dt * 46; t.drill > 1; t.drill--) {
        if (Math.random() < 0.45) fx.spawn(SPARK, v.x, v.y, v.z, (Math.random() - 0.5) * 7, 1 + Math.random() * 4, (Math.random() - 0.5) * 7, 0.4, 0.016, 0.008, 5, 2.4, 0.6, 1, 10, 1)
        else if (Math.random() < 0.5) fx.spawn(CHIP, v.x, v.y, v.z, (Math.random() - 0.5) * 5, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 5, 0.9, 0.04, 0.04, 0.09, 0.055, 0.035, 1, 9, 0.5)
        else fx.spawn(PUFF, v.x, v.y, v.z, (Math.random() - 0.5) * 1.6, 0.6, (Math.random() - 0.5) * 1.6, 1.3, 0.12, 0.9, 0.42, 0.24, 0.11, 0.55)
      }
      s.shake(dt * 1.1)
    }
    // Wheels raise slow dust; the fluid air holds it.
    if (Math.abs(r.speed) > 1) for (t.dust += dt * Math.abs(r.speed) * 2.6; t.dust > 1; t.dust--) {
      const i = (Math.random() * 2) | 0, d = s.look.dust
      this.wheels[4 + i].getWorldPosition(v)
      fx.spawn(PUFF, v.x, v.y - 0.25, v.z, (Math.random() - 0.5) * 0.8, 0.35, (Math.random() - 0.5) * 0.8, 2, 0.25, 1.15, d[0] * 0.85, d[1] * 0.92, d[2], 0.42, 0, 1)
    }
    const hot = this.wear.uHeat.value + this.dead
    if (hot > 0.25) for (t.smoke += dt * hot * 16; t.smoke > 1; t.smoke--) {
      v.set((Math.random() - 0.5) * 0.9, 2.0, (Math.random() - 0.3) * 0.9).applyMatrix4(this.body.matrixWorld)
      fx.spawn(PUFF, v.x, v.y, v.z, 0, 1.4, 0, 1.8, 0.12, 0.9, 0.07, 0.045, 0.035, 0.5, 0, 0.4)
    }
  }
}

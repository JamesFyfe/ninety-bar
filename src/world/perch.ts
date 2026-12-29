// Perch: the station in the kind air, 54 km up. Everything the surface is not: pale, wide, slow and cool.
// Stands to the right of the picture so the left two thirds stay quiet for the screens laid over it.
import {
  BackSide, BufferGeometry, CapsuleGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget,
} from 'three'
import { at, disposeTree, merge, rod, rng } from './geo'
import { NOISE } from './glsl'
import { bakeEnv } from './haze'
import type { Kit } from './kit'

const SUN = new Vector3(-0.62, 0.52, 0.3).normalize()
const PUFFS = 14
const v = new Vector3(), q = new Quaternion(), sc = new Vector3(), m = new Matrix4()

export class Perch {
  group = new Group()
  private target: WebGLRenderTarget
  private time = 40
  private u = { uTime: { value: 0 }, uSun: { value: SUN } }
  private station = new Group()
  private roost = new Group()
  private vanes: Group[] = []
  private lamp: MeshStandardMaterial
  private puffs: InstancedMesh
  private lookAt = new Vector3()

  constructor(gl: WebGLRenderer) {
    this.target = bakeEnv(gl, { side: [0.6, 0.46, 0.29], top: [0.42, 0.54, 0.62], low: [0.5, 0.36, 0.2], key: [0.5, 0.42, 0.3] })
    const std = (color: string, roughness: number, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness, fog: false })
    const cream = std('#efe3c9', 0.6), white = std('#e9ecea', 0.45), teal = std('#0a8a82', 0.5), metal = std('#8b8a84', 0.4, 0.7), dark = std('#33383a', 0.6, 0.3), rust = std('#b0522a', 0.6)
    const glass = std('#1b2a2e', 0.1, 0.3)
    glass.emissive.set('#ffb45c')
    glass.emissiveIntensity = 0.75
    this.lamp = std('#ffffff', 0.4)
    this.lamp.emissive.set('#ff9a3c')
    const put = (g: BufferGeometry | BufferGeometry[], mat: MeshStandardMaterial, parent: Group = this.station) => { const o = new Mesh(Array.isArray(g) ? merge(g) : g, mat); o.castShadow = o.receiveShadow = true; parent.add(o); return o }

    // --- the balloon: a wide, soft-shouldered lantern of twenty-four gores, gathered at a waist, with a smaller one riding on top
    const bag = new LatheGeometry(Array.from({ length: 49 }, (_, i) => {
      const t = i / 48, a = t * Math.PI
      const r = 8.6 * Math.pow(Math.sin(a), 0.72) * (0.78 + 0.22 * Math.sin(a * 0.9)) * (t < 0.4 ? 0.74 + 0.26 * Math.sin((t / 0.4) * 1.5708) : 1)
      return new Vector2(Math.max(0.02, r), 4.4 + (1 - Math.cos(a)) * 5.3)
    }), 192), bp = bag.attributes.position
    for (let i = 0; i < bp.count; i++) {
      const a = Math.atan2(bp.getZ(i), bp.getX(i)), k = 1 - 0.055 * Math.pow(Math.abs(Math.cos(a * 12)), 7)
      bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k)
    }
    bag.computeVertexNormals()
    const cloth = std('#ffffff', 0.72)
    cloth.side = DoubleSide
    cloth.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB;\n${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float g = atan(vB.z, vB.x) / 6.28318 * 24., id = floor(g);
          vec3 c = vec3(.78, .66, .46);
          c = mix(c, vec3(.72, .40, .11), step(5.5, mod(id, 6.)));
          float hem = smoothstep(.2, .15, abs(vB.y - 5.95)) + smoothstep(.13, .08, abs(vB.y - 12.3));
          c = mix(c, vec3(.03, .36, .34), hem);
          c *= .9 + .16 * fbm2(vec2(g * 2., vB.y * .7));
          c *= .72 + .28 * smoothstep(0., .07, abs(fract(g) - .0)) * smoothstep(0., .07, abs(1. - fract(g)));
          diffuseColor.rgb = c;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.26, .17, .07) * smoothstep(15., 5., vB.y);') // light through the cloth
    }
    put(bag, cloth)
    put([at(new SphereGeometry(1.5, 32, 20), [0, 15.9, 0], [0, 0, 0], [1, 0.8, 1])], cream)
    put([at(new CylinderGeometry(0.9, 1.4, 0.5, 24), [0, 14.95, 0]), at(new TorusGeometry(1.52, 0.07, 8, 40), [0, 15.9, 0], [Math.PI / 2, 0, 0])], teal)
    put([rod([0, 17, 0], [0, 19.4, 0], 0.05, 0.02), rod([-0.5, 18.2, 0], [0.5, 18.2, 0], 0.025), rod([-0.32, 18.7, 0], [0.32, 18.7, 0], 0.02)], metal)

    // --- load lines from the balloon's hem down to the ring deck
    const lines: BufferGeometry[] = []
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, c = Math.cos(a), s = Math.sin(a), b = a + 0.26; lines.push(rod([c * 5.9, 5.5, s * 5.9], [c * 4.6, 0.35, s * 4.6], 0.035, 0.035, 5), rod([Math.cos(b) * 5.9, 5.5, Math.sin(b) * 5.9], [c * 4.6, 0.35, s * 4.6], 0.02, 0.02, 4)) }
    put(lines, metal)

    // --- ring deck: a walkway of lived-in rooms round an open middle
    put(at(new TorusGeometry(4.6, 0.72, 20, 96), [0, -0.2, 0], [Math.PI / 2, 0, 0], [1, 1, 0.95]), white)
    put([at(new TorusGeometry(5.32, 0.07, 8, 96), [0, -0.52, 0], [Math.PI / 2, 0, 0]), at(new TorusGeometry(4.6, 0.09, 8, 96), [0, 0.5, 0], [Math.PI / 2, 0, 0])], teal)
    const windows: BufferGeometry[] = [], rails: BufferGeometry[] = []
    for (let i = 0; i < 40; i++) {
      if (i % 10 === 9) continue
      const a = (i / 40) * 6.283
      windows.push(at(new CapsuleGeometry(0.15, 0.2, 4, 12), [Math.cos(a) * 5.27, -0.08, Math.sin(a) * 5.27], [0, 0, 0], 1))
    }
    for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283; rails.push(rod([Math.cos(a) * 5.25, 0.12, Math.sin(a) * 5.25], [Math.cos(a) * 5.4, 0.75, Math.sin(a) * 5.4], 0.018, 0.018, 4)) }
    rails.push(at(new TorusGeometry(5.4, 0.025, 5, 96), [0, 0.75, 0], [Math.PI / 2, 0, 0]))
    put(windows, glass)
    put(rails, metal)

    // --- spine: three stacked rooms, unequal, hung through the middle of the ring
    const spokes: BufferGeometry[] = []
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3; spokes.push(at(new CylinderGeometry(0.26, 0.26, 3.2, 12), [Math.cos(a) * 2.6, -0.25, Math.sin(a) * 2.6], [0, -a, Math.PI / 2])) }
    put([...spokes, at(new CylinderGeometry(1.25, 1.45, 2.4, 28), [0, 0.1, 0]), at(new SphereGeometry(1.75, 36, 24), [0.0, -2.5, 0], [0, 0, 0], [1, 0.86, 1]), at(new CylinderGeometry(0.7, 1.0, 1.3, 24), [0, -4.4, 0])], white)
    put([at(new TorusGeometry(1.76, 0.1, 8, 48), [0, -2.5, 0], [Math.PI / 2, 0, 0]), at(new CylinderGeometry(1.28, 1.28, 0.16, 28), [0, 1.35, 0]), at(new CylinderGeometry(1.02, 0.8, 0.2, 24), [0, -5.1, 0])], teal)
    put([...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 6.283; return at(new SphereGeometry(0.2, 12, 8), [Math.cos(a) * 1.56, -2.05, Math.sin(a) * 1.56]) }), at(new SphereGeometry(0.62, 24, 14), [0, -5.25, 0], [0, 0, 0], [1, 0.6, 1])], glass)

    // --- three long vanes that trim it to the wind, each a ribbed sail on a boom
    for (let i = 0; i < 3; i++) {
      const g = new Group(), a = [0.55, 2.7, 4.75][i], L = [5.4, 4.6, 5.0][i], ribs: BufferGeometry[] = [rod([5.2, -0.6, 0], [5.2 + L, 0.5, 0], 0.09, 0.05)]
      for (let k = 0; k < 6; k++) ribs.push(rod([6.3 + (k / 5) * (L - 1.3), -0.1 + k * 0.1, 0], [6.7 + (k / 5) * (L - 0.9), 2.4 - Math.abs(k - 3) * 0.32, 0], 0.03, 0.02, 5))
      put(ribs, metal, g)
      const sail = new PlaneGeometry(1, 1, 14, 6), p = sail.attributes.position
      for (let j = 0; j < p.count; j++) { const x = p.getX(j) + 0.5, y = p.getY(j) + 0.5, top = 2.4 - Math.abs(x * 5 - 3) * 0.32; p.setXYZ(j, 6.3 + x * (L - 1.3) + y * 0.4, -0.1 + x * 0.5 + (top - (-0.1 + x * 0.5)) * y, Math.sin(x * 15.7) * 0.05 + Math.sin(y * 3.1) * 0.12) }
      sail.computeVertexNormals()
      const o = put(sail, i === 1 ? rust : cream, g)
      ;(o.material as MeshStandardMaterial).side = DoubleSide
      g.rotation.y = a
      this.vanes.push(g)
      this.station.add(g)
    }

    // --- the roost: a hanging frame where the lander is kept, with its own beacon
    this.roost.position.set(0, -5.4, 0)
    put([rod([-0.7, 0, 0], [-1.5, -3.2, 0], 0.03, 0.03, 4), rod([0.7, 0, 0], [1.5, -3.2, 0], 0.03, 0.03, 4), rod([0, 0, 0.7], [0, -3.2, 1.5], 0.03, 0.03, 4), rod([0, 0, -0.7], [0, -3.2, -1.5], 0.03, 0.03, 4), at(new TorusGeometry(1.5, 0.08, 8, 36), [0, -3.2, 0], [Math.PI / 2, 0, 0])], dark, this.roost)
    const prof: [number, number][] = [[0.01, 0], [0.66, 0], [0.96, 0.14], [1.0, 0.34], [0.84, 0.58], [0.62, 0.7], [0.01, 0.72]]
    const lander: BufferGeometry[] = [at(new LatheGeometry(prof.map((p) => new Vector2(...p)), 10), [0, -4.1, 0])], legs: BufferGeometry[] = [], tanks: BufferGeometry[] = []
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, c = Math.cos(a), s = Math.sin(a); legs.push(rod([c * 0.85, -3.72, s * 0.85], [c * 1.4, -4.5, s * 1.4], 0.05, 0.035), at(new CylinderGeometry(0.14, 0.23, 0.07, 14), [c * 1.4, -4.53, s * 1.4])); const b = a + 0.63; tanks.push(at(new SphereGeometry(0.25, 16, 12), [Math.cos(b) * 0.97, -3.88, Math.sin(b) * 0.97])) }
    put(lander, std('#b0957a', 0.55, 0.3), this.roost)
    put(legs, std('#7a4a26', 0.45, 0.7), this.roost)
    put([...tanks, at(new SphereGeometry(0.55, 20, 10, 0, 6.283, 0, 1.57), [0, -3.4, 0], [0, 0, 0], [1, 0.6, 1])], cream, this.roost)
    put([at(new SphereGeometry(0.13, 12, 8), [0, -0.05, 0.9]), at(new SphereGeometry(0.13, 12, 8), [0, -0.05, -0.9])], this.lamp, this.roost)
    // the weather line, let down into the cloud
    put([rod([1.5, -3.2, 0], [2.6, -60, 0.4], 0.022, 0.022, 4), ...[9, 14, 20, 27].map((d) => at(new SphereGeometry(0.16, 10, 8), [1.5 + d * 0.019, -3.2 - d, d * 0.007]))], dark, this.roost)
    this.station.add(this.roost)
    this.group.add(this.station)

    // --- sky and cloud sea
    const dome = new Mesh(new IcosahedronGeometry(380, 4), new ShaderMaterial({
      side: BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec3 vD;
        ${NOISE}
        float billow(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * (1. - abs(n2(p) * 2. - 1.)); p = p * 2.07 + 3.1; a *= .5; } return s / .94; }
        vec3 sky(vec3 d){
          vec3 c = mix(vec3(.86, .60, .30), vec3(.58, .55, .43), smoothstep(-.02, .24, d.y));
          c = mix(c, vec3(.20, .33, .40), smoothstep(.12, .7, d.y));
          float s = max(dot(d, uSun), 0.);
          return c + vec3(.42, .27, .10) * pow(s, 5.) + vec3(.6, .45, .22) * pow(s, 50.);
        }
        float tops(vec2 p){ return n2(p * .2) * .8 + billow(p * .62) * .55 + billow(p * 2.1 + 4.) * .16 - .62; }
        void main(){
          vec2 drift = vec2(uTime * .05, uTime * .018);
          vec3 d = normalize(vD), c = sky(d), hazy = vec3(.86, .61, .32);
          float az = atan(d.x, -d.z);
          // thin high cloud, combed by the wind
          if (d.y > .03) { vec2 p = d.xz / (d.y + .16); float f = fbm2(vec2(p.x * .55 + uTime * .006, p.y * 1.9) + fbm2(p * .8) * .9); c = mix(c, vec3(.92, .80, .58), smoothstep(.42, .75, f) * .5 * smoothstep(.03, .3, d.y)); }
          // far towers, three deep
          for (int i = 0; i < 3; i++) {
            float k = float(i), f = 3.4 + k * 1.6; vec2 q = vec2(az * f + k * 7. + uTime * (.0016 + .0012 * k), d.y * f * 1.25);
            float top = .115 - k * .052 + .16 * (1. - k * .22) * (n2(vec2(q.x * .8, k * 5.)) - .4) + .055 * (billow(q * 1.7) - .5);
            float body = smoothstep(top + .008, top - .008, d.y);
            float relief = billow(q * 2.1) - billow(q * 2.1 + vec2(.16, -.2));
            vec3 lit = mix(vec3(.48, .33, .20), vec3(1.0, .84, .56), clamp(.45 + relief * 2.4 + (d.y - top) * 2.2, 0., 1.));
            c = mix(c, mix(lit, hazy, .5 - k * .2), body);
          }
          // the sea itself: sheets of cloud tops one under another, each hiding more of the next
          if (d.y < .015) {
            // one unit is about twenty metres; the eye floats a little over the tops
            float t = .9, a = 0.; vec3 acc = vec3(0.);
            float jig = h12(gl_FragCoord.xy) * .18 + .4;
            for (int i = 0; i < 32 && a < .97; i++) {
              float st = t * .092 + .02; t += st;
              vec3 p = d * (t + st * (jig - .5)); float y = p.y + 1.25;
              if (y > .75) continue;
              vec2 q = p.xz + drift; float top = tops(q);
              float den = smoothstep(.0, .07 + t * .012, top - y) * min(1., .35 + st * 3.);
              if (den > .01) {
                float lee = top - tops(q + vec2(-.3, .16)); // a step toward the sun
                float lift = clamp(.36 + lee * 2.6 + (y - .1) * .95, 0., 1.);
                vec3 lit = mix(vec3(.34, .23, .15), vec3(1.0, .83, .56), lift * lift * (3. - 2. * lift));
                lit = mix(lit, hazy, 1. - exp(-t * .045));
                acc += lit * den * (1. - a); a += den * (1. - a);
              }
            }
            vec3 sea = acc + mix(vec3(.5, .34, .19), hazy, 1. - exp(-t * .05)) * (1. - a);
            c = mix(c, sea, smoothstep(.015, -.02, d.y));
          }
          gl_FragColor = vec4(c * .93, 1.);
        }`,
    }))
    dome.frustumCulled = false
    dome.renderOrder = -10
    this.group.add(dome)

    // --- soft scraps of cloud drifting past, some in front of the station
    const r = rng(12)
    this.puffs = new InstancedMesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec2 vUv; varying float vS; void main(){ vUv = position.xy; vS = instanceMatrix[3].y; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vS;
        ${NOISE}
        void main(){ float d = length(vUv * vec2(1., 1.2)), n = fbm2(vUv * 1.6 + vS * 9. + uTime * .01); float a = smoothstep(.95, .1, d + (n - .5) * .9) * .5;
          if (a < .004) discard;
          gl_FragColor = vec4(mix(vec3(.62, .45, .27), vec3(.98, .83, .57), smoothstep(-.7, .5, vUv.y + n - .5)), a); }`,
    }), PUFFS)
    this.puffs.frustumCulled = false
    this.puffs.renderOrder = 4
    for (let i = 0; i < PUFFS; i++) this.home.push([r(), r(), r(), r()])
    this.group.add(this.puffs)

    const sun = new DirectionalLight(0xffe6bd, 2.3)
    sun.position.copy(SUN).multiplyScalar(60).add(this.station.position)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const cam = sun.shadow.camera
    cam.left = cam.bottom = -19; cam.right = cam.top = 19; cam.near = 5; cam.far = 130
    sun.shadow.bias = -0.0008
    sun.shadow.normalBias = 0.06
    sun.shadow.radius = 4
    sun.shadow.intensity = 0.75
    this.group.add(sun, sun.target)
  }
  private home: [number, number, number, number][] = []

  get env() { return this.target.texture }

  warm(kit: Kit) {
    const scene = new Scene(), cam = new PerspectiveCamera(58, 1.7, 0.1, 600)
    scene.environment = this.env
    scene.add(this.group)
    this.update(0, cam, true)
    kit.draw(scene, cam, this.group)
    this.group.removeFromParent()
  }

  update(dt: number, camera: PerspectiveCamera, reduced: boolean) {
    this.time += dt * (reduced ? 0.25 : 1)
    const t = this.time
    this.u.uTime.value = t
    const st = this.station
    st.position.set(0, 0.2 + Math.sin(t * 0.21) * 0.45, 0)
    st.rotation.set(Math.sin(t * 0.17) * 0.012, 0.35 + Math.sin(t * 0.045) * 0.3, Math.sin(t * 0.23 + 1) * 0.014)
    this.roost.rotation.set(Math.sin(t * 0.31) * 0.025, 0, Math.sin(t * 0.27 + 2) * 0.03)
    for (let i = 0; i < 3; i++) this.vanes[i].rotation.x = Math.sin(t * 0.3 + i * 2) * 0.09
    this.lamp.emissiveIntensity = 0.6 + 5 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.6), 8)

    // The station sits at the origin; the camera looks past its left side. Narrow screens step back and centre it.
    const wide = Math.min(1, camera.aspect / 1.6), dist = 38 / Math.max(0.62, wide)
    camera.position.set(Math.sin(t * 0.05) * 1.2 - 3, 1.2 + Math.sin(t * 0.07) * 0.5, dist)
    camera.up.set(0, 1, 0)
    this.lookAt.set(-dist * 0.56 * Math.max(0, wide * 1.6 - 0.6), 3.6, 0)
    camera.lookAt(this.lookAt)
    camera.updateMatrixWorld()
    for (let i = 0; i < PUFFS; i++) {
      const [a, b, c, d] = this.home[i], front = i < 5, z = front ? 8 + c * 8 : -20 - c * 40, span = front ? 60 : 150
      const x = ((a * span + t * (0.35 + d * 0.35)) % span) - span / 2, s = front ? 3.5 + d * 3 : 9 + d * 14
      this.puffs.setMatrixAt(i, m.compose(v.set(x, (front ? -13 : -9) + b * (front ? 4 : 10), z), q.copy(camera.quaternion), sc.set(s * 1.9, s * 0.75, 1)))
    }
    this.puffs.instanceMatrix.needsUpdate = true
  }

  dispose() { disposeTree(this.group); this.target.dispose() }
}

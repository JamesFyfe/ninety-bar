// The air. Every material in the scene fades into the same direction-dependent haze as the sky dome,
// so geometry dissolves without a visible edge.
import {
  BackSide, Color, Fog, IcosahedronGeometry, Mesh, PMREMGenerator, Scene, ShaderChunk, ShaderMaterial, Vector3,
  type WebGLRenderer, type WebGLRenderTarget,
} from 'three'
import { NOISE } from './glsl'
import type { Look } from './look'
import type { Stage } from './stage'

ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogView;
#endif`
ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif`
ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear; // density: the scene's Fog carries it in near, because built-in materials pass that along
  uniform float fogFar; // how strongly the ground lights the air from below
  varying vec3 vFogView;
  vec3 hazeTint(vec3 dir){
    vec3 up = fogColor * vec3(1.45, 1.75, 2.1);
    vec3 down = mix(fogColor * vec3(.5, .4, .36), fogColor * vec3(3.4, 2.1, 1.2), fogFar);
    return dir.y > 0. ? mix(fogColor, up, smoothstep(0., .85, dir.y)) : mix(fogColor, down, smoothstep(0., mix(.8, .45, fogFar), -dir.y));
  }
  vec3 fogDir(){ return normalize((vec4(vFogView, 0.) * viewMatrix).xyz); }
  float fogAmount(float reach){
    float d = length(vFogView);
    float y = cameraPosition.y + fogDir().y * d;
    float k = d * fogNear * reach * (1. + .35 * exp(-max(y + 3., 0.) * .22));
    return 1. - exp(-k * k);
  }
#endif`
ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeTint(fogDir()), fogAmount(1.));
#endif`

/** Placeholders three fills in for ShaderMaterials with `fog: true`. */
export const fogUniforms = () => ({
  fogColor: { value: new Color() }, fogNear: { value: 0 }, fogFar: { value: 0 },
})

const MURK = new Color(0.5, 0.185, 0.035)
const CLOUD = new Color(0.56, 0.35, 0.085)

export class Haze {
  fog = new Fog(0x000000, 0.026, 0)
  dome: Mesh<IcosahedronGeometry, ShaderMaterial>
  /** 0..1 current lightning brightness */
  flash = 0
  private nextFlash = 3
  private flashAge = 9
  private flashPower = 0

  constructor(private scene: Scene) {
    this.dome = new Mesh(
      new IcosahedronGeometry(400, 4),
      new ShaderMaterial({
        side: BackSide, depthWrite: false, fog: true,
        uniforms: { ...fogUniforms(), uTime: { value: 0 }, uFlash: { value: 0 }, uFlashDir: { value: new Vector3(0, 0.3, -1) }, uRidge: { value: 1 }, uFold: { value: 1.15 } },
        vertexShader: `
          #include <fog_pars_vertex>
          void main(){
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          uniform float uTime, uFlash, uRidge, uFold; uniform vec3 uFlashDir;
          ${NOISE}
          #include <fog_pars_fragment>
          float ridge(float a, float f, float s){ // periodic in azimuth
            vec2 c = vec2(cos(a), sin(a)) * f + s;
            return n2(c) * .6 + n2(c * 2.7) * .27 + n2(c * 7.) * .13;
          }
          void main(){
            vec3 d = fogDir();
            vec3 col = hazeTint(d);
            // slow cloud folds, stronger overhead
            vec2 p = d.xz / (abs(d.y) + .28);
            float c = fbm2(p * 1.6 + vec2(uTime * .012, uTime * .004));
            float c2 = fbm2(p * 3.4 - vec2(uTime * .02, 0.) + c * 1.5);
            float up = smoothstep(.02, .5, d.y);
            col *= 1. + (c * .65 + c2 * .35 - .5) * uFold * up;
            // ghost ridges, one shade off the haze
            float a = atan(d.z, d.x);
            float r1 = .02 + .12 * ridge(a, 2.6, 11.), r2 = -.01 + .10 * ridge(a, 5.2, 37.);
            float e = .012;
            col *= 1. - uRidge * .17 * smoothstep(r1 + e, r1 - e, d.y) * smoothstep(-.12, .03, d.y);
            col *= 1. - uRidge * .24 * smoothstep(r2 + e, r2 - e, d.y) * smoothstep(-.12, .02, d.y);
            // the ground's own fire on the underside of the cloud
            col += vec3(.5, .07, .012) * fogFar * (exp(-abs(d.y - .02) * 9.) * .5 + pow(c2, 3.) * up * .7) * (.8 + .2 * sin(uTime * .7));
            float g = max(dot(d, normalize(uFlashDir)), 0.);
            float glow = pow(g, 9.) * (.35 + 1.3 * c2) + pow(g, 90.) * c * 1.5;
            col += vec3(1., .74, .45) * glow * uFlash;
            gl_FragColor = vec4(col, 1.);
          }`,
      }),
    )
    this.dome.frustumCulled = false
    this.dome.renderOrder = -10

    scene.fog = this.fog
    scene.add(this.dome)
  }

  update(s: Stage) {
    const u = this.dome.material.uniforms
    // Distant lightning: a double flicker somewhere inside the cloud.
    this.nextFlash -= s.dt
    this.flashAge += s.dt
    if (this.nextFlash <= 0) {
      this.nextFlash = 3.5 + Math.random() * 8
      this.flashAge = 0
      this.flashPower = (s.reduced ? 0.25 : 0.5) + Math.random() * 0.5
      const a = Math.random() * Math.PI * 2
      u.uFlashDir.value.set(Math.cos(a), 0.12 + Math.random() * 0.4, Math.sin(a))
    }
    const t = this.flashAge
    const flicker = s.reduced ? Math.exp(-t * 2) * Math.min(1, t * 4) : Math.exp(-t * 9) + (t > 0.16 ? 0.75 * Math.exp(-(t - 0.16) * 5) : 0)
    this.flash = flicker * this.flashPower

    // Altitude: 0 on the ground, 1 at the top of the fall.
    const f = s.altFrac, look = s.look
    if (f > 0.5) this.fog.color.lerpColors(MURK, CLOUD, Math.min(1, (f - 0.5) * 3.2))
    else this.fog.color.lerpColors(look.fog, MURK, f * 2)
    this.fog.color.multiplyScalar(1 + this.flash * 0.18)
    this.fog.near = look.density * (1 + 0.5 * s.gust) + 0.02 * Math.max(0, f - 0.45)
    this.fog.far = look.under * Math.max(0, 1 - f * 2)
    if (s.mode === 'show') this.fog.near = look.showDensity

    u.uTime.value = s.time
    u.uFlash.value = this.flash
    u.uRidge.value = Math.max(0, 1 - s.altitude / 60) * look.ridge
    this.dome.position.copy(s.camera.position)
  }

  dispose() { if (this.scene.fog === this.fog) this.scene.fog = null }
}

/** Image-based light: bright above, nearly nothing below. Paler than the haze so white paint stays white. */
export function bakeEnv(gl: WebGLRenderer, e: Look['env']): WebGLRenderTarget {
  const scene = new Scene()
  const mesh = new Mesh(new IcosahedronGeometry(10, 3), new ShaderMaterial({
    side: BackSide,
    uniforms: { uSide: { value: e.side }, uTop: { value: e.top }, uLow: { value: e.low }, uKey: { value: e.key } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 uSide, uTop, uLow, uKey; void main(){ vec3 d = normalize(vP);
      vec3 c = mix(uSide, uTop, smoothstep(-.05, .9, d.y));
      c = mix(c, uLow, smoothstep(.02, -.25, d.y));
      c += uKey * pow(max(dot(d, normalize(vec3(.4, .85, .3))), 0.), 14.);
      gl_FragColor = vec4(c, 1.); }`,
  }))
  scene.add(mesh)
  const pmrem = new PMREMGenerator(gl), target = pmrem.fromScene(scene, 0.02)
  pmrem.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
  return target
}

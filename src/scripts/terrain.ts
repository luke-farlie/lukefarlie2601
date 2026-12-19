// Wireframe terrain behind every page. The canvas persists across navigations, so this runs once.
import { Color, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderer } from 'three'

const PARAMS = {
  segments: 160,
  elevation: 2,        // height of the valley-to-ridge swell
  noiseRange: 1.6,
  noiseScale: 0.4,
  flowSpeed: 0.7,      // noise scroll, units per second
  rippleAmplitude: 0.2,
  rippleFrequency: 16.8,
  rippleSpeed: 0.35,
  opacity: 0.25,
  maxPixelRatio: 1.5
}

const vertexShader = /* glsl */ `
  uniform float uTime, uElevation, uNoiseRange, uNoiseScale, uFlowSpeed, uRippleAmplitude, uRippleFrequency, uRippleSpeed;
  varying vec2 vUv;
  varying float vDepth;

  // 2D simplex noise, Ashima Arts (MIT)
  vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m * m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 a0 = x - floor(x + 0.5);
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g = vec3(a0.x * x0.x + h.x * x0.y, a0.yz * x12.xz + h.yz * x12.yw);
    return 130.0 * dot(m, g);
  }

  void main() {
    vUv = uv;
    float swell = sin(position.x * 0.5 - 1.5708) * uElevation;
    float noise = snoise(position.xy * uNoiseScale + vec2(0.0, uTime * uFlowSpeed)) * uNoiseRange;
    float ripple = sin((uTime * uRippleSpeed - distance(uv, vec2(0.5)) * uRippleFrequency) * 3.14159) * uRippleAmplitude;
    vec4 view = modelViewMatrix * vec4(position.xy, swell + noise + ripple, 1.0);
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`

// lines fade out towards every edge and with distance, so the plane never shows a hard border
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float fog = 1.0 - smoothstep(9.0, 18.0, vDepth);
    gl_FragColor = vec4(uColor, uOpacity * sin(vUv.y * 3.14159) * edge * fog);
  }
`

function start(container: HTMLElement) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, PARAMS.maxPixelRatio))
  container.append(renderer.domElement)

  const scene = new Scene()
  const camera = new PerspectiveCamera(60, 1, 0.1, 100)
  camera.position.set(0, 1, 7)

  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new Color('#ffffff') },
    uOpacity: { value: PARAMS.opacity },
    uElevation: { value: PARAMS.elevation },
    uNoiseRange: { value: PARAMS.noiseRange },
    uNoiseScale: { value: PARAMS.noiseScale },
    uFlowSpeed: { value: PARAMS.flowSpeed },
    uRippleAmplitude: { value: PARAMS.rippleAmplitude },
    uRippleFrequency: { value: PARAMS.rippleFrequency },
    uRippleSpeed: { value: PARAMS.rippleSpeed }
  }
  const terrain = new Mesh(
    new PlaneGeometry(20, 20, PARAMS.segments, PARAMS.segments),
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms, wireframe: true, transparent: true, depthWrite: false })
  )
  terrain.rotation.x = -Math.PI / 2
  terrain.position.y = -3
  scene.add(terrain)

  const render = () => renderer.render(scene, camera)
  const resize = () => {
    const { clientWidth, clientHeight } = container
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(clientWidth, clientHeight, false)
    renderer.domElement.style.cssText = 'width:100%;height:100%'
    render()
  }
  new ResizeObserver(resize).observe(container)

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let last = 0
  const tick = (now: number) => {
    // clamp the step so a backgrounded tab doesn't jump on return
    uniforms.uTime.value += last ? Math.min((now - last) / 1000, 0.05) : 0
    last = now
    render()
  }
  const toggle = () => {
    last = 0
    const isLab = document.body.hasAttribute('data-lab-canvas')
    renderer.setAnimationLoop(reduced.matches || document.body.hasAttribute('data-home') || isLab ? null : tick)
    if(!isLab)render()
  }
  reduced.addEventListener('change', toggle)
  document.addEventListener('astro:page-load', toggle)
  toggle()
}

let initialized = false
function mountTerrain() {
  if (initialized || document.body.hasAttribute('data-lab-canvas')) return
  const container = document.getElementById('terrain')
  if (!container) return
  initialized = true
  try {
    start(container)
  } catch (error) {
    // no WebGL: the site stays plain black
    console.warn('Terrain background unavailable', error)
  }
}
mountTerrain()
document.addEventListener('astro:page-load', mountTerrain)

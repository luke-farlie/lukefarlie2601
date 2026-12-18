import * as THREE from 'three'

/** Original procedural chrome sculpture. No remote models, textures or video needed. */
class FlowCurve extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2
    const r = 1.58 + .53 * Math.cos(3 * a)
    return target.set(r * Math.cos(2 * a), r * Math.sin(2 * a), .76 * Math.sin(3 * a))
  }
}
function sculpt() {
  const curve = new FlowCurve()
  const rows = 240, sides = 40
  const frames = curve.computeFrenetFrames(rows, true)
  const vertices: number[] = [], indices: number[] = []
  const n = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3()
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, a = t * Math.PI * 2, twist = a + .4 * Math.sin(3 * a)
    const center = curve.getPointAt(t)
    n.copy(frames.normals[i]).multiplyScalar(Math.cos(twist)).addScaledVector(frames.binormals[i], Math.sin(twist))
    b.copy(frames.binormals[i]).multiplyScalar(Math.cos(twist)).addScaledVector(frames.normals[i], -Math.sin(twist))
    const broad = .40 + .10 * Math.cos(3 * a + .4), narrow = .145 + .025 * Math.sin(2 * a)
    for (let j = 0; j <= sides; j++) {
      const theta = j / sides * Math.PI * 2
      p.copy(center).addScaledVector(n, Math.cos(theta) * broad).addScaledVector(b, Math.sin(theta) * narrow)
      vertices.push(p.x, p.y, p.z)
      if (i < rows && j < sides) {
        const x = i * (sides + 1) + j, y = x + sides + 1
        indices.push(x, y, x + 1, y, y + 1, x + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x444a53)
  const panels: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = []
  const panel = (w:number, h:number, pos:[number,number,number], color:[number,number,number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(...color), side: THREE.DoubleSide
    }))
    mesh.position.set(...pos); mesh.lookAt(0,0,0); studio.add(mesh); panels.push(mesh)
  }
  // Wide neutral softboxes, thin rim lights and a warm reflective edge.
  panel(6, 3.5, [-4,5,4], [5.5,5.7,6])
  panel(3, 7, [5,1,3], [2.9,3.1,3.4])
  panel(8, .7, [0,-5,3], [2.7,2.8,2.7])
  panel(1.5, 7, [-5,0,-2], [1.8,2.1,2.4])
  panel(5, 3, [3,4,-5], [3.6,4,4.2])
  panel(2, 3, [4,-2,-3], [1.5,1.8,.7])
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(studio, .035)
  for (const mesh of panels) { mesh.geometry.dispose(); mesh.material.dispose() }
  pmrem.dispose()
  return target
}

function start(shell: HTMLElement) {
  const stage = shell.querySelector<HTMLElement>('[data-hero-stage]')
  const art = shell.querySelector<HTMLElement>('[data-hero-art]')
  if (!stage || !art) return () => {}
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.outputColorSpace = THREE.SRGBColorSpace
  art.append(renderer.domElement)
  const scene = new THREE.Scene()
  const env = studioEnvironment(renderer)
  scene.environment = env.texture
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 100)
  const sculpture = new THREE.Group()
  const geometry = sculpt()
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xc8d0d5, metalness: 1, roughness: .21,
    clearcoat:.35, clearcoatRoughness:.19, side:THREE.DoubleSide
  })
  const mesh = new THREE.Mesh(geometry, material)
  sculpture.add(mesh)
  const orbitGeometry = new THREE.TorusGeometry(2.73, .018, 10, 180)
  const orbitMaterial = new THREE.MeshStandardMaterial({color:0xcced6a, metalness:.65, roughness:.3, transparent:true, opacity:.72})
  const orbit = new THREE.Mesh(orbitGeometry, orbitMaterial)
  orbit.rotation.set(1.14, .18, -.4)
  sculpture.add(orbit)
  scene.add(sculpture)

  let baseZ = 8.55, elapsed = 0, last = 0, visible = true, scroll = 0
  let x = 0, y = 0, tx = 0, ty = 0, disposed = false
  const clamp = (n:number, lo:number, hi:number) => Math.max(lo, Math.min(hi, n))
  const render = () => {
    const progress = reduced.matches ? 0 : scroll
    const motion = reduced.matches ? 0 : elapsed
    sculpture.rotation.set(.34 + y*.32 + .33*progress + Math.sin(motion*.36)*.08,
      -.42 + x*.5 + motion*.15 + progress*.72,
      -.20 + x*.10 + Math.sin(motion*.27)*.06)
    sculpture.position.set(x*.14, -y*.12 + Math.sin(motion*.55)*.08, 0)
    camera.position.set(x*.19,-y*.13,baseZ-progress*.72)
    camera.lookAt(0,0,0)
    renderer.render(scene,camera)
  }
  const resize = () => {
    const w = art.clientWidth, h = art.clientHeight
    if (w < 1 || h < 1) return
    camera.aspect = w/h; camera.updateProjectionMatrix()
    baseZ = 8.55 / Math.min(1, camera.aspect)
    renderer.setSize(w,h,false)
    render()
  }
  const pointer = (ev:PointerEvent) => {
    if (reduced.matches || (ev.pointerType==='touch' && !ev.isPrimary)) return
    const r = stage.getBoundingClientRect()
    tx = clamp((ev.clientX-r.left)/r.width*2-1,-1,1)
    ty = clamp((ev.clientY-r.top)/r.height*2-1,-1,1)
  }
  const resetPointer = () => { tx=0; ty=0 }
  const onScroll = () => {
    scroll = clamp(-shell.getBoundingClientRect().top/Math.max(1,shell.offsetHeight-stage.offsetHeight),0,1)
    shell.style.setProperty('--hero-scroll', reduced.matches ? '0' : String(scroll))
  }
  const tick = (now:number) => {
    const dt = last ? Math.min(.05,(now-last)/1000) : 0
    last = now; elapsed += dt
    const follow = 1 - Math.exp(-dt * 5)
    x += (tx-x)*follow; y += (ty-y)*follow
    render()
  }
  const toggle = () => {
    last=0
    if (reduced.matches) { x=0;y=0;tx=0;ty=0 }
    renderer.setAnimationLoop(!disposed && visible && !document.hidden && !reduced.matches ? tick : null)
    if (!disposed && visible) render()
  }
  const observer = new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);toggle()}, {threshold:0})
  observer.observe(stage)
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(art)
  stage.addEventListener('pointermove',pointer,{passive:true})
  stage.addEventListener('pointerleave',resetPointer)
  stage.addEventListener('pointercancel',resetPointer)
  window.addEventListener('scroll',onScroll,{passive:true})
  document.addEventListener('visibilitychange',toggle)
  reduced.addEventListener('change',toggle)
  const lost = () => { renderer.setAnimationLoop(null); art.removeAttribute('data-ready') }
  renderer.domElement.addEventListener('webglcontextlost',lost)
  resize(); onScroll(); toggle()
  art.dataset.ready = ''
  return () => {
    disposed=true; renderer.setAnimationLoop(null)
    observer.disconnect(); resizeObserver.disconnect()
    stage.removeEventListener('pointermove',pointer); stage.removeEventListener('pointerleave',resetPointer); stage.removeEventListener('pointercancel',resetPointer)
    window.removeEventListener('scroll',onScroll); document.removeEventListener('visibilitychange',toggle); reduced.removeEventListener('change',toggle)
    renderer.domElement.removeEventListener('webglcontextlost',lost)
    geometry.dispose(); material.dispose(); orbitGeometry.dispose(); orbitMaterial.dispose(); env.dispose()
    renderer.dispose(); renderer.domElement.remove(); art.removeAttribute('data-ready')
  }
}
let cleanup: (()=>void) | undefined
let current: HTMLElement | undefined
function mount() {
  const shell = document.querySelector<HTMLElement>('[data-hero-experiment]')
  if (shell === current) return
  cleanup?.(); cleanup=undefined; current=shell ?? undefined
  if (shell) {
    try { cleanup=start(shell) } catch(error) { console.warn('Interactive hero unavailable; using static fallback.',error) }
  }
}
function unmount() { cleanup?.(); cleanup=undefined; current=undefined }
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',unmount)

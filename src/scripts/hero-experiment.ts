import * as THREE from 'three'

/** Original procedural chrome sculpture. No remote models, textures or video needed. */
class FlowCurve extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2
    const r = 1.58 + .53 * Math.cos(3 * a)
    return target.set(r * Math.cos(2 * a), r * Math.sin(2 * a), .76 * Math.sin(3 * a))
  }
}
function sculpt(rows = 240, sides = 40) {
  const curve = new FlowCurve()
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
        indices.push(x, x + 1, y, y, x + 1, y + 1)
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
  art.dataset.engine = 'webgl'
  return () => {
    disposed=true; renderer.setAnimationLoop(null)
    observer.disconnect(); resizeObserver.disconnect()
    stage.removeEventListener('pointermove',pointer); stage.removeEventListener('pointerleave',resetPointer); stage.removeEventListener('pointercancel',resetPointer)
    window.removeEventListener('scroll',onScroll); document.removeEventListener('visibilitychange',toggle); reduced.removeEventListener('change',toggle)
    renderer.domElement.removeEventListener('webglcontextlost',lost)
    geometry.dispose(); material.dispose(); orbitGeometry.dispose(); orbitMaterial.dispose(); env.dispose()
    renderer.dispose(); renderer.domElement.remove(); art.removeAttribute('data-ready'); art.removeAttribute('data-engine')
  }
}
/** Canvas 2D renderer for devices that cannot create a WebGL context. */
function startSoftware(shell: HTMLElement) {
  const stage = shell.querySelector<HTMLElement>('[data-hero-stage]')!
  const art = shell.querySelector<HTMLElement>('[data-hero-art]')!
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d',{alpha:true})
  if (!ctx) return () => {}
  art.append(canvas)
  const rows=132, sides=28, geometry=sculpt(rows,sides)
  const pos=geometry.getAttribute('position'), normals=geometry.getAttribute('normal')
  const count=pos.count
  const vx=new Float32Array(count), vy=new Float32Array(count), vz=new Float32Array(count)
  const sx=new Float32Array(count), sy=new Float32Array(count)
  const nx=new Float32Array(count), ny=new Float32Array(count), nz=new Float32Array(count)
  type Face={a:number;b:number;c:number;d:number;z:number}
  const faces: Face[]=[]
  for(let i=0;i<rows;i++) for(let j=0;j<sides;j++){
    const a=i*(sides+1)+j,b=a+sides+1
    faces.push({a,b,c:b+1,d:a+1,z:0})
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const m=new THREE.Matrix4(), euler=new THREE.Euler(), p=new THREE.Vector3(), n=new THREE.Vector3()
  const orbitMatrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.14,.18,-.4))
  const vector=new THREE.Vector3()
  const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
  let w=1,h=1,ratio=1,scroll=0,x=0,y=0,tx=0,ty=0,elapsed=0,last=0,frame=0,visible=true,disposed=false
  const soft=(v:number,c:number,r:number)=>Math.exp(-Math.pow((v-c)/r,4))
  function render(){
    if(disposed)return
    const progress=reduced.matches?0:scroll, time=reduced.matches?0:elapsed
    euler.set(.34+y*.32+.33*progress+Math.sin(time*.36)*.08,-.42+x*.5+time*.15+progress*.72,-.20+x*.10+Math.sin(time*.27)*.06)
    m.makeRotationFromEuler(euler)
    const aspect=w/h, cameraZ=8.55/Math.min(1,aspect)-progress*.72
    const scale=h/(2*Math.tan(39*Math.PI/360))
    const dx=x*.14,dy=-y*.12+Math.sin(time*.55)*.08
    const ox=w*.5-x*w*.018,oy=h*.5-y*h*.012
    ctx.clearRect(0,0,w,h)
    for(let i=0;i<count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(m)
      n.fromBufferAttribute(normals,i).transformDirection(m)
      vx[i]=p.x+dx;vy[i]=p.y+dy;vz[i]=p.z;nx[i]=n.x;ny[i]=n.y;nz[i]=n.z
      const k=scale/(cameraZ-p.z)
      sx[i]=ox+vx[i]*k;sy[i]=oy-vy[i]*k
    }
    // A delicate orbit gives the sculpture a sense of scale and depth.
    ctx.lineWidth=.9;ctx.strokeStyle='rgba(197,231,105,.55)';ctx.beginPath()
    for(let i=0;i<=180;i++){
      const a=i/180*Math.PI*2
      vector.set(Math.cos(a)*2.73,Math.sin(a)*2.73,0).applyMatrix4(orbitMatrix).applyMatrix4(m)
      const k=scale/(cameraZ-vector.z),xx=ox+(vector.x+dx)*k,yy=oy-(vector.y+dy)*k
      if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)
    }
    ctx.stroke()
    const visibleFaces: Face[]=[]
    for(const f of faces){
      const {a,b,c,d}=f
      const X=(vx[a]+vx[b]+vx[c]+vx[d])*.25,Y=(vy[a]+vy[b]+vy[c]+vy[d])*.25,Z=(vz[a]+vz[b]+vz[c]+vz[d])*.25
      const N=(nx[a]+nx[b]+nx[c]+nx[d])*.25,M=(ny[a]+ny[b]+ny[c]+ny[d])*.25,L=(nz[a]+nz[b]+nz[c]+nz[d])*.25
      if(N*(-X)+M*(-Y)+L*(cameraZ-Z)>0){f.z=Z;visibleFaces.push(f)}
    }
    visibleFaces.sort((a,b)=>a.z-b.z)
    for(const f of visibleFaces){
      const {a,b,c,d}=f
      let N=(nx[a]+nx[b]+nx[c]+nx[d])*.25,M=(ny[a]+ny[b]+ny[c]+ny[d])*.25,L=(nz[a]+nz[b]+nz[c]+nz[d])*.25
      const len=Math.hypot(N,M,L)||1;N/=len;M/=len;L/=len
      const X=-(vx[a]+vx[b]+vx[c]+vx[d])*.25,Y=-(vy[a]+vy[b]+vy[c]+vy[d])*.25,Z=cameraZ-f.z
      const vlen=Math.hypot(X,Y,Z)||1,VX=X/vlen,VY=Y/vlen,VZ=Z/vlen
      const facing=clamp(N*VX+M*VY+L*VZ,0,1)
      const rx=2*facing*N-VX,ry=2*facing*M-VY,rz=2*facing*L-VZ
      const light1=soft(rx,-.53,.54)*soft(ry,.62,.25)*1.7
      const light2=soft(rx,.77,.30)*soft(ry,.11,.9)*1.0
      const strip=soft(ry,-.57,.10)*soft(rz,.4,1.2)*1.0
      const rim=soft(rx,-.87,.16)*soft(ry,-.1,.9)*.9
      const top=soft(ry,.92,.23)*.6
      const intensity=.032+.07*(ry*.5+.5)+light1+light2+strip+rim+top+.12*Math.pow(1-facing,2)
      const shade=(v:number)=>Math.round(255*Math.pow(v/(1+v),.48))
      const red=shade(intensity*.93),green=shade(intensity*1.03),blue=shade(intensity*1.12)
      ctx.fillStyle='rgb('+red+','+green+','+blue+')'
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65
      ctx.beginPath();ctx.moveTo(sx[a],sy[a]);ctx.lineTo(sx[b],sy[b]);ctx.lineTo(sx[c],sy[c]);ctx.lineTo(sx[d],sy[d]);ctx.closePath();ctx.fill();ctx.stroke()
    }
  }
  function resize(){
    w=art.clientWidth;h=art.clientHeight
    if(w<1||h<1)return
    ratio=Math.min(devicePixelRatio,1.35)
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    ctx.setTransform(ratio,0,0,ratio,0,0)
    render()
  }
  const pointer=(event:PointerEvent)=>{
    if(reduced.matches)return
    const r=stage.getBoundingClientRect()
    tx=clamp((event.clientX-r.left)/r.width*2-1,-1,1);ty=clamp((event.clientY-r.top)/r.height*2-1,-1,1)
  }
  const reset=()=>{tx=0;ty=0}
  const onScroll=()=>{
    scroll=clamp(-shell.getBoundingClientRect().top/Math.max(1,shell.offsetHeight-stage.offsetHeight),0,1)
    shell.style.setProperty('--hero-scroll',reduced.matches?'0':String(scroll))
  }
  const tick=(now:number)=>{
    if(disposed||!visible||document.hidden||reduced.matches){frame=0;return}
    if(!last||now-last>=28){
      const dt=last?Math.min(.06,(now-last)/1000):0;last=now;elapsed+=dt
      const follow=1-Math.exp(-dt*5);x+=(tx-x)*follow;y+=(ty-y)*follow;render()
    }
    frame=requestAnimationFrame(tick)
  }
  const toggle=()=>{
    if(frame)cancelAnimationFrame(frame);frame=0;last=0
    if(reduced.matches){x=0;y=0;tx=0;ty=0}
    if(visible&&!disposed)render()
    if(visible&&!document.hidden&&!reduced.matches&&!disposed)frame=requestAnimationFrame(tick)
  }
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);toggle()})
  observer.observe(stage)
  const ro=new ResizeObserver(resize);ro.observe(art)
  stage.addEventListener('pointermove',pointer,{passive:true})
  stage.addEventListener('pointerleave',reset);stage.addEventListener('pointercancel',reset)
  window.addEventListener('scroll',onScroll,{passive:true});document.addEventListener('visibilitychange',toggle);reduced.addEventListener('change',toggle)
  resize();onScroll();toggle();art.dataset.ready='';art.dataset.engine='canvas2d'
  return ()=>{
    disposed=true;if(frame)cancelAnimationFrame(frame)
    ro.disconnect();observer.disconnect();geometry.dispose()
    stage.removeEventListener('pointermove',pointer);stage.removeEventListener('pointerleave',reset);stage.removeEventListener('pointercancel',reset)
    window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',toggle);reduced.removeEventListener('change',toggle)
    canvas.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')
  }
}

let cleanup: (()=>void) | undefined
let current: HTMLElement | undefined
function mount() {
  const shell = document.querySelector<HTMLElement>('[data-hero-experiment]')
  if (shell === current) return
  cleanup?.(); cleanup=undefined; current=shell ?? undefined
  if (shell) {
    try { cleanup=start(shell) } catch(error) {
      console.warn('WebGL unavailable; switching to the interactive canvas renderer.',error)
      try { cleanup=startSoftware(shell) } catch(fallbackError) { console.warn('Using the static hero fallback.',fallbackError) }
    }
  }
}
function unmount() { cleanup?.(); cleanup=undefined; current=undefined }
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',unmount)

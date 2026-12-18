import * as THREE from 'three'

// Original modular geometry. Rounded, asymmetric forms inspired by the LF monogram.
type Kind='cross'|'corner'|'loop'|'capsule'
type RGB=[number,number,number]
type Piece={
  kind:Kind;color:number;rgb:RGB;scale:number;radius:number
  home:THREE.Vector3;position:THREE.Vector3;velocity:THREE.Vector3
  rotation:THREE.Euler;spin:THREE.Vector3;phase:number
}
const palette=[0x1759e9,0x225eeb,0xe8ebef,0x242930,0xcbed55]
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
function seedRandom(seed=637){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
function roundedPath(path:THREE.Path,points:number[][],round:number){
  for(let i=0;i<points.length;i++){
    const p=points[i], prev=points[(i+points.length-1)%points.length], next=points[(i+1)%points.length]
    const d1=Math.hypot(prev[0]-p[0],prev[1]-p[1]),d2=Math.hypot(next[0]-p[0],next[1]-p[1])
    const rr=Math.min(round,d1*.42,d2*.42)
    const begin=[p[0]+(prev[0]-p[0])*rr/d1,p[1]+(prev[1]-p[1])*rr/d1]
    const end=[p[0]+(next[0]-p[0])*rr/d2,p[1]+(next[1]-p[1])*rr/d2]
    if(i===0)path.moveTo(begin[0],begin[1]);else path.lineTo(begin[0],begin[1])
    path.quadraticCurveTo(p[0],p[1],end[0],end[1])
  }
  path.closePath()
}
function model(kind:Kind,quality:'high'|'low'){
  const shape=new THREE.Shape()
  const points:Record<Kind,number[][]>={
    cross:[[-.29,-.91],[.36,-.91],[.36,-.30],[.95,-.30],[.95,.31],[.29,.31],[.29,.84],[-.34,.84],[-.34,.30],[-.95,.30],[-.95,-.34],[-.29,-.34]],
    corner:[[-.84,-.82],[.86,-.82],[.86,-.22],[-.22,-.22],[-.22,.87],[-.84,.87]],
    loop:[[-.81,-.81],[.81,-.81],[.81,.81],[-.81,.81]],
    capsule:[[-.93,-.37],[.93,-.37],[.93,.37],[-.93,.37]]
  }
  roundedPath(shape,points[kind],kind==='capsule'?.34:kind==='loop'?.23:.10)
  if(kind==='loop'){
    const hole=new THREE.Path()
    roundedPath(hole,[[-.30,-.30],[-.30,.30],[.30,.30],[.30,-.30]],.11);shape.holes.push(hole)
  }
  const depth=kind==='capsule'?.44:.51
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.115,bevelThickness:.115,bevelSegments:quality==='high'?4:2,curveSegments:quality==='high'?7:3,steps:1})
  geometry.center()
  geometry.computeVertexNormals()
  return geometry
}
function createPieces(){
  const random=seedRandom(), pieces:Piece[]=[]
  // Densely packed, deliberately irregular depth layers. Each shape has its own mass and rotation.
  const positions=[
    [-2.55,2.10,-.6],[-.86,2.36,.35],[.89,2.10,-.4],[2.40,2.19,.75],
    [-2.90,.51,.3],[-1.40,.76,1.25],[.30,.7,-.8],[2.05,.60,1.1],[3.02,.10,-.8],
    [-2.65,-1.14,-.4],[-.79,-.83,.5],[.92,-.7,1.4],[2.44,-1.13,-.35],
    [-1.90,-2.37,.62],[-.1,-2.21,-.38],[1.67,-2.33,.45]
  ]
  const kinds:Kind[]=['cross','corner','cross','loop','cross','cross','capsule','corner','cross','loop','cross','cross','corner','capsule','cross','loop']
  const colors=[0,2,1,3,2,0,3,2,1,1,4,0,2,3,2,1]
  for(let i=0;i<positions.length;i++){
    const pos=positions[i],color=palette[colors[i]],col=new THREE.Color(color)
    // Use sRGB channels for the canvas renderer, matching the materials on the GPU.
    col.convertLinearToSRGB()
    const home=new THREE.Vector3(pos[0]+(random()-.5)*.2,pos[1]+(random()-.5)*.2,pos[2])
    const scale=.80+random()*.23
    pieces.push({
      kind:kinds[i],color,rgb:[col.r,col.g,col.b],scale,radius:scale*.81,home,
      position:home.clone(),velocity:new THREE.Vector3(),
      rotation:new THREE.Euler((random()-.5)*1.8,(random()-.5)*1.8,random()*Math.PI*2),
      spin:new THREE.Vector3((random()-.5)*.15,(random()-.5)*.18,(random()-.5)*.13),phase:random()*Math.PI*2
    })
  }
  return pieces
}
function createMotion(art:HTMLElement, stage:HTMLElement, shell:HTMLElement, pieces:Piece[], draw:(scroll:number,time:number,camZ:number)=>void, size:()=>void){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const cursor={x:0,y:0,inside:false,dx:0,dy:0,kick:0}
  let scroll=0,elapsed=0,last=0,frame=0,disposed=false,visible=true,wallTime=0
  const goal=new THREE.Vector3(),delta=new THREE.Vector3()
  const cameraZ=()=>{
    const aspect=art.clientWidth/Math.max(1,art.clientHeight)
    return 11.65/Math.min(1,aspect*.99)-(reduced.matches?0:scroll*.6)
  }
  const pointer=(event:PointerEvent)=>{
    if(reduced.matches)return
    const r=art.getBoundingClientRect()
    const u=(event.clientX-r.left)/r.width*2-1,v=1-(event.clientY-r.top)/r.height*2
    const inside=Math.abs(u)<1.15&&Math.abs(v)<1.15
    cursor.dx=inside&&cursor.inside?clamp(u-cursor.x,-.6,.6):0
    cursor.dy=inside&&cursor.inside?clamp(v-cursor.y,-.6,.6):0
    cursor.x=u;cursor.y=v;cursor.inside=inside
    if(event.type==='pointerdown'&&inside)cursor.kick=1
  }
  const reset=()=>{cursor.inside=false;cursor.dx=0;cursor.dy=0;cursor.kick=0}
  const onScroll=()=>{
    scroll=clamp(-shell.getBoundingClientRect().top/Math.max(1,shell.offsetHeight-stage.offsetHeight),0,1)
    shell.style.setProperty('--hero-scroll',reduced.matches?'0':String(scroll))
  }
  function simulate(dt:number){
    const cam=cameraZ(),tan=Math.tan(39*Math.PI/360),aspect=art.clientWidth/Math.max(1,art.clientHeight)
    for(const p of pieces){
      goal.copy(p.home).multiplyScalar(1+scroll*.10)
      goal.y+=Math.sin(elapsed*.75+p.phase)*.12
      goal.x+=Math.sin(elapsed*.49+p.phase)*.055
      delta.copy(goal).sub(p.position)
      p.velocity.addScaledVector(delta,dt*3.3)
      if(cursor.inside){
        const zdist=cam-p.position.z, halfH=zdist*tan,halfW=halfH*aspect
        const cx=cursor.x*halfW,cy=cursor.y*halfH
        let dx=p.position.x-cx,dy=p.position.y-cy
        const distance=Math.hypot(dx,dy),reach=p.radius+1.15
        if(distance<reach){
          const f=Math.pow(1-distance/reach,1.55)
          if(distance<.025){dx=Math.cos(p.phase);dy=Math.sin(p.phase)}
          const norm=Math.hypot(dx,dy)||1
          const motion=Math.hypot(cursor.dx,cursor.dy)
          const force=dt*(16+motion*130+cursor.kick*70)*f
          p.velocity.x+=dx/norm*force+cursor.dx*force*.4
          p.velocity.y+=dy/norm*force+cursor.dy*force*.4
          p.velocity.z-=force*.24
          p.spin.x+=dy/norm*force*.72;p.spin.y+=dx/norm*force*.72;p.spin.z+=(cursor.dx-cursor.dy)*force*1.5
        }
      }
      p.velocity.multiplyScalar(Math.exp(-dt*2.1));p.position.addScaledVector(p.velocity,dt)
      p.spin.multiplyScalar(Math.exp(-dt*.75))
      p.rotation.x+=dt*(p.spin.x+.10*Math.sin(p.phase+elapsed*.28))
      p.rotation.y+=dt*(p.spin.y+.14*Math.cos(p.phase))
      p.rotation.z+=dt*(p.spin.z+.08*Math.sin(p.phase))
    }
    // Soft 3D contact constraints with a damping impulse. No dependency on another physics engine.
    for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++){
      const a=pieces[i],b=pieces[j]
      delta.copy(b.position).sub(a.position);const d=delta.length(),min=(a.radius+b.radius)*.92
      if(d>1e-5&&d<min){
        delta.multiplyScalar(1/d)
        const correction=(min-d)*.44
        a.position.addScaledVector(delta,-correction);b.position.addScaledVector(delta,correction)
        const approach=b.velocity.dot(delta)-a.velocity.dot(delta)
        if(approach<0){const impulse=-approach*.64;a.velocity.addScaledVector(delta,-impulse);b.velocity.addScaledVector(delta,impulse)}
        a.spin.z-=correction*.07;b.spin.z+=correction*.07
      }
    }
    cursor.dx*=Math.exp(-dt*5);cursor.dy*=Math.exp(-dt*5);cursor.kick*=Math.exp(-dt*8)
  }
  const render=()=>draw(reduced.matches?0:scroll,reduced.matches?0:elapsed,cameraZ())
  const tick=(now:number)=>{
    if(disposed||!visible||document.hidden||reduced.matches){frame=0;return}
    if(!last||now-last>=24){
      const dt=last?Math.min(.05,(now-last)/1000):0
      last=now;elapsed+=dt;wallTime+=dt
      simulate(dt);render()
    }
    frame=requestAnimationFrame(tick)
  }
  const toggle=()=>{
    if(frame)cancelAnimationFrame(frame);frame=0;last=0
    if(reduced.matches){reset();for(const piece of pieces){piece.position.copy(piece.home);piece.velocity.set(0,0,0)}}
    if(visible&&!disposed){render();if(!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick)}
  }
  const resize=()=>{size();render()}
  const ro=new ResizeObserver(resize);ro.observe(art)
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);toggle()});observer.observe(stage)
  stage.addEventListener('pointermove',pointer,{passive:true});stage.addEventListener('pointerdown',pointer,{passive:true})
  stage.addEventListener('pointerleave',reset);stage.addEventListener('pointercancel',reset)
  window.addEventListener('scroll',onScroll,{passive:true});document.addEventListener('visibilitychange',toggle);reduced.addEventListener('change',toggle)
  onScroll();resize();toggle()
  return ()=>{
    disposed=true;if(frame)cancelAnimationFrame(frame);ro.disconnect();observer.disconnect()
    stage.removeEventListener('pointermove',pointer);stage.removeEventListener('pointerdown',pointer);stage.removeEventListener('pointerleave',reset);stage.removeEventListener('pointercancel',reset)
    window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',toggle);reduced.removeEventListener('change',toggle)
  }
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



function webgl(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setClearColor(0,0)
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.10;renderer.outputColorSpace=THREE.SRGBColorSpace
  art.append(renderer.domElement)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.1,100)
  const env=studioEnvironment(renderer);scene.environment=env.texture
  const key=new THREE.DirectionalLight(0xf0f6ff,2.7);key.position.set(-4,6,7);scene.add(key)
  const fill=new THREE.DirectionalLight(0xe5eeff,1.2);fill.position.set(5,2,3);scene.add(fill)
  scene.add(new THREE.HemisphereLight(0xdce7ff,0x363945,1.2))
  const pieces=createPieces(),geometries=new Map<Kind,THREE.BufferGeometry>(),materials=new Map<number,THREE.MeshPhysicalMaterial>()
  const meshes=pieces.map(piece=>{
    let geometry=geometries.get(piece.kind)
    if(!geometry){geometry=model(piece.kind,'high');geometries.set(piece.kind,geometry)}
    let material=materials.get(piece.color)
    if(!material){material=new THREE.MeshPhysicalMaterial({color:piece.color,metalness:piece.color===0x242930?.30:.05,roughness:.22,clearcoat:.85,clearcoatRoughness:.14});materials.set(piece.color,material)}
    const mesh=new THREE.Mesh(geometry,material);mesh.scale.setScalar(piece.scale);scene.add(mesh);return mesh
  })
  const size=()=>{
    const w=art.clientWidth,h=art.clientHeight;if(!w||!h)return
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)
  }
  const draw=(progress:number,time:number,camZ:number)=>{
    camera.position.set(Math.sin(time*.15)*.08,0,camZ);camera.lookAt(0,0,0)
    meshes.forEach((mesh,i)=>{mesh.position.copy(pieces[i].position);mesh.rotation.copy(pieces[i].rotation)})
    renderer.render(scene,camera)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  const lost=()=>{stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{
    stop();for(const g of geometries.values())g.dispose();for(const m of materials.values())m.dispose();env.dispose()
    renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove()
    art.removeAttribute('data-ready');art.removeAttribute('data-engine')
  }
}

function software(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true})
  if(!ctx)return ()=>{}
  art.append(canvas)
  const pieces=createPieces(),geometries=new Map<Kind,THREE.BufferGeometry>()
  type Body={
    piece:Piece;geometry:THREE.BufferGeometry;matrix:THREE.Matrix4;
    px:Float32Array;py:Float32Array;pz:Float32Array
    sx:Float32Array;sy:Float32Array;nx:Float32Array;ny:Float32Array;nz:Float32Array
  }
  const bodies:Body[]=pieces.map(piece=>{
    let geometry=geometries.get(piece.kind)
    if(!geometry){geometry=model(piece.kind,'low');geometries.set(piece.kind,geometry)}
    const n=geometry.getAttribute('position').count,arr=()=>new Float32Array(n)
    return {piece,geometry,matrix:new THREE.Matrix4(),px:arr(),py:arr(),pz:arr(),sx:arr(),sy:arr(),nx:arr(),ny:arr(),nz:arr()}
  })
  type Face={body:Body;a:number;b:number;c:number;z:number;r:number;g:number;bcol:number}
  const faces:Face[]=[]
  const p=new THREE.Vector3(),n=new THREE.Vector3()
  let w=1,h=1
  const soft=(v:number,c:number,r:number)=>Math.exp(-Math.pow((v-c)/r,4))
  function size(){
    w=art.clientWidth;h=art.clientHeight;if(w<1||h<1)return
    const ratio=Math.min(devicePixelRatio,1.35)
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  function draw(progress:number,time:number,camZ:number){
    const focal=h/(2*Math.tan(39*Math.PI/360)),ox=w*.5,oy=h*.5
    ctx.clearRect(0,0,w,h);faces.length=0
    for(const body of bodies){
      const {piece,geometry,matrix,px,py,pz,sx,sy,nx,ny,nz}=body
      matrix.makeRotationFromEuler(piece.rotation)
      const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal')
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).multiplyScalar(piece.scale).applyMatrix4(matrix).add(piece.position)
        n.fromBufferAttribute(normal,i).transformDirection(matrix)
        px[i]=p.x;py[i]=p.y;pz[i]=p.z;nx[i]=n.x;ny[i]=n.y;nz[i]=n.z
        const k=focal/(camZ-p.z);sx[i]=ox+p.x*k;sy[i]=oy-p.y*k
      }
      const idx=geometry.getIndex(),length=idx?idx.count:pos.count
      for(let i=0;i<length;i+=3){
        const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2
        const X=-(px[a]+px[b]+px[c])/3,Y=-(py[a]+py[b]+py[c])/3,Z=(pz[a]+pz[b]+pz[c])/3
        let N=(nx[a]+nx[b]+nx[c])/3,M=(ny[a]+ny[b]+ny[c])/3,L=(nz[a]+nz[b]+nz[c])/3
        const nl=Math.hypot(N,M,L)||1;N/=nl;M/=nl;L/=nl
        const vl=Math.hypot(X,Y,camZ-Z)||1,VX=X/vl,VY=Y/vl,VZ=(camZ-Z)/vl
        const facing=N*VX+M*VY+L*VZ;if(facing<=0)continue
        const lit=clamp(N*-.43+M*.71+L*.54,0,1)
        const fill=clamp(N*.62+M*.10+L*.61,0,1)
        const rx=2*facing*N-VX,ry=2*facing*M-VY,rz=2*facing*L-VZ
        const spec=clamp(soft(rx,-.48,.47)*soft(ry,.55,.24)*.55+soft(rx,.76,.24)*soft(ry,.1,.85)*.32+soft(ry,-.65,.13)*soft(rz,.45,1.1)*.45+Math.pow(1-facing,3)*.12,0,.86)
        const brightness=.35+lit*.59+fill*.20+.10*(M*.5+.5)
        const channel=(v:number)=>Math.round(clamp(v*brightness+spec*(1-v*.49),0,1)*255)
        faces.push({body,a,b,c,z:Z,r:channel(piece.rgb[0]),g:channel(piece.rgb[1]),bcol:channel(piece.rgb[2])})
      }
    }
    faces.sort((a,b)=>a.z-b.z)
    ctx.lineWidth=.75
    for(const f of faces){
      const {sx,sy}=f.body
      ctx.fillStyle='rgb('+f.r+','+f.g+','+f.bcol+')';ctx.strokeStyle=ctx.fillStyle
      ctx.beginPath();ctx.moveTo(sx[f.a],sy[f.a]);ctx.lineTo(sx[f.b],sy[f.b]);ctx.lineTo(sx[f.c],sy[f.c]);ctx.closePath();ctx.fill();ctx.stroke()
    }
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='canvas2d'
  return ()=>{stop();for(const geometry of geometries.values())geometry.dispose();canvas.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
}

let cleanup:(()=>void)|undefined,current:HTMLElement|undefined
function unmount(){cleanup?.();cleanup=undefined;current=undefined}
function mount(){
  const shell=document.querySelector<HTMLElement>('[data-hero-experiment]')
  if(shell===current)return
  unmount();current=shell??undefined
  if(!shell)return
  const art=shell.querySelector<HTMLElement>('[data-hero-art]'),stage=shell.querySelector<HTMLElement>('[data-hero-stage]')
  if(!art||!stage)return
  try{cleanup=webgl(shell,stage,art)}catch(error){
    console.warn('WebGL unavailable; using interactive software renderer.',error)
    try{cleanup=software(shell,stage,art)}catch(fallbackError){console.warn('Using static fallback.',fallbackError)}
  }
}
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',unmount)

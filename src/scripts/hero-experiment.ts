import * as THREE from 'three'

// Original zero-gravity material study: optical glass and soft-touch graphite spheres.
type Kind='orb'
type Finish='glass'|'silicone'
type RGB=[number,number,number]
type Proxy={local:THREE.Vector3;world:THREE.Vector3;radius:number}
type Piece={
  kind:Kind;finish:Finish;color:number;rgb:RGB;scale:number;radius:number
  home:THREE.Vector3;position:THREE.Vector3;velocity:THREE.Vector3
  rotation:THREE.Quaternion;initial:THREE.Quaternion;spin:THREE.Vector3
  proxies:Proxy[];invMass:number;invInertia:number;phase:number
}
type Impact=(a:Piece,b:Piece|null,energy:number)=>void
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const TAU=Math.PI*2
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
function seedRandom(seed=637){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
// Irregular asymmetric swarm: larger focal marbles, smaller pieces and distant satellites.
const layout: [number,number,number,number,Finish,number][]=[
  [-2.65,.50,-.38,.57,'glass',0xffffff],
  [-1.86,1.08,.02,.53,'silicone',0x353638],
  [-1.45,.05,.83,.78,'glass',0xffffff],
  [-.63,.93,.71,.66,'glass',0xffffff],
  [.35,.38,1.27,.62,'silicone',0x292a2c],
  [1.22,.74,.61,.75,'glass',0xffffff],
  [2.14,.20,.14,.71,'glass',0xffffff],
  [2.91,-.45,-.25,.43,'silicone',0x4c4d50],
  [-2.25,-.58,.34,.53,'silicone',0x48494c],
  [-.79,-.81,.52,.66,'silicone',0x545558],
  [.15,-.55,1.36,.55,'glass',0xffffff],
  [1.02,-.75,.80,.68,'glass',0xffffff],
  [1.94,-.68,.71,.51,'silicone',0x353638],
  [-.03,1.65,-.10,.42,'silicone',0x96979a],
  [.72,1.32,-.81,.52,'glass',0xffffff],
  [-1.32,1.53,-.62,.35,'glass',0xffffff],
  [2.47,1.08,-.59,.40,'silicone',0x707174],
  [-2.77,1.26,-.79,.27,'glass',0xffffff],
  [-3.42,.07,-.45,.28,'silicone',0x636467],
  [-1.93,-1.22,-.40,.38,'glass',0xffffff],
  [-.66,-1.42,-.45,.33,'glass',0xffffff],
  [.29,-1.60,-.11,.34,'silicone',0x797a7d],
  [1.53,-1.24,-.48,.33,'silicone',0x242527],
  [2.72,1.36,-.90,.26,'glass',0xffffff],
  [3.48,.39,-.66,.26,'glass',0xffffff],
  [2.80,-1.35,-.71,.26,'glass',0xffffff],
  [-2.78,-1.63,-.91,.29,'silicone',0x4f5052],
  [.20,2.36,-1.00,.23,'glass',0xffffff],
  [-3.54,1.23,-1.10,.18,'glass',0xffffff],
  [1.95,-2.14,-.83,.31,'silicone',0x525356],
  [-.97,.24,-.91,.48,'silicone',0x68696c],
  [.70,.05,-.83,.44,'glass',0xffffff]
]
function createPieces(){
  const random=seedRandom()
  return layout.map(([x,y,z,r,finish,color]):Piece=>{
    const col=new THREE.Color(color).convertLinearToSRGB(),home=vec(x,y,z),q=new THREE.Quaternion()
    const mass=Math.max(.10,r*r*r*4.0*(finish==='glass'?1.3:1))
    return {kind:'orb',finish,color,rgb:[col.r,col.g,col.b],scale:r,radius:r,home,position:home.clone(),velocity:vec(),
      rotation:q,initial:q.clone(),spin:vec((random()-.5)*.16,(random()-.5)*.16,(random()-.5)*.16),
      proxies:[{local:vec(),world:vec(),radius:r}],invMass:1/mass,invInertia:1/(mass*r*r*.4),phase:random()*TAU}
  })
}

function createSound(shell:HTMLElement){
  const button=shell.querySelector<HTMLButtonElement>('[data-hero-sound]')
  let context:AudioContext|undefined,master:GainNode|undefined,enabled=false,last=-1
  const label=()=>{if(button){button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'Sound on':'Sound off'}}
  const toggle=async()=>{
    if(!button)return
    if(enabled){enabled=false;if(master&&context)master.gain.setTargetAtTime(0,context.currentTime,.04);label();return}
    try{
      if(!context){
        context=new AudioContext();master=context.createGain();master.gain.value=0
        const compressor=context.createDynamicsCompressor();compressor.threshold.value=-24;compressor.ratio.value=5
        master.connect(compressor);compressor.connect(context.destination)
      }
      await context.resume();enabled=true;master!.gain.setTargetAtTime(.38,context.currentTime,.06);label()
    }catch{enabled=false;label()}
  }
  button?.addEventListener('click',toggle)
  const impact:Impact=(a,b,energy)=>{
    if(!enabled||!context||!master||context.state!=='running')return
    const now=context.currentTime
    if(now-last<.055||energy<.36)return
    last=now
    const glass=a.finish==='glass'||b?.finish==='glass',r=Math.min(a.radius,b?.radius??a.radius)
    const fundamental=glass?420+720*(1-clamp(r,.15,.85)):95+90*(1-clamp(r,.15,.85))
    const amp=clamp(energy*.032,.012,.12),duration=glass?.25:.10
    const pan=context.createStereoPanner(),out=context.createGain();pan.pan.value=clamp(a.position.x/4,-.8,.8)
    out.gain.value=amp;out.connect(pan);pan.connect(master)
    const partials=glass?[[1,1],[2.76,.25],[5.12,.09]]:[[1,1],[1.54,.14]]
    for(const [ratio,level] of partials){
      const osc=context.createOscillator(),env=context.createGain()
      osc.type='sine';osc.frequency.setValueAtTime(fundamental*ratio,now);osc.frequency.exponentialRampToValueAtTime(fundamental*ratio*(glass?.995:.72),now+duration)
      env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(Math.max(.001,level),now+.004)
      env.gain.exponentialRampToValueAtTime(.0001,now+duration/Math.sqrt(ratio))
      osc.connect(env);env.connect(out);osc.start(now);osc.stop(now+duration+.02)
      osc.onended=()=>{osc.disconnect();env.disconnect()}
    }
    setTimeout(()=>{out.disconnect();pan.disconnect()},(duration+.12)*1000)
  }
  return {impact,dispose:()=>{button?.removeEventListener('click',toggle);enabled=false;label();void context?.close()}}
}
function updateProxies(p:Piece){for(const s of p.proxies)s.world.copy(s.local).applyQuaternion(p.rotation).add(p.position)}
function createPhysics(pieces:Piece[],onImpact:Impact){
  let interacting=false
  const normal=vec(),ra=vec(),rb=vec(),va=vec(),vb=vec(),rel=vec(),imp=vec(),tmp=vec(),torque=vec(),tangent=vec(),aCross=vec(),bCross=vec(),axis=vec()
  const dq=new THREE.Quaternion()
  function hit(a:Piece,b:Piece|null,pa:THREE.Vector3,pb:THREE.Vector3,min:number,cursorVelocity:THREE.Vector3|null){
    normal.copy(pb).sub(pa);const len=normal.length();if(len>=min||len<.00001)return
    normal.multiplyScalar(1/len)
    const penetration=min-len,invB=b?.invMass??0,sum=a.invMass+invB
    // Correct compound sphere overlap, followed by a restitution and angular impulse at the contact.
    const correction=Math.max(0,penetration-.014)*.36/sum
    a.position.addScaledVector(normal,-correction*a.invMass)
    for(const s of a.proxies)s.world.addScaledVector(normal,-correction*a.invMass)
    if(b){b.position.addScaledVector(normal,correction*invB);for(const s of b.proxies)s.world.addScaledVector(normal,correction*invB)}
    const contact=tmp.copy(pa).addScaledVector(normal,len*.48)
    ra.copy(contact).sub(a.position);rb.copy(contact).sub(b?.position??pb)
    va.crossVectors(a.spin,ra).add(a.velocity)
    if(b)vb.crossVectors(b.spin,rb).add(b.velocity);else vb.copy(cursorVelocity??vec())
    rel.copy(vb).sub(va);const vn=rel.dot(normal)
    if(vn>=0)return
    aCross.crossVectors(ra,normal);bCross.crossVectors(rb,normal)
    const denominator=sum+aCross.lengthSq()*a.invInertia+bCross.lengthSq()*(b?.invInertia??0)
    const j=-(1+(b ? .30 : .44))*vn/Math.max(.1,denominator)
    if(interacting&&-vn>.32)onImpact(a,b,clamp(-vn*.85,0,3.5))
    imp.copy(normal).multiplyScalar(j)
    tangent.copy(rel).addScaledVector(normal,-vn)
    if(tangent.lengthSq()>1e-7)imp.addScaledVector(tangent.normalize(),-Math.min(j*.27,rel.length()*.10))
    a.velocity.addScaledVector(imp,-a.invMass)
    torque.crossVectors(ra,imp);a.spin.addScaledVector(torque,-a.invInertia)
    if(b){b.velocity.addScaledVector(imp,b.invMass);torque.crossVectors(rb,imp);b.spin.addScaledVector(torque,b.invInertia)}
  }
  const attract=vec()
  return (dt:number,elapsed:number,scroll:number,cursor:THREE.Vector3|null,cursorVelocity:THREE.Vector3|null)=>{
    interacting=!!cursor
    for(const p of pieces){
      // A central spatial attractor plus a gentle home bias, not a fixed grid spring.
      attract.copy(p.home).multiplyScalar(.95+scroll*.07).sub(p.position).multiplyScalar(1.45)
      attract.addScaledVector(p.position,-.13)
      attract.y+=Math.sin(elapsed*.68+p.phase)*.25;attract.x+=Math.cos(elapsed*.53+p.phase)*.19
      p.velocity.addScaledVector(attract,dt).multiplyScalar(Math.exp(-dt*1.5))
      p.velocity.clampLength(0,8);p.position.addScaledVector(p.velocity,dt)
      p.spin.x+=Math.sin(p.phase+elapsed*.4)*dt*.055;p.spin.y+=Math.cos(p.phase+elapsed*.3)*dt*.06
      p.spin.multiplyScalar(Math.exp(-dt*.55)).clampLength(0,5)
      const speed=p.spin.length()
      if(speed>1e-5){axis.copy(p.spin).multiplyScalar(1/speed);dq.setFromAxisAngle(axis,speed*dt);p.rotation.premultiply(dq).normalize()}
    }
    for(let iteration=0;iteration<3;iteration++){
      for(const p of pieces)updateProxies(p)
      for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++){
        const a=pieces[i],b=pieces[j]
        const reach=a.radius+b.radius+.05
        if(a.position.distanceToSquared(b.position)>reach*reach)continue
        for(const sa of a.proxies)for(const sb of b.proxies)hit(a,b,sa.world,sb.world,sa.radius+sb.radius,null)
      }
      if(cursor)for(const p of pieces){
        if(p.position.distanceToSquared(cursor)>(p.radius+1.30)**2)continue
        for(const s of p.proxies)hit(p,null,s.world,cursor,s.radius+.86,cursorVelocity)
      }
    }
  }
}
function createMotion(art:HTMLElement,stage:HTMLElement,shell:HTMLElement,pieces:Piece[],draw:(scroll:number,time:number,camZ:number)=>void,size:()=>void,lowPower=false){
  const audio=createSound(shell)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let scroll=0,elapsed=0,last=0,frame=0,disposed=false,visible=true,accum=0,lastDraw=0
  const simulate=createPhysics(pieces,audio.impact)
  const cursor=vec(),cursorVelocity=vec(),target=vec(),previous=vec()
  let active=false,initialCursor=false,kick=0
  const cameraZ=()=>10.8/Math.min(1,art.clientWidth/Math.max(1,art.clientHeight)*.99)-(reduced.matches?0:scroll*.35)
  const pointer=(event:PointerEvent)=>{
    if(reduced.matches)return
    const r=art.getBoundingClientRect(),u=(event.clientX-r.left)/r.width*2-1,v=1-(event.clientY-r.top)/r.height*2
    if(Math.abs(u)>1.05||Math.abs(v)>1.05){reset();return}
    const halfH=(cameraZ()-1.05)*Math.tan(39*Math.PI/360)
    target.set(u*halfH*r.width/r.height,v*halfH,1.05)
    if(!active){cursor.copy(target);previous.copy(target);initialCursor=true}
    active=true;if(event.type==='pointerdown')kick=1
  }
  const reset=()=>{active=false;initialCursor=false;cursorVelocity.set(0,0,0);kick=0}
  const onScroll=()=>{
    scroll=clamp(-shell.getBoundingClientRect().top/Math.max(1,shell.offsetHeight-stage.offsetHeight),0,1)
    shell.style.setProperty('--hero-scroll',reduced.matches?'0':String(scroll))
  }
  // Let the contact solver settle the art-directed starting pose before revealing the canvas.
  for(let i=0;i<72;i++)simulate(1/90,0,0,null,null)
  const render=()=>draw(reduced.matches?0:scroll,reduced.matches?0:elapsed,cameraZ())
  const tick=(now:number)=>{
    if(disposed||!visible||document.hidden||reduced.matches){frame=0;return}
    const dt=last?Math.min(.045,(now-last)/1000):0;last=now;accum+=dt
    const step=1/90
    while(accum>=step){
      if(active){
        previous.copy(cursor);cursor.lerp(target,initialCursor?1:Math.min(1,step*21));initialCursor=false
        cursor.z=1.05-kick*.85;cursorVelocity.copy(cursor).sub(previous).multiplyScalar(1/step).clampLength(0,16)
      }
      elapsed+=step;simulate(step,elapsed,scroll,active?cursor:null,active?cursorVelocity:null)
      kick*=Math.exp(-step*6);accum-=step
    }
    if(!lowPower||now-lastDraw>=38){lastDraw=now;render()}frame=requestAnimationFrame(tick)
  }
  const toggle=()=>{
    if(frame)cancelAnimationFrame(frame);frame=0;last=0;accum=0
    if(reduced.matches){reset();for(const p of pieces){p.velocity.set(0,0,0);p.spin.set(0,0,0)}}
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
    disposed=true;audio.dispose();if(frame)cancelAnimationFrame(frame);ro.disconnect();observer.disconnect()
    stage.removeEventListener('pointermove',pointer);stage.removeEventListener('pointerdown',pointer);stage.removeEventListener('pointerleave',reset);stage.removeEventListener('pointercancel',reset)
    window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',toggle);reduced.removeEventListener('change',toggle)
  }
}

function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x08090a)
  const panels: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = []
  // Photographic softbox profile: a bright interior feathering into an unlit border.
  const c=document.createElement('canvas');c.width=128;c.height=128
  const ctx=c.getContext('2d')!,pixels=ctx.createImageData(128,128)
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const d=Math.min(x,y,127-x,127-y)/127,edge=clamp(d*16,0,1)
    const v=Math.round(255*(.82+.18*Math.sin(Math.PI*x/127)*Math.sin(Math.PI*y/127))*edge*edge*(3-2*edge))
    const i=(y*128+x)*4;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const diffuser=new THREE.CanvasTexture(c);diffuser.colorSpace=THREE.SRGBColorSpace
  const panel=(w:number,h:number,pos:[number,number,number],color:[number,number,number])=>{
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({
      color:new THREE.Color().setRGB(...color),map:diffuser,side:THREE.DoubleSide
    }))
    mesh.position.set(...pos);mesh.lookAt(0,0,0);studio.add(mesh);panels.push(mesh)
  }
  panel(7,5,[-4,5,4],[5.2,5.2,5.2]) // warm key
  panel(1.7,6.8,[5.2,1,3],[4.5,4.5,4.5]) // crisp vertical strip
  panel(5,.65,[0,-5,3],[2.4,2.45,2.6])
  panel(1.2,6,[-5,0,-2],[1.55,1.75,2.15])
  panel(3.8,2.5,[3,4,-5],[3.15,3.6,4])
  panel(2,2,[4,-2,-3],[.9,.9,.9])
  panel(5.2,3.6,[-2,1.5,-6],[2.6,2.6,2.6])
  panel(1.7,3.6,[2.4,-1.5,-5.5],[1.9,1.9,1.9])
  const pmrem=new THREE.PMREMGenerator(renderer)
  const target=pmrem.fromScene(studio,.015)
  for(const mesh of panels){mesh.geometry.dispose();mesh.material.dispose()}
  diffuser.dispose();pmrem.dispose();return target
}

function webgl(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor(0,0)
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap
  art.append(renderer.domElement)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.1,100)
  const environment=studioEnvironment(renderer);scene.environment=environment.texture
  const key=new THREE.DirectionalLight(0xffffff,2.6);key.position.set(-4.5,6,7);key.castShadow=true
  key.shadow.mapSize.set(1536,1536);key.shadow.camera.left=-5.5;key.shadow.camera.right=5.5;key.shadow.camera.top=4;key.shadow.camera.bottom=-4
  key.shadow.camera.near=.5;key.shadow.camera.far=20;key.shadow.bias=-.0003;key.shadow.normalBias=.018;key.shadow.radius=4
  scene.add(key)
  const fill=new THREE.DirectionalLight(0xf9f9f9,.45);fill.position.set(5,1,3);scene.add(fill)
  const rim=new THREE.DirectionalLight(0xffffff,1.05);rim.position.set(0,4,-5);scene.add(rim)
  scene.add(new THREE.HemisphereLight(0xe3e3e3,0x161616,.18))
  const pieces=createPieces(),sphere=new THREE.SphereGeometry(1,64,48),materials:THREE.MeshPhysicalMaterial[]=[]
  const meshes=pieces.map(piece=>{
    const glass=piece.finish==='glass'
    const material=new THREE.MeshPhysicalMaterial(glass?{
      color:0xffffff,metalness:0,roughness:.018,transmission:1,ior:1.49,thickness:2,attenuationColor:new THREE.Color(0xf5f5f5),
      attenuationDistance:12,envMapIntensity:1.35,clearcoat:0
    }:{
      color:piece.color,metalness:0,roughness:.86,envMapIntensity:.65,
      specularIntensity:.21,sheen:.09,sheenColor:new THREE.Color(0x6a6a6a),sheenRoughness:1
    })
    materials.push(material)
    const mesh=new THREE.Mesh(sphere,material);mesh.scale.setScalar(piece.radius)
    mesh.castShadow=!glass;mesh.receiveShadow=!glass;scene.add(mesh);return mesh
  })
  const size=()=>{const w=art.clientWidth,h=art.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}
  const draw=(progress:number,time:number,camZ:number)=>{
    camera.position.set(0,0,camZ);camera.lookAt(0,0,0)
    for(let i=0;i<meshes.length;i++){meshes[i].position.copy(pieces[i].position);meshes[i].quaternion.copy(pieces[i].rotation)}
    renderer.render(scene,camera)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  const lost=()=>{stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{stop();sphere.dispose();for(const m of materials)m.dispose();environment.dispose();key.shadow.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
}

// Analytic glass fallback: trace rays through the front and rear curved surfaces.
// This uses the same world positions and physical spheres as WebGL, including real
// Snell refraction, Fresnel reflection and intersection with neighbouring opaque balls.
type Softbox={nx:number;ny:number;nz:number;ux:number;uy:number;uz:number;vx:number;vy:number;vz:number;halfW:number;halfH:number;strength:number}
function softboxes(){
  const entries:[number,number,number,number,number,number][]=[
    [-4,5,4,7,5,3.6],[5.2,1,3,1.7,6.8,3.7],[0,-5,3,5,.65,1.8],[-5,0,-2,1.2,6,1.3],[3,4,-5,3.8,2.5,3.0],[4,-2,-3,2,2,.8],[-2,1.5,-6,5.2,3.6,2.6],[2.4,-1.5,-5.5,1.7,3.6,1.9]
  ]
  return entries.map(([x,y,z,w,h,strength]):Softbox=>{
    const normal=vec(x,y,z),len=normal.length();normal.normalize()
    const right=vec(0,1,0).cross(normal).normalize(),up=vec().crossVectors(normal,right)
    return {nx:normal.x,ny:normal.y,nz:normal.z,ux:right.x,uy:right.y,uz:right.z,vx:up.x,vy:up.y,vz:up.z,halfW:w/(len*2),halfH:h/(len*2),strength}
  })
}
function software(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return ()=>{}
  art.append(canvas)
  const pieces=createPieces(),panels=softboxes()
  const n=pieces.length,cx=new Float32Array(n),cy=new Float32Array(n),cz=new Float32Array(n),radius=new Float32Array(n),r2=new Float32Array(n),glass=new Uint8Array(n),base=new Float32Array(n)
  pieces.forEach((p,i)=>{radius[i]=p.radius;r2[i]=p.radius*p.radius;glass[i]=p.finish==='glass'?1:0;base[i]=p.rgb[0]*.30+p.rgb[1]*.59+p.rgb[2]*.11})
  let w=1,h=1,focal=1,image=ctx.createImageData(1,1),depth=new Float32Array(1),owner=new Int16Array(1),rayX=new Float32Array(1),rayY=new Float32Array(1),rayZ=new Float32Array(1)
  function size(){
    const cw=art.clientWidth,ch=art.clientHeight;if(!cw||!ch)return
    const ratio=Math.min(.9,Math.sqrt(530000/(cw*ch)))
    w=Math.max(1,Math.round(cw*ratio));h=Math.max(1,Math.round(ch*ratio));focal=h/(2*Math.tan(39*Math.PI/360))
    canvas.width=w;canvas.height=h;image=ctx.createImageData(w,h);depth=new Float32Array(w*h);owner=new Int16Array(w*h);rayX=new Float32Array(w*h);rayY=new Float32Array(w*h);rayZ=new Float32Array(w*h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,px=(x+.5-w*.5)/focal,py=(h*.5-y-.5)/focal,len=Math.hypot(px,py,1)
      rayX[i]=px/len;rayY[i]=py/len;rayZ[i]=-1/len
    }
  }
  function env(x:number,y:number,z:number){
    let light=.004+.007*Math.max(0,y)
    for(const p of panels){
      const dot=x*p.nx+y*p.ny+z*p.nz
      if(dot<=.05)continue
      const u=Math.abs(x*p.ux+y*p.uy+z*p.uz)/(dot*p.halfW),v=Math.abs(x*p.vx+y*p.vy+z*p.vz)/(dot*p.halfH)
      const t=clamp((1-Math.max(u,v))*8,0,1);light+=p.strength*t*t*(3-2*t)
    }
    return light
  }
  const display=(v:number)=>255*Math.sqrt(clamp(1-Math.exp(-Math.max(0,v)*1.1),0,1))
  function matte(i:number,nx:number,ny:number,nz:number,px:number,py:number,pz:number){
    const key=Math.max(0,-.40*nx+.68*ny+.61*nz),fill=Math.max(0,.66*nx+.12*ny+.74*nz),rim=Math.max(0,.18*nx+.57*ny-.80*nz)
    let ao=1
    for(let j=0;j<n;j++){if(j===i||glass[j])continue;const dx=cx[j]-px,dy=cy[j]-py,dz=cz[j]-pz,d2=dx*dx+dy*dy+dz*dz,reach=radius[j]+.7
      if(d2<reach*reach){const d=Math.sqrt(d2),dir=Math.max(0,(nx*dx+ny*dy+nz*dz)/Math.max(.001,d)),gap=Math.max(0,d-radius[j]);ao*=1-.31*dir*Math.exp(-gap*gap*8)}
    }
    return base[i]*base[i]*(.15+1.2*key+.32*fill+.52*rim)*Math.max(.34,ao)
  }
  function through(x:number,y:number,z:number,dx:number,dy:number,dz:number,exclude:number){
    let nearest=100,hit=-1
    for(let j=0;j<n;j++){
      if(j===exclude)continue
      const ox=x-cx[j],oy=y-cy[j],oz=z-cz[j],b=dx*ox+dy*oy+dz*oz,c=ox*ox+oy*oy+oz*oz-r2[j],disc=b*b-c
      if(disc<0)continue
      const t=-b-Math.sqrt(disc)
      if(t>.003&&t<nearest){nearest=t;hit=j}
    }
    if(hit<0)return env(dx,dy,dz)
    const px=x+dx*nearest,py=y+dy*nearest,pz=z+dz*nearest,inv=1/radius[hit]
    const nx=(px-cx[hit])*inv,ny=(py-cy[hit])*inv,nz=(pz-cz[hit])*inv
    if(!glass[hit])return matte(hit,nx,ny,nz,px,py,pz)
    // A secondary marble bends the ray again, creating layered lens reflections.
    const cos=clamp(-(dx*nx+dy*ny+dz*nz),0,1),f=.04+.96*Math.pow(1-cos,5),eta=1/1.49
    const k=Math.sqrt(Math.max(0,1-eta*eta*(1-cos*cos))),b=eta*cos-k
    const ix=dx*eta+b*nx,iy=dy*eta+b*ny,iz=dz*eta+b*nz,travel=-2*radius[hit]*(ix*nx+iy*ny+iz*nz)
    const ex=(px+ix*travel-cx[hit])/radius[hit],ey=(py+iy*travel-cy[hit])/radius[hit],ez=(pz+iz*travel-cz[hit])/radius[hit]
    const c2=clamp(ix*ex+iy*ey+iz*ez,0,1),q=1-1.49*1.49*(1-c2*c2),m=Math.sqrt(Math.max(0,q))-1.49*c2
    const rear=env(1.49*ix+m*ex,1.49*iy+m*ey,1.49*iz+m*ez)
    return env(dx+2*cos*nx,dy+2*cos*ny,dz+2*cos*nz)*f+rear*(1-f)*.90
  }
  function optical(i:number,px:number,py:number,pz:number,nx:number,ny:number,nz:number,dx:number,dy:number,dz:number){
    const cos=clamp(-(dx*nx+dy*ny+dz*nz),0,1),f=.039+.961*Math.pow(1-cos,5)
    const rx=dx+2*cos*nx,ry=dy+2*cos*ny,rz=dz+2*cos*nz
    const reflection=cos<.65?through(px+rx*.004,py+ry*.004,pz+rz*.004,rx,ry,rz,i):env(rx,ry,rz)
    const eta=1/1.49,k=Math.sqrt(Math.max(0,1-eta*eta*(1-cos*cos))),b=eta*cos-k
    const ix=dx*eta+b*nx,iy=dy*eta+b*ny,iz=dz*eta+b*nz
    const travel=-2*radius[i]*(ix*nx+iy*ny+iz*nz)
    const x2=px+ix*travel,y2=py+iy*travel,z2=pz+iz*travel
    const ex=(x2-cx[i])/radius[i],ey=(y2-cy[i])/radius[i],ez=(z2-cz[i])/radius[i]
    const outCos=clamp(ix*ex+iy*ey+iz*ez,0,1),q=1-1.49*1.49*(1-outCos*outCos)
    if(q<0)return reflection*.9+.05
    const m=Math.sqrt(q)-1.49*outCos
    const ox=1.49*ix+m*ex,oy=1.49*iy+m*ey,oz=1.49*iz+m*ez
    const exitF=.039+.961*Math.pow(1-Math.sqrt(q),5)
    const transmission=through(x2+ox*.004,y2+oy*.004,z2+oz*.004,ox,oy,oz,i)
    return reflection*f+transmission*(1-f)*(1-exitF)*.94+reflection*exitF*.19
  }
  function draw(progress:number,time:number,camZ:number){
    const data=image.data;data.fill(0);owner.fill(-1);depth.fill(Infinity)
    // Build a nearest-hit buffer only over each projected sphere's footprint.
    for(let i=0;i<n;i++){
      const p=pieces[i],x=p.position.x,y=p.position.y,z=p.position.z,r=radius[i];cx[i]=x;cy[i]=y;cz[i]=z
      const dist=camZ-z,px=w*.5+x*focal/dist,py=h*.5-y*focal/dist,screenR=focal*r/(dist-r)*1.12
      const minX=Math.max(0,Math.floor(px-screenR)),maxX=Math.min(w-1,Math.ceil(px+screenR)),minY=Math.max(0,Math.floor(py-screenR)),maxY=Math.min(h-1,Math.ceil(py+screenR))
      const wx=-x,wy=-y,wz=dist,c=wx*wx+wy*wy+wz*wz-r*r
      for(let yPix=minY;yPix<=maxY;yPix++)for(let k=yPix*w+minX;k<=yPix*w+maxX;k++){
        const b=rayX[k]*wx+rayY[k]*wy+rayZ[k]*wz,disc=b*b-c;if(disc<0)continue
        const t=-b-Math.sqrt(disc);if(t>0&&t<depth[k]){depth[k]=t;owner[k]=i}
      }
    }
    for(let k=0;k<owner.length;k++){
      const i=owner[k];if(i<0)continue
      const d=depth[k],dx=rayX[k],dy=rayY[k],dz=rayZ[k],px=dx*d,py=dy*d,pz=camZ+dz*d,inv=1/radius[i]
      const nx=(px-cx[i])*inv,ny=(py-cy[i])*inv,nz=(pz-cz[i])*inv
      let l=glass[i]?optical(i,px,py,pz,nx,ny,nz,dx,dy,dz):matte(i,nx,ny,nz,px,py,pz)
      if(!glass[i]){
        // Fine, low-contrast mineral micrograin on the matte material.
        let seed=Math.imul(Math.floor(nx*210),73856093)^Math.imul(Math.floor(ny*210),19349663)^Math.imul(Math.floor(nz*210),83492791)
        seed=Math.imul(seed^(seed>>>15),2246822519);l*=.965+(((seed>>>17)&255)/255)*.07
      }
      const tone=display(l),j=k*4;data[j]=tone;data[j+1]=tone;data[j+2]=tone;data[j+3]=255
    }
    ctx.putImageData(image,0,0)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size,true)
  art.dataset.ready='';art.dataset.engine='canvas2d'
  return ()=>{stop();canvas.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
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
    art.querySelectorAll('canvas').forEach(canvas=>canvas.remove())
    try{cleanup=software(shell,stage,art)}catch(fallbackError){console.warn('Using static fallback.',fallbackError)}
  }
}
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',unmount)

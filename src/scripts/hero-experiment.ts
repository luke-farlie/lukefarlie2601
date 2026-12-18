import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Original studio sculpture: a family of distinct tactile objects, not repeated logos.
type Kind='ripple'|'ribbon'|'flute'|'glass'|'pebble'|'orb'|'blob'|'chrome'|'cube'|'spool'|'knot'
type Finish='silicone'|'ceramic'|'glass'|'metal'|'wood'
type RGB=[number,number,number]
type Proxy={local:THREE.Vector3;world:THREE.Vector3;radius:number}
type Piece={
  kind:Kind;finish:Finish;color:number;rgb:RGB;scale:number;radius:number
  home:THREE.Vector3;position:THREE.Vector3;velocity:THREE.Vector3
  rotation:THREE.Quaternion;initial:THREE.Quaternion;spin:THREE.Vector3
  proxies:Proxy[];invMass:number;invInertia:number;phase:number
}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const TAU=Math.PI*2
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
function seedRandom(seed=637){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function parametric(uSteps:number,vSteps:number,point:(u:number,v:number)=>[number,number,number]){
  const positions:number[]=[],indices:number[]=[]
  for(let i=0;i<=uSteps;i++)for(let j=0;j<=vSteps;j++)positions.push(...point(i/uSteps*TAU,j/vSteps*TAU))
  for(let i=0;i<uSteps;i++)for(let j=0;j<vSteps;j++){
    const a=i*(vSteps+1)+j,b=a+vSteps+1
    indices.push(a,a+1,b,b,a+1,b+1)
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals()
  // Weld the calculated normal at duplicated UV seams, keeping the tube smooth.
  const n=g.getAttribute('normal'),v=vec(),w=vec()
  const blend=(a:number,b:number)=>{v.fromBufferAttribute(n,a);w.fromBufferAttribute(n,b);v.add(w).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}
  for(let j=0;j<=vSteps;j++)blend(j,uSteps*(vSteps+1)+j)
  for(let i=0;i<=uSteps;i++)blend(i*(vSteps+1),i*(vSteps+1)+vSteps)
  return g
}
function loopPoint(kind:Kind,u:number){
  if(kind==='ripple'){
    const r=.87+.11*Math.cos(u*5+.4)+.042*Math.sin(u*2)
    return vec(r*Math.cos(u),r*Math.sin(u),.12*Math.sin(u*3+.6))
  }
  if(kind==='chrome')return vec(.92*Math.cos(u),.67*Math.sin(u),.16*Math.sin(u*2))
  if(kind==='knot')return vec(.72*Math.cos(u)*(1+.24*Math.sin(u*2)),.81*Math.sin(u),.34*Math.sin(u*2+.6))
  return vec(.88*Math.cos(u),.78*Math.sin(u),.12*Math.sin(u*2))
}
function sweptLoop(kind:Kind,quality:'high'|'low'){
  const v=vec(),t=vec(),binormal=vec(),normal=vec(),p=vec()
  return parametric(quality==='high'?112:72,quality==='high'?32:24,(u,a)=>{
    p.copy(loopPoint(kind,u));t.copy(loopPoint(kind,u+.003)).sub(loopPoint(kind,u-.003)).normalize()
    normal.set(p.x,p.y,0).normalize();binormal.crossVectors(t,normal).normalize()
    normal.crossVectors(binormal,t).normalize()
    const minor=kind==='ripple'?.323+.043*Math.cos(u*5+.4):kind==='chrome'?.13:kind==='knot'?.26:.25
    // The ceramic ripple is fuller in the radial plane; the chrome loop has an oval section.
    v.copy(p).addScaledVector(normal,Math.cos(a)*minor).addScaledVector(binormal,Math.sin(a)*minor*(kind==='chrome'?.76:1.12))
    return [v.x,v.y,v.z]
  })
}
function model(kind:Kind,quality:'high'|'low'){
  const high=quality==='high',s=high?64:38
  if(kind==='ripple'||kind==='chrome'||kind==='knot')return sweptLoop(kind,quality)
  if(kind==='ribbon'){
    const g=new RoundedBoxGeometry(1.42,2.55,.43,high?8:3,.20),p=g.getAttribute('position'),n=g.getAttribute('normal')
    // A broad, folded, sculptural ribbon with rounded edges rather than a flat slab.
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=y*.48
      p.setXYZ(i,x*Math.cos(a)+z*Math.sin(a)+.12*Math.sin(y*2),y,-x*Math.sin(a)+z*Math.cos(a)+.35*Math.cos(y*1.8))
      const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
      const q=vec(nx*Math.cos(a)+nz*Math.sin(a),ny+.13*x,-nx*Math.sin(a)+nz*Math.cos(a)).normalize()
      n.setXYZ(i,q.x,q.y,q.z)
    }
    g.computeBoundingSphere();return g
  }
  if(kind==='glass')return new RoundedBoxGeometry(.61,2.48,.68,high?5:2,.075)
  if(kind==='cube')return new RoundedBoxGeometry(1.26,1.26,1.26,high?8:3,.22)
  if(kind==='flute'||kind==='spool'){
    const profile:THREE.Vector2[]=[]
    const length=kind==='flute'?1.92:1.90
    const ringCount=high?42:21
    for(let i=0;i<=ringCount;i++){
      const t=i/ringCount,y=(t-.5)*length
      const rim=kind==='flute' ? .52 : .54+.15*Math.pow(Math.abs(t-.5)*2,4)
      const bevel=Math.min(1,Math.sqrt(Math.max(0,1-Math.pow(Math.max(0,Math.abs(t-.5)-.38)/.12,2))))
      profile.push(new THREE.Vector2(rim*bevel,y))
    }
    const g=new THREE.LatheGeometry(profile,s*2),p=g.getAttribute('position')
    if(kind==='flute')for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const corrugation=1+.13*Math.cos(Math.atan2(z,x)*11)
      p.setXYZ(i,x*corrugation,y,z*corrugation)
    }
    g.computeVertexNormals();return g
  }
  const g=new THREE.SphereGeometry(1,s,high?44:30),p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(kind==='blob'){
      // A single smooth, irregular puff, not intersecting primitive balls.
      const r=.78+.11*Math.cos(x*8+y*4)*Math.sin(z*6+y*4)+.08*Math.sin(y*11+x*2)
      x*=r;y*=r;z*=r
    }else if(kind==='pebble'){x*=.92;y*=.56;z*=.70}
    else{x*=.66;y*=.66;z*=.66}
    p.setXYZ(i,x,y,z)
  }
  g.computeVertexNormals();return g
}
function proxyLayout(kind:Kind):[THREE.Vector3,number][]{
  if(kind==='ripple'||kind==='knot'||kind==='chrome'){
    const count=kind==='chrome'?8:9,r=kind==='ripple'?.36:kind==='chrome'?.16:.28
    return Array.from({length:count},(_,i)=>[loopPoint(kind,TAU*i/count),r])
  }
  if(kind==='ribbon')return [-.86,0,.86].flatMap(y=>[-.38,.38].map(x=>[vec(x,y,.35*Math.cos(y*1.8)),.44] as [THREE.Vector3,number]))
  if(kind==='glass')return [-.88,-.44,0,.44,.88].map(y=>[vec(0,y,0),.34])
  if(kind==='flute'||kind==='spool')return [-.52,0,.52].map(y=>[vec(0,y,0),kind==='spool'?.60:.54])
  if(kind==='pebble')return [-.35,.35].map(x=>[vec(x,0,0),.57])
  if(kind==='cube')return [ [vec(),.74] ]
  if(kind==='blob')return [ [vec(),.83] ]
  return [ [vec(),.66] ]
}
const design:{
  kind:Kind;finish:Finish;color:number;pos:[number,number,number];rot:[number,number,number];size:number
}[]=[
  // The large five-lobed obsidian ring is the focal form; every other object has a different silhouette or material.
  {kind:'ripple',finish:'silicone',color:0x26272a,pos:[.15,.18,1.48],rot:[.24,-.23,-.30],size:1.12},
  {kind:'ribbon',finish:'ceramic',color:0x44464a,pos:[.30,1.75,-.77],rot:[.45,-.51,-.54],size:1.02},
  {kind:'flute',finish:'ceramic',color:0x303236,pos:[-1.6,.92,-.27],rot:[.43,-.31,-.74],size:1.00},
  {kind:'glass',finish:'glass',color:0x26282b,pos:[1.50,1.32,.37],rot:[.22,.15,.67],size:.96},
  {kind:'cube',finish:'silicone',color:0x191b1e,pos:[-1.16,1.94,.16],rot:[.44,-.38,.26],size:.79},
  {kind:'spool',finish:'wood',color:0x353433,pos:[.15,-1.51,-.45],rot:[1.08,.19,-.45],size:1.14},
  {kind:'blob',finish:'silicone',color:0x3b3d40,pos:[1.26,-1.44,.45],rot:[.14,.51,.98],size:1.15},
  {kind:'orb',finish:'ceramic',color:0x151619,pos:[-1.33,-1.30,.95],rot:[0,0,0],size:.98},
  {kind:'chrome',finish:'metal',color:0x505156,pos:[-.31,.92,2.05],rot:[.86,-.33,-.70],size:1.23},
  {kind:'pebble',finish:'ceramic',color:0x515255,pos:[-1.86,-.12,-.2],rot:[.24,.17,.65],size:.91},
  {kind:'knot',finish:'silicone',color:0x27292c,pos:[1.64,.06,-.46],rot:[.93,.46,.60],size:.92},
  {kind:'cube',finish:'ceramic',color:0x1f2023,pos:[.95,2.0,-.86],rot:[.55,.70,.41],size:.71},
  {kind:'orb',finish:'metal',color:0x35373b,pos:[-.44,-2.09,.91],rot:[0,0,0],size:.62}
]
function createPieces(){
  const random=seedRandom()
  return design.map((d,i):Piece=>{
    const col=new THREE.Color(d.color).convertLinearToSRGB(),home=vec(...d.pos),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(...d.rot))
    const proxies=proxyLayout(d.kind).map(([local,radius])=>({local:local.multiplyScalar(d.size),world:vec(),radius:radius*d.size}))
    const radius=Math.max(...proxies.map(p=>p.local.length()+p.radius))
    const mass=(.7+Math.pow(d.size,3))*(d.finish==='metal'?1.55:d.finish==='glass'?1.2:1)
    return {kind:d.kind,finish:d.finish,color:d.color,rgb:[col.r,col.g,col.b],scale:d.size,radius,home,position:home.clone(),velocity:vec(),
      rotation:q,initial:q.clone(),spin:vec((random()-.5)*.15,(random()-.5)*.16,(random()-.5)*.14),proxies,invMass:1/mass,
      invInertia:1/(mass*Math.max(.20,radius*radius*.55)),phase:random()*TAU}
  })
}
function updateProxies(p:Piece){for(const s of p.proxies)s.world.copy(s.local).applyQuaternion(p.rotation).add(p.position)}
function createPhysics(pieces:Piece[]){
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
    const j=-(1+(b ? .20 : .36))*vn/Math.max(.1,denominator)
    imp.copy(normal).multiplyScalar(j)
    tangent.copy(rel).addScaledVector(normal,-vn)
    if(tangent.lengthSq()>1e-7)imp.addScaledVector(tangent.normalize(),-Math.min(j*.27,rel.length()*.10))
    a.velocity.addScaledVector(imp,-a.invMass)
    torque.crossVectors(ra,imp);a.spin.addScaledVector(torque,-a.invInertia)
    if(b){b.velocity.addScaledVector(imp,b.invMass);torque.crossVectors(rb,imp);b.spin.addScaledVector(torque,b.invInertia)}
  }
  const attract=vec()
  return (dt:number,elapsed:number,scroll:number,cursor:THREE.Vector3|null,cursorVelocity:THREE.Vector3|null)=>{
    for(const p of pieces){
      // A central spatial attractor plus a gentle home bias, not a fixed grid spring.
      attract.copy(p.home).multiplyScalar(.72+scroll*.07).sub(p.position).multiplyScalar(1.65)
      attract.addScaledVector(p.position,-.42)
      attract.y+=Math.sin(elapsed*.68+p.phase)*.18;attract.x+=Math.cos(elapsed*.53+p.phase)*.12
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
        for(const s of p.proxies)hit(p,null,s.world,cursor,s.radius+1.04,cursorVelocity)
      }
    }
  }
}
function createMotion(art:HTMLElement,stage:HTMLElement,shell:HTMLElement,pieces:Piece[],draw:(scroll:number,time:number,camZ:number)=>void,size:()=>void,lowPower=false){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let scroll=0,elapsed=0,last=0,frame=0,disposed=false,visible=true,accum=0,lastDraw=0
  const simulate=createPhysics(pieces)
  const cursor=vec(),cursorVelocity=vec(),target=vec(),previous=vec()
  let active=false,initialCursor=false,kick=0
  const cameraZ=()=>10.7/Math.min(1,art.clientWidth/Math.max(1,art.clientHeight)*.99)-(reduced.matches?0:scroll*.35)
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
    disposed=true;if(frame)cancelAnimationFrame(frame);ro.disconnect();observer.disconnect()
    stage.removeEventListener('pointermove',pointer);stage.removeEventListener('pointerdown',pointer);stage.removeEventListener('pointerleave',reset);stage.removeEventListener('pointercancel',reset)
    window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',toggle);reduced.removeEventListener('change',toggle)
  }
}

function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x191a1c)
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
  panel(7,5,[-4,5,4],[5.2,5.15,5.1]) // warm key
  panel(1.7,6.8,[5.2,1,3],[4.1,4.2,4.3]) // crisp vertical strip
  panel(5,.65,[0,-5,3],[2.4,2.45,2.6])
  panel(1.2,6,[-5,0,-2],[1.55,1.75,2.15])
  panel(3.8,2.5,[3,4,-5],[3.15,3.6,4])
  panel(2,2,[4,-2,-3],[.9,.77,.68])
  const pmrem=new THREE.PMREMGenerator(renderer)
  const target=pmrem.fromScene(studio,.015)
  for(const mesh of panels){mesh.geometry.dispose();mesh.material.dispose()}
  diffuser.dispose();pmrem.dispose();return target
}

function materialFor(piece:Piece){
  const base={color:piece.color,envMapIntensity:1.05}
  switch(piece.finish){
    case 'glass':return new THREE.MeshPhysicalMaterial({...base,color:0xb8b9bb,metalness:0,roughness:.055,transmission:1,thickness:.85,ior:1.49,attenuationColor:new THREE.Color(0x383a3d),attenuationDistance:.95,clearcoat:.48,clearcoatRoughness:.04,envMapIntensity:1.3})
    case 'metal':return new THREE.MeshPhysicalMaterial({...base,metalness:1,roughness:piece.kind==='chrome'?.105:.26,clearcoat:piece.kind==='chrome'?.36:.06,clearcoatRoughness:.105,envMapIntensity:1.40})
    case 'wood':return new THREE.MeshPhysicalMaterial({...base,roughness:.52,metalness:0,clearcoat:.09,clearcoatRoughness:.44})
    case 'ceramic':return new THREE.MeshPhysicalMaterial({...base,metalness:0,roughness:piece.kind==='orb'?.20:piece.kind==='pebble'?.29:.39,clearcoat:piece.kind==='orb'?.63:piece.kind==='pebble'?.36:.17,clearcoatRoughness:.23,envMapIntensity:.94})
    default:return new THREE.MeshPhysicalMaterial({...base,metalness:0,roughness:.64,clearcoat:.025,clearcoatRoughness:.58,sheen:.13,sheenColor:new THREE.Color(piece.color),sheenRoughness:.77,envMapIntensity:.86})
  }
}

// Material texture is sampled in local object space, so it sticks to each surface
// during motion and wraps naturally around the curved and parametric geometry.
const noiseGLSL = [
  'float materialHash(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}',
  'float materialNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
  'return mix(mix(mix(materialHash(i),materialHash(i+vec3(1,0,0)),f.x),mix(materialHash(i+vec3(0,1,0)),materialHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(materialHash(i+vec3(0,0,1)),materialHash(i+vec3(1,0,1)),f.x),mix(materialHash(i+vec3(0,1,1)),materialHash(i+vec3(1,1,1)),f.x),f.y),f.z);}'
].join('\n')
function surfaceGLSL(piece:Piece){
  if(piece.finish==='wood')return [
    'vec3 lp=vTextureLocal;',
    'float warp=materialNoise(lp*vec3(3.0,0.38,3.0));',
    'vec2 crossSection=lp.xz+vec2(0.45,0.18)+vec2(warp-0.5,warp*0.35)*0.095;',
    'float phase=length(crossSection)*72.0+materialNoise(lp*vec3(16.0,0.5,16.0))*3.0;',
    'float ring=0.5+0.5*sin(phase);',
    'float pores=materialNoise(lp*vec3(125.0,4.0,125.0));',
    'float darkLine=pow(ring,12.0)*0.31+pow(pores,6.0)*0.14;',
    'float field=materialNoise(lp*vec3(8.0,0.9,7.0));',
    'diffuseColor.rgb *= vec3(0.96,0.96,0.95)*(0.86+field*0.36-darkLine);',
    'float surfaceRoughness=0.08*(pores-0.5)+darkLine*0.16; float surfaceHeight=0.0015*(ring-0.5)+0.0010*(pores-0.5);'
  ].join('\n')
  if(piece.finish==='metal')return [
    'vec3 lp=vTextureLocal;',
    // Fine machining / brushing follows the surface instead of using a flat gray metal.
    'float brush=materialNoise(lp*vec3(180.0,9.0,180.0));',
    'float surfaceRoughness=(brush-0.5)*'+(piece.kind==='chrome'?'0.055':'0.23')+';',
    'float surfaceHeight=(brush-0.5)*'+(piece.kind==='chrome'?'0.00010':'0.00045')+';'
  ].join('\n')
  if(piece.finish==='glass')return 'float surfaceRoughness=0.0;float surfaceHeight=0.0;'
  if(piece.finish==='ceramic')return [
    'vec3 lp=vTextureLocal;',
    'float cloud=materialNoise(lp*7.0);',
    'float grit=materialNoise(lp*128.0);',
    'float speck=pow(grit,12.0);',
    'float grainFade=1.0-smoothstep(0.45,1.5,length(fwidth(lp*128.0)));',
    'diffuseColor.rgb *= (0.94+0.12*cloud)*(1.0-0.21*speck*grainFade);',
    'float surfaceRoughness=(cloud-0.5)*0.13+(grit-0.5)*0.12*grainFade;',
    'float surfaceHeight=(grit-0.5)*0.0011*grainFade+speck*0.0006;'
  ].join('\n')
  return [
    'vec3 lp=vTextureLocal;',
    'float cloud=materialNoise(lp*6.0);',
    'float micro=materialNoise(lp*105.0);',
    'float fine=materialNoise(lp*195.0);',
    'float grainFade=1.0-smoothstep(0.5,1.75,length(fwidth(lp*105.0)));',
    'diffuseColor.rgb *= (0.965+cloud*0.07)*(0.971+(micro-0.35)*0.08*grainFade);',
    'float surfaceRoughness=(micro-0.5)*0.13*grainFade+(cloud-0.5)*0.07;',
    'float surfaceHeight=(micro-0.5)*0.0017*grainFade+(fine-0.5)*0.00035*grainFade;'
  ].join('\n')
}
function contactAO(material:THREE.MeshPhysicalMaterial,count:number,piece:Piece){
  const uniform={value:Array.from({length:count},()=>new THREE.Vector4())}
  material.onBeforeCompile=shader=>{
    shader.uniforms.uOccluders=uniform
    shader.vertexShader='varying vec3 vAOPosition; varying vec3 vTextureLocal;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vAOPosition=(modelMatrix*vec4(transformed,1.0)).xyz;vTextureLocal=transformed;')
    shader.fragmentShader='varying vec3 vAOPosition; varying vec3 vTextureLocal;\nuniform vec4 uOccluders['+count+'];\n'+noiseGLSL+'\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+surfaceGLSL(piece))
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+surfaceRoughness,0.025,1.0);')
    if(piece.finish!=='glass'){
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+
        // Perturb the interpolated surface normal with derivative-based micro relief.
        'vec3 surfX=dFdx(-vViewPosition),surfY=dFdy(-vViewPosition);vec3 mR1=cross(surfY,normal),mR2=cross(normal,surfX);float mDet=dot(surfX,mR1);vec3 mGrad=sign(mDet)*(dFdx(surfaceHeight)*mR1+dFdy(surfaceHeight)*mR2);normal=normalize(max(abs(mDet),0.0000001)*normal-mGrad);')
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+
      'float contact=1.0;vec3 wn=inverseTransformDirection(normal,viewMatrix);\n'+
      'for(int i=0;i<'+count+';i++){vec4 s=uOccluders[i];if(s.w>0.0){vec3 delta=s.xyz-vAOPosition;float d=length(delta);float gap=max(0.0,d-s.w);float dir=max(0.0,dot(wn,delta/max(d,0.01)));float weight=exp(-gap*gap*3.2)*dir;contact*=1.0-0.36*weight;}}\n'+
      'reflectedLight.indirectDiffuse *= max(0.34,contact);reflectedLight.indirectSpecular *= max(0.58,contact);')
  }
  material.customProgramCacheKey=()=> 'studio-material-v3-'+piece.finish+'-'+piece.kind+'-'+count
  return uniform.value
}
function webgl(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor(0,0)
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap
  art.append(renderer.domElement)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.1,100)
  const env=studioEnvironment(renderer);scene.environment=env.texture
  const key=new THREE.DirectionalLight(0xf9f9f8,2.65);key.position.set(-4.5,6,7);key.castShadow=true
  key.shadow.mapSize.set(1536,1536);key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=5;key.shadow.camera.bottom=-5
  key.shadow.camera.near=.5;key.shadow.camera.far=18;key.shadow.bias=-.0003;key.shadow.normalBias=.025;key.shadow.radius=4
  scene.add(key)
  const fill=new THREE.DirectionalLight(0xf1f2f3,.50);fill.position.set(5,1,2);scene.add(fill)
  const rim=new THREE.DirectionalLight(0xe8eaed,1.15);rim.position.set(0,4,-5);scene.add(rim)
  scene.add(new THREE.HemisphereLight(0xe7e8e9,0x343435,.20))
  const pieces=createPieces(),geometries=new Map<Kind,THREE.BufferGeometry>()
  const materials:THREE.MeshPhysicalMaterial[]=[],occluders:THREE.Vector4[][]=[]
  const meshes=pieces.map(piece=>{
    let geometry=geometries.get(piece.kind)
    if(!geometry){geometry=model(piece.kind,'high');geometries.set(piece.kind,geometry)}
    const material=materialFor(piece);materials.push(material);occluders.push(contactAO(material,pieces.length,piece))
    const mesh=new THREE.Mesh(geometry,material);mesh.scale.setScalar(piece.scale)
    mesh.castShadow=piece.finish!=='glass';mesh.receiveShadow=piece.finish!=='glass';scene.add(mesh);return mesh
  })
  const size=()=>{
    const w=art.clientWidth,h=art.clientHeight;if(!w||!h)return
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)
  }
  const draw=(progress:number,time:number,camZ:number)=>{
    camera.position.set(0,0,camZ);camera.lookAt(0,0,0)
    meshes.forEach((mesh,i)=>{
      mesh.position.copy(pieces[i].position);mesh.quaternion.copy(pieces[i].rotation)
      for(let j=0;j<pieces.length;j++){
        const p=pieces[j];occluders[i][j].set(p.position.x,p.position.y,p.position.z,i===j||p.finish==='glass'?0:p.radius*.72)
      }
    })
    renderer.render(scene,camera)
  }
  renderer.debug.checkShaderErrors=true
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  let stopped=false
  const lost=()=>{if(stopped)return;stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{
    stopped=true;stop();for(const g of geometries.values())g.dispose();for(const m of materials)m.dispose();env.dispose();key.shadow.dispose()
    renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove()
    art.removeAttribute('data-ready');art.removeAttribute('data-engine')
  }
}
function software(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true})
  if(!ctx)return ()=>{}
  art.append(canvas)
  const pieces=createPieces(),geometries=new Map<Kind,THREE.BufferGeometry>()
  type Body={piece:Piece;geometry:THREE.BufferGeometry;matrix:THREE.Matrix4;sx:Float32Array;sy:Float32Array;depth:Float32Array;red:Float32Array;green:Float32Array;blue:Float32Array;alpha:Float32Array;lx:Float32Array;ly:Float32Array;lz:Float32Array}
  const bodies:Body[]=pieces.map(piece=>{
    let geometry=geometries.get(piece.kind)
    if(!geometry){geometry=model(piece.kind,'low');geometries.set(piece.kind,geometry)}
    const count=geometry.getAttribute('position').count,arr=()=>new Float32Array(count)
    return {piece,geometry,matrix:new THREE.Matrix4(),sx:arr(),sy:arr(),depth:arr(),red:arr(),green:arr(),blue:arr(),alpha:arr(),lx:arr(),ly:arr(),lz:arr()}
  })
  const p=vec(),n=vec(),v=vec(),local=vec()
  let w=1,h=1,buffer=ctx.createImageData(1,1),zbuffer=new Float32Array(1)
  const soft=(value:number,c:number,r:number)=>Math.exp(-Math.pow((value-c)/r,4))
  function size(){
    const cw=art.clientWidth,ch=art.clientHeight;if(!cw||!ch)return
    // A bounded pixel budget with smooth vertex-lit triangles and a depth buffer.
    const ratio=Math.min(1,Math.sqrt(710000/(cw*ch)))
    w=Math.max(1,Math.round(cw*ratio));h=Math.max(1,Math.round(ch*ratio))
    canvas.width=w;canvas.height=h;buffer=ctx.createImageData(w,h);zbuffer=new Float32Array(w*h)
  }
  function prepare(body:Body,camZ:number){
    const {piece,geometry,matrix,sx,sy,depth,red,green,blue,alpha,lx,ly,lz}=body
    const focal=h/(2*Math.tan(39*Math.PI/360)),ox=w*.5,oy=h*.5
    matrix.makeRotationFromQuaternion(piece.rotation)
    const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal')
    for(let i=0;i<pos.count;i++){
      local.fromBufferAttribute(pos,i);lx[i]=local.x;ly[i]=local.y;lz[i]=local.z
      p.copy(local).multiplyScalar(piece.scale).applyMatrix4(matrix).add(piece.position)
      n.fromBufferAttribute(normal,i).transformDirection(matrix)
      v.set(-p.x,-p.y,camZ-p.z).normalize()
      const inverse=1/Math.max(.2,camZ-p.z)
      depth[i]=inverse;sx[i]=ox+p.x*focal*inverse;sy[i]=oy-p.y*focal*inverse
      const facing=clamp(n.dot(v),0,1),N=n.x,M=n.y,L=n.z
      const lit=clamp(N*-.42+M*.71+L*.56,0,1),fill=clamp(N*.64+M*.12+L*.60,0,1)
      const rim=clamp(N*.12+M*.60-L*.78,0,1)
      const rx=2*facing*N-v.x,ry=2*facing*M-v.y,rz=2*facing*L-v.z
      const gloss=piece.finish==='metal'?1:piece.finish==='glass'?.92:piece.finish==='ceramic'?(piece.kind==='orb'?.62:.32):.07
      const keyBox=soft(rx,-.47,.47)*soft(ry,.56,.35),strip=soft(rx,.76,.12)*soft(ry,.1,.80),under=soft(ry,-.65,.11)*soft(rz,.45,.92)
      const spec=clamp((keyBox*.81+strip*.90+under*.52+Math.pow(1-facing,3)*.21)*gloss,0,1)
      let ao=1
      for(const other of pieces){
        if(other===piece||other.finish==='glass')continue
        const dx=other.position.x-p.x,dy=other.position.y-p.y,dz=other.position.z-p.z,d=Math.hypot(dx,dy,dz)
        if(d<other.radius+1.2){
          const gap=Math.max(0,d-other.radius*.72),direct=Math.max(0,(N*dx+M*dy+L*dz)/(d||1))
          ao*=1-.40*Math.exp(-gap*gap*3.0)*direct
        }
      }
      const brightness=(.25+lit*.71+fill*.15+rim*.17)*Math.max(.40,ao)
      const metal=piece.finish==='metal',glass=piece.finish==='glass'
      // Chrome reflects dark studio walls and high-contrast softboxes, not gray diffuse light.
      const reflect=clamp(.13+.12*Math.max(0,ry)+spec*.90+under*.17,0,1)*Math.max(.65,Math.sqrt(ao))
      const ch=(col:number)=>clamp(metal?reflect*(.62+.38*col):col*brightness+spec*(1-col*.22),0,1)*255
      red[i]=ch(piece.rgb[0]);green[i]=ch(piece.rgb[1]);blue[i]=ch(piece.rgb[2])
      if(glass){red[i]=Math.min(255,38+spec*205);green[i]=Math.min(255,40+spec*205);blue[i]=Math.min(255,43+spec*205)}
      alpha[i]=glass?clamp(.32+Math.pow(1-facing,2)*.52+spec*.64,.32,.96):1
    }
  }
  function drawBody(body:Body,glass=false){
    const {piece,geometry,sx,sy,depth,red,green,blue,alpha,lx,ly,lz}=body
    const wood=piece.finish==='wood',metal=piece.finish==='metal',ceramic=piece.finish==='ceramic'
    const index=geometry.getIndex(),length=index?index.count:geometry.getAttribute('position').count,data=buffer.data
    for(let i=0;i<length;i+=3){
      const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2
      const ax=sx[a],ay=sy[a],bx=sx[b],by=sy[b],cx=sx[c],cy=sy[c]
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if(area>=-.001)continue
      const invArea=1/area
      const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)))
      const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxY=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)))
      if(minX>maxX||minY>maxY)continue
      // Incremental barycentric interpolation across the triangle.
      const dA=(by-cy)*invArea,dB=(cy-ay)*invArea
      for(let y=minY;y<=maxY;y++){
        let u=((bx-(minX+.5))*(cy-(y+.5))-(by-(y+.5))*(cx-(minX+.5)))*invArea
        let v=((cx-(minX+.5))*(ay-(y+.5))-(cy-(y+.5))*(ax-(minX+.5)))*invArea
        let px=y*w+minX
        for(let x=minX;x<=maxX;x++,px++,u+=dA,v+=dB){
          const t=1-u-v;if(u<-.0005||v<-.0005||t<-.0005)continue
          const z=u*depth[a]+v*depth[b]+t*depth[c]
          if(z<=zbuffer[px])continue
          zbuffer[px]=z
          const k=px*4,r=u*red[a]+v*red[b]+t*red[c],g=u*green[a]+v*green[b]+t*green[c],bl=u*blue[a]+v*blue[b]+t*blue[c]
          if(glass){
            const al=u*alpha[a]+v*alpha[b]+t*alpha[c],old=data[k+3]/255,newA=al+old*(1-al),mix=old*(1-al)
            data[k]=(r*al+data[k]*mix)/newA;data[k+1]=(g*al+data[k+1]*mix)/newA;data[k+2]=(bl*al+data[k+2]*mix)/newA;data[k+3]=newA*255
          }else{
            // Fine surface grain follows the model coordinates, not the screen.
            const xLocal=u*lx[a]+v*lx[b]+t*lx[c],yLocal=u*ly[a]+v*ly[b]+t*ly[c],zLocal=u*lz[a]+v*lz[b]+t*lz[c]
            let seed=Math.imul(Math.floor(xLocal*210),73856093)^Math.imul(Math.floor(yLocal*(metal?66:210)),19349663)^Math.imul(Math.floor(zLocal*210),83492791)
            seed=Math.imul(seed^(seed>>>15),2246822519);const grit=((seed>>>17)&255)/255
            let modulation=1+(grit-.5)*(metal?.036:ceramic?.105:.077)
            if(ceramic&&grit>.985)modulation*=.84
            if(wood){
              const phase=Math.hypot(xLocal+.44+Math.sin(yLocal*2.2+zLocal*7)*.038,zLocal+.16)*74+Math.sin(zLocal*17+xLocal*11)*1.8
              const ring=.5+.5*Math.sin(phase),dark=Math.pow(ring,11)*.31
              modulation=(.93+.105*Math.sin(phase*.41)-dark)*(1+(grit-.5)*.12)
              data[k]=r*modulation*1.02;data[k+1]=g*modulation;data[k+2]=bl*modulation*.99
            }else{data[k]=r*modulation;data[k+1]=g*modulation;data[k+2]=bl*modulation}
            data[k+3]=255
          }
        }
      }
    }
  }
  function draw(progress:number,time:number,camZ:number){
    buffer.data.fill(0);zbuffer.fill(0)
    for(const body of bodies)prepare(body,camZ)
    for(const body of bodies)if(body.piece.finish!=='glass')drawBody(body)
    for(const body of bodies)if(body.piece.finish==='glass')drawBody(body,true)
    ctx.putImageData(buffer,0,0)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size,true)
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
    art.querySelectorAll('canvas').forEach(canvas=>canvas.remove())
    try{cleanup=software(shell,stage,art)}catch(fallbackError){console.warn('Using static fallback.',fallbackError)}
  }
}
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',unmount)

import * as THREE from 'three'

// Original zero-gravity material study: optical glass and soft-touch graphite spheres.
type Kind='orb'
type Finish='glass'|'silicone'|'chrome'|'emitter'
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
// A spatial composition, not a floating pile: large foreground shapes crop against
// the viewport, opening a window around an incandescent sphere in the middle.
const layout:[number,number,number,number,Finish,number][]=[
  [.65,.38,-.18,1.04,'emitter',0xffffff],
  [-3.54,1.35,.92,1.75,'silicone',0x777777],
  [-1.82,2.89,.04,1.64,'silicone',0x969696],
  [.46,2.50,1.24,1.61,'chrome',0x727272],
  [3.34,2.45,.72,1.86,'silicone',0x7a7a7a],
  [5.40,.50,.85,1.75,'silicone',0x626262],
  [-3.78,-1.68,1.10,1.85,'silicone',0x757575],
  [-1.52,-2.12,.42,1.42,'chrome',0x656565],
  [.67,-2.58,.55,1.53,'silicone',0x858585],
  [3.66,-1.95,1.10,1.89,'silicone',0x777777],
  [2.52,.20,-1.00,1.12,'silicone',0xa2a2a2],
  [-1.20,.33,-1.33,1.27,'silicone',0x999999],
  [.37,1.48,-2.25,1.00,'silicone',0x8c8c8c],
  [.28,-1.03,-2.12,1.17,'silicone',0x999999],
  [-3.18,.18,-2.65,1.61,'silicone',0x737373],
  [4.53,1.55,-2.42,1.52,'silicone',0x737373],
  [-5.79,-.20,-.15,1.71,'silicone',0x6f6f6f],
  [6.03,-2.0,-1.0,1.66,'silicone',0x808080],
  [-5.21,3.26,-1.58,1.63,'silicone',0x676767],
  [5.25,3.81,-1.51,1.59,'silicone',0x6c6c6c],
  [-.85,4.78,-1.93,1.48,'silicone',0x6d6d6d],
  [1.0,-4.62,-1.23,1.68,'silicone',0x717171],
  [7.30,1.15,-1.8,1.64,'silicone',0x656565],
  [-7.25,1.3,-1.7,1.74,'silicone',0x656565]
]
function createPieces(){
  const random=seedRandom()
  return layout.map(([x,y,z,r,finish,color]):Piece=>{
    const col=new THREE.Color(color).convertLinearToSRGB(),home=vec(x,y,z),q=new THREE.Quaternion()
    const mass=finish==='emitter'?45:Math.max(.10,r*r*r*2.6*(finish==='chrome'?1.3:1))
    return {kind:'orb',finish,color,rgb:[col.r,col.g,col.b],scale:r,radius:r,home,position:home.clone(),velocity:vec(),
      rotation:q,initial:q.clone(),spin:vec((random()-.5)*.16,(random()-.5)*.16,(random()-.5)*.16),
      proxies:[{local:vec(),world:vec(),radius:r}],invMass:1/mass,invInertia:1/(mass*r*r*.4),phase:random()*TAU}
  })
}

function createSound(shell:HTMLElement){
  const button=shell.querySelector<HTMLButtonElement>('[data-hero-sound]')
  let context:AudioContext|undefined,master:GainNode|undefined,enabled=false,last=-1
  // Original, interaction-only ambient sound. A synthetic stereo room impulse
  // gives each collision a long tail; no recording, sample or background track.
  const label=()=>{if(button){button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'Sound on':'Sound off'}}
  const toggle=async()=>{
    if(!button)return
    if(enabled){enabled=false;if(master&&context)master.gain.setTargetAtTime(0,context.currentTime,.05);label();return}
    try{
      if(!context){
        context=new AudioContext();master=context.createGain();master.gain.value=0
        const compressor=context.createDynamicsCompressor();compressor.threshold.value=-23;compressor.ratio.value=4
        const dry=context.createGain(),wet=context.createGain(),convolver=context.createConvolver(),damping=context.createBiquadFilter()
        dry.gain.value=.34;wet.gain.value=.78;damping.type='lowpass';damping.frequency.value=2900
        const frames=Math.floor(context.sampleRate*2.6),ir=context.createBuffer(2,frames,context.sampleRate),random=seedRandom(2891)
        for(let channel=0;channel<2;channel++){
          const samples=ir.getChannelData(channel)
          for(let i=0;i<frames;i++){const t=i/frames;samples[i]=(random()*2-1)*Math.pow(1-t,3.6)*Math.min(1,t*620)}
        }
        convolver.buffer=ir;master.connect(dry);dry.connect(compressor)
        master.connect(damping);damping.connect(convolver);convolver.connect(wet);wet.connect(compressor);compressor.connect(context.destination)
      }
      await context.resume();enabled=true;master!.gain.setTargetAtTime(.42,context.currentTime,.09);label()
    }catch{enabled=false;label()}
  }
  button?.addEventListener('click',toggle)
  const scale=[146.83,174.61,196.00,220.00,261.63,293.66,349.23,392.00,440.00,523.25,587.33,698.46]
  const impact:Impact=(a,b,energy)=>{
    if(!enabled||!context||!master||context.state!=='running')return
    const now=context.currentTime
    if(now-last<.115||energy<.30)return
    last=now
    const glass=a.finish==='glass'||b?.finish==='glass',metal=a.finish==='chrome'||b?.finish==='chrome',r=Math.min(a.radius,b?.radius??a.radius)
    const note=clamp(Math.floor((.87-r)*13)+(glass?3:metal?1:-1),0,scale.length-1),fundamental=scale[note]
    const amp=clamp(energy*.022,.009,.075),duration=glass?.90:metal?.72:.52
    const pan=context.createStereoPanner(),out=context.createGain();pan.pan.value=clamp(a.position.x/4,-.78,.78)
    out.gain.value=amp;out.connect(pan);pan.connect(master)
    const partials=glass?[[1,1],[2,.29],[3,.09],[4.02,.035]]:metal?[[1,1],[1.5,.19],[2,.12]]:[[1,1],[2,.10]]
    for(const [ratio,level] of partials){
      const osc=context.createOscillator(),env=context.createGain();osc.type='sine'
      osc.frequency.setValueAtTime(fundamental*ratio,now);osc.frequency.exponentialRampToValueAtTime(fundamental*ratio*(glass?.997:.975),now+duration)
      env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(Math.max(.001,level),now+.014)
      env.gain.exponentialRampToValueAtTime(.0001,now+duration/Math.sqrt(ratio))
      osc.connect(env);env.connect(out);osc.start(now);osc.stop(now+duration+.04);osc.onended=()=>{osc.disconnect();env.disconnect()}
    }
    setTimeout(()=>{out.disconnect();pan.disconnect()},(duration+.14)*1000)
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
      attract.copy(p.home).multiplyScalar(1+scroll*.055).sub(p.position).multiplyScalar(p.finish==='emitter'?3.0:1.7)
      attract.addScaledVector(p.position,-.025)
      attract.y+=Math.sin(elapsed*.68+p.phase)*.12;attract.x+=Math.cos(elapsed*.53+p.phase)*.10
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
        if(p.finish==='emitter')continue;
        if(p.position.distanceToSquared(cursor)>(p.radius+1.30)**2)continue
        for(const s of p.proxies)hit(p,null,s.world,cursor,s.radius+.65,cursorVelocity)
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
  const cameraZ=()=>8.0+(art.clientWidth/art.clientHeight<.8?.55:0)-(reduced.matches?0:scroll*.30)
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
    const dt=last?Math.min(lowPower?.105:.055,(now-last)/1000):0;last=now;accum+=dt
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


/** Sparse suspended dust and a restrained lens bloom. Drawn at display resolution,
 * with world-space depth so nearer spheres can mask the drifting motes. */
function atmosphere(art:HTMLElement,pieces:Piece[]){
  const canvas=document.createElement('canvas');canvas.className='hero-atmosphere';canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d');art.append(canvas)
  const random=seedRandom(92631)
  const dust=Array.from({length:155},()=>({x:(random()-.5)*13.7,y:(random()-.5)*8.5,z:.2+random()*5.1,r:.5+random()*1.55,phase:random()*TAU,drift:.11+random()*.18,a:.23+random()*.60}))
  let w=1,h=1,dpr=1
  function size(){
    w=Math.max(1,art.clientWidth);h=Math.max(1,art.clientHeight);dpr=Math.min(devicePixelRatio||1,1.75)
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  function draw(time:number,camZ:number){
    if(!ctx)return
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h)
    const f=h/(2*Math.tan(39*Math.PI/360)),core=pieces[0],c=core.position
    const x0=w*.5+c.x*f/(camZ-c.z),y0=h*.5-c.y*f/(camZ-c.z),r0=core.radius*f/(camZ-c.z)
    // Broad, barely visible glare around the light itself. This is optical bloom
    // rather than a second light source.
    ctx.globalCompositeOperation='screen'
    const bloom=ctx.createRadialGradient(x0,y0,r0*.32,x0,y0,r0*2.33)
    bloom.addColorStop(0,'rgba(255,255,255,.13)');bloom.addColorStop(.29,'rgba(255,255,255,.07)');bloom.addColorStop(.55,'rgba(214,214,214,.022)');bloom.addColorStop(1,'rgba(180,180,180,0)')
    ctx.fillStyle=bloom;ctx.fillRect(0,0,w,h)
    const spheres=pieces.map(p=>{const d=camZ-p.position.z;return {x:w*.5+p.position.x*f/d,y:h*.5-p.position.y*f/d,r:p.radius*f/Math.sqrt(Math.max(.1,d*d-p.radius*p.radius)),z:p.position.z,rad:p.radius}})
    for(const p of dust){
      const z=p.z,xx=p.x+Math.sin(time*p.drift+p.phase)*.35,yy=((p.y+time*.055+4.25)%8.5)-4.25+Math.cos(time*.11+p.phase)*.16,d=camZ-z
      if(d<1)continue
      const x=w*.5+xx*f/d,y=h*.5-yy*f/d
      if(x<0||y<0||x>w||y>h)continue
      let occluded=false
      for(const s of spheres){const nx=(x-s.x)/s.r,ny=(y-s.y)/s.r,q=nx*nx+ny*ny;if(q<1&&z<s.z+s.rad*Math.sqrt(1-q)){occluded=true;break}}
      if(occluded)continue
      const distance=Math.hypot(xx-c.x,yy-c.y,z-c.z)
      const light=.24+.76*Math.exp(-distance*.19),twinkle=.83+.17*Math.sin(time*.42+p.phase)
      const alpha=p.a*light*twinkle
      const r=p.r*(h/800)*Math.max(.65,3.4/d)*(z>3.6?1.9:1)
      const g=ctx.createRadialGradient(x,y,0,x,y,r*2.7)
      g.addColorStop(0,'rgba(255,255,255,'+alpha+')');g.addColorStop(.28,'rgba(238,238,238,'+alpha*.68+')');g.addColorStop(1,'rgba(200,200,200,0)')
      ctx.fillStyle=g;ctx.fillRect(x-r*2.7,y-r*2.7,r*5.4,r*5.4)
    }
    ctx.globalCompositeOperation='source-over'
  }
  return {size,draw,dispose:()=>canvas.remove()}
}

/** Analytic ray-sphere surfaces with one spherical area emitter. Each surface
 * receives distance falloff, a wrapped diffuse lobe, satin specular and ambient
 * contact occlusion. Reflection-free graphite is intentional in this study. */
function webgl(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:false,antialias:false,powerPreference:'high-performance'})
  renderer.setClearColor(0x090909,1)
  renderer.outputColorSpace=THREE.SRGBColorSpace;art.append(renderer.domElement)
  const pieces=createPieces(),count=pieces.length,scene=new THREE.Scene(),camera=new THREE.Camera()
  const dust=atmosphere(art,pieces)
  const uniforms={uSphere:{value:pieces.map(()=>new THREE.Vector4())},uMat:{value:pieces.map(p=>new THREE.Vector2(p.finish==='chrome'?1:0,p.rgb[0]))},uCameraZ:{value:8},uAspect:{value:1},uResolution:{value:new THREE.Vector2(1,1)},uQuality:{value:1}}
  const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}'
  const fragmentShader=[
    '#define N '+count,
    'varying vec2 vUv;uniform vec4 uSphere[N];uniform vec2 uMat[N];uniform float uCameraZ,uAspect,uQuality;uniform vec2 uResolution;',
    'struct Hit{float t;int i;vec3 p;vec3 n;};',
    'Hit intersectField(vec3 o,vec3 d){float best=100.;int id=-1;for(int j=0;j<N;j++){vec4 s=uSphere[j];vec3 oc=o-s.xyz;float b=dot(d,oc),c=dot(oc,oc)-s.w*s.w,disc=b*b-c;if(disc<0.)continue;float t=-b-sqrt(disc);if(t>.001&&t<best){id=j;best=t;}}vec3 p=o+d*best;vec3 n=id<0?vec3(0.):normalize(p-uSphere[max(id,0)].xyz);return Hit(best,id,p,n);}',
    'float grain(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}',
    'float mottled(vec3 n){return .65*sin(n.x*22.+sin(n.y*18.)*1.8)*sin(n.z*20.+n.y*11.)+.35*sin(n.x*63.+n.y*49.+sin(n.z*40.));}',
    'float shading(Hit h,vec3 d){if(h.i<0)return .002;vec3 n=h.n;vec3 delta=uSphere[0].xyz-h.p;float dist=length(delta);vec3 lightDir=delta/max(.001,dist);float radius=uSphere[0].w;',
    'float tex=mottled(n);float g=grain(floor(n*650.));',
    'if(h.i==0){float limb=pow(max(0.,dot(n,-d)),.55);return 2.65+.75*limb+.08*tex;}',
    'float nd=dot(n,lightDir),angular=clamp(radius/dist,.10,.94);float diffuse=max(0.,.5*(nd+sqrt(nd*nd+angular*angular))-.055);',
    'float gap=max(0.,dist-radius),falloff=4.4/(1.+gap*gap*1.35);float visibility=1.,ao=1.;',
    'for(int j=1;j<N;j++){if(j==h.i)continue;vec4 s=uSphere[j];vec3 v=s.xyz-h.p;float t=dot(v,lightDir),dl=length(v);if(dl<s.w+.56){float dir=max(0.,dot(n,v/max(dl,.001)));float near=max(0.,dl-s.w);ao*=1.-.38*dir*exp(-near*near*12.);}if(t>.06&&t<dist-radius*.70){float side=length(v-lightDir*t);float pen=.18+radius*t/dist*.70;float block=1.-smoothstep(s.w-pen,s.w+pen,side);visibility*=1.-.62*block;}}',
    'vec3 halfDir=normalize(lightDir-d);float spec=pow(max(0.,dot(n,halfDir)),mix(8.,24.,uMat[h.i].x))*falloff*mix(.040,.19,uMat[h.i].x);',
    'float ambient=.005+.018*max(0.,n.y*.45+n.z*.55);float base=uMat[h.i].y;float lit=(base*base*(ambient+diffuse*falloff*visibility)+spec*visibility)*max(.30,ao);',
    'return max(.001,lit*(1.+.018*tex+.075*(g-.5)));}',
    'vec3 ray(vec2 uv){return normalize(vec3(uv.x*uAspect*.3541186,uv.y*.3541186,-1.));}',
    'float tone(float l){return sqrt(clamp(1.-exp(-l*1.13),0.,1.));}',
    'float sampleRay(vec3 o,vec3 d){Hit h=intersectField(o,d);return shading(h,d);}',
    'void main(){vec2 uv=vUv*2.-1.;vec3 origin=vec3(0.,0.,uCameraZ),direction=ray(uv);Hit h=intersectField(origin,direction);float light=shading(h,direction);float contrast=fwidth(tone(light));',
    'if(contrast>.15&&uQuality>.56){vec2 dp=vec2(.62,.62)/uResolution;light=(light+sampleRay(origin,ray(uv+dp))+sampleRay(origin,ray(uv-dp)))/3.;}',
    'if(h.i>0&&uQuality>.65){float defocus=abs(h.p.z-.5);if(defocus>1.8){vec3 point=origin+direction*((uCameraZ-.5)/-direction.z);vec2 jitter=(fract(gl_FragCoord.xy*.5)*2.-1.+vec2(.2,-.2))*.07;vec3 shifted=origin+vec3(jitter,0.);light=mix(light,sampleRay(shifted,normalize(point-shifted)),min(.35,(defocus-1.8)*.15));}}',
    'gl_FragColor=vec4(vec3(tone(light)),1.);}'
  ].join('\n')
  const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthWrite:false,depthTest:false})
  const geometry=new THREE.PlaneGeometry(2,2);const quad=new THREE.Mesh(geometry,material);quad.frustumCulled=false;scene.add(quad)
  renderer.debug.onShaderError=()=>{throw new Error('Luminous field shader compilation failed')}
  let quality=1.0,lastFrame=0,average=17,lastAdjust=0,goal=1.0,cssW=1,cssH=1
  function applySize(){renderer.setPixelRatio(quality);renderer.setSize(cssW,cssH,false);uniforms.uAspect.value=cssW/cssH;uniforms.uResolution.value.set(renderer.domElement.width,renderer.domElement.height);uniforms.uQuality.value=quality>=1.05?1:quality>=.82?.66:.35}
  const size=()=>{cssW=Math.max(1,art.clientWidth);cssH=Math.max(1,art.clientHeight);goal=Math.min(Math.max(1.35,devicePixelRatio),1.75,Math.sqrt(2250000/(cssW*cssH)));quality=Math.min(goal,Math.max(1.0,Math.min(1.35,devicePixelRatio)));applySize();dust.size()}
  const draw=(progress:number,time:number,camZ:number)=>{
    const now=performance.now()
    if(lastFrame&&now-lastFrame<250)average=average*.93+(now-lastFrame)*.07
    lastFrame=now
    if(now-lastAdjust>1400){const before=quality;if(average>42)quality=Math.max(.72,quality*.88);else if(average<25)quality=Math.min(goal,quality+.1);if(Math.abs(quality-before)>.02)applySize();lastAdjust=now}
    uniforms.uCameraZ.value=camZ;for(let i=0;i<pieces.length;i++){const p=pieces[i];uniforms.uSphere.value[i].set(p.position.x,p.position.y,p.position.z,p.radius)}
    renderer.render(scene,camera);dust.draw(time,camZ)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  const lost=()=>{stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{stop();dust.dispose();geometry.dispose();material.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
}

/** Software implementation of the same lighting model. Rasterise nearest
 * surfaces in screen bounds; shade the visible surface only. */
function software(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return ()=>{}
  art.append(canvas)
  const pieces=createPieces(),dust=atmosphere(art,pieces),n=pieces.length,radius=pieces.map(p=>p.radius),r2=radius.map(r=>r*r),base=pieces.map(p=>p.rgb[0]*p.rgb[0]),satin=pieces.map(p=>p.finish==='chrome'?1:0)
  const cx=new Float32Array(n),cy=new Float32Array(n),cz=new Float32Array(n)
  const neighbours:number[][]=pieces.map(()=>[])
  let w=1,h=1,focal=1,image=ctx.createImageData(1,1),depth=new Float32Array(1),owner=new Int16Array(1),rayX=new Float32Array(1),rayY=new Float32Array(1),rayZ=new Float32Array(1),snapshot=new Uint8ClampedArray(4)
  let lastRender=-1000,lastQuality=0,settled=true
  function size(high=settled){
    const cw=art.clientWidth,ch=art.clientHeight;if(!cw||!ch)return
    const ratio=high?Math.min(1.2,Math.sqrt(1250000/(cw*ch))):Math.min(.90,Math.sqrt(720000/(cw*ch)))
    w=Math.max(1,Math.round(cw*ratio));h=Math.max(1,Math.round(ch*ratio));focal=h/(2*Math.tan(39*Math.PI/360))
    canvas.width=w;canvas.height=h;image=ctx.createImageData(w,h);depth=new Float32Array(w*h);owner=new Int16Array(w*h);rayX=new Float32Array(w*h);rayY=new Float32Array(w*h);rayZ=new Float32Array(w*h);snapshot=new Uint8ClampedArray(w*h*4)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,px=(x+.5-w*.5)/focal,py=(h*.5-y-.5)/focal,len=Math.hypot(px,py,1);rayX[i]=px/len;rayY[i]=py/len;rayZ[i]=-1/len}
    dust.size();lastRender=-1000
  }
  const tone=(l:number)=>255*Math.sqrt(clamp(1-Math.exp(-Math.max(.001,l)*1.13),0,1))
  const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
  function shade(i:number,px:number,py:number,pz:number,nx:number,ny:number,nz:number,dx:number,dy:number,dz:number){
    const tex=.65*Math.sin(nx*22+Math.sin(ny*18)*1.8)*Math.sin(nz*20+ny*11)+.35*Math.sin(nx*63+ny*49+Math.sin(nz*40))
    if(i===0){const limb=Math.pow(Math.max(0,-(nx*dx+ny*dy+nz*dz)),.55);return 2.65+.75*limb+.08*tex}
    const lx=cx[0]-px,ly=cy[0]-py,lz=cz[0]-pz,dist=Math.sqrt(lx*lx+ly*ly+lz*lz),inv=1/Math.max(.001,dist),ux=lx*inv,uy=ly*inv,uz=lz*inv
    const nd=nx*ux+ny*uy+nz*uz,angular=clamp(radius[0]*inv,.10,.94),diffuse=Math.max(0,.5*(nd+Math.sqrt(nd*nd+angular*angular))-.055)
    const gap=Math.max(0,dist-radius[0]),falloff=4.4/(1+gap*gap*1.35)
    let visibility=1,ao=1
    for(const j of neighbours[i]){
      const vx=cx[j]-px,vy=cy[j]-py,vz=cz[j]-pz,d2=vx*vx+vy*vy+vz*vz,t=vx*ux+vy*uy+vz*uz,reach=radius[j]+.56
      if(d2<reach*reach){const dl=Math.sqrt(d2),dir=Math.max(0,(nx*vx+ny*vy+nz*vz)/Math.max(.001,dl)),near=Math.max(0,dl-radius[j]);ao*=1-.38*dir*Math.exp(-near*near*12)}
      if(t>.06&&t<dist-radius[0]*.70){const side=Math.sqrt(Math.max(0,d2-t*t)),pen=.18+radius[0]*t*inv*.70;const block=1-smooth(radius[j]-pen,radius[j]+pen,side);visibility*=1-.62*block}
    }
    const hx=ux-dx,hy=uy-dy,hz=uz-dz,hinv=1/Math.max(.0001,Math.sqrt(hx*hx+hy*hy+hz*hz))
    const spec=Math.pow(Math.max(0,(nx*hx+ny*hy+nz*hz)*hinv),satin[i]?24:8)*falloff*(satin[i]?.19:.040)
    const ambient=.005+.018*Math.max(0,ny*.45+nz*.55),lit=(base[i]*(ambient+diffuse*falloff*visibility)+spec*visibility)*Math.max(.3,ao)
    let seed=Math.imul(Math.floor(nx*650),73856093)^Math.imul(Math.floor(ny*650),19349663)^Math.imul(Math.floor(nz*650),83492791);seed=Math.imul(seed^(seed>>>15),2246822519)
    return Math.max(.001,lit*(1+.018*tex+.075*((seed>>>17&255)/255-.5)))
  }
  function draw(progress:number,time:number,camZ:number){
    const start=performance.now(),moving=pieces.some(p=>p.velocity.lengthSq()>.21)
    if(start-lastQuality>210&&moving===settled){settled=!moving;size(settled);lastQuality=start}
    if(settled&&start-lastRender<90){dust.draw(time,camZ);return}
    lastRender=start
    const data=image.data;owner.fill(-1);depth.fill(Infinity)
    for(let i=0;i<n;i++){const p=pieces[i];cx[i]=p.position.x;cy[i]=p.position.y;cz[i]=p.position.z}
    for(let i=1;i<n;i++){
      const near=neighbours[i];near.length=0
      const a=pieces[i].position,dist=a.distanceTo(pieces[0].position)
      for(let j=1;j<n;j++)if(j!==i&&a.distanceTo(pieces[j].position)<dist+radius[i]+radius[j]+.65)near.push(j)
    }
    for(let i=0;i<n;i++){
      const x=cx[i],y=cy[i],z=cz[i],r=radius[i],dist=camZ-z,px=w*.5+x*focal/dist,py=h*.5-y*focal/dist,screenR=focal*r/(dist-r)*1.17
      const minX=Math.max(0,Math.floor(px-screenR)),maxX=Math.min(w-1,Math.ceil(px+screenR)),minY=Math.max(0,Math.floor(py-screenR)),maxY=Math.min(h-1,Math.ceil(py+screenR))
      const wx=-x,wy=-y,wz=dist,c=wx*wx+wy*wy+wz*wz-r*r
      for(let yPix=minY;yPix<=maxY;yPix++)for(let k=yPix*w+minX;k<=yPix*w+maxX;k++){
        const b=rayX[k]*wx+rayY[k]*wy+rayZ[k]*wz,disc=b*b-c;if(disc<0)continue
        const t=-b-Math.sqrt(disc);if(t>0&&t<depth[k]){depth[k]=t;owner[k]=i}
      }
    }
    for(let k=0;k<owner.length;k++){
      const i=owner[k],j=k*4
      if(i<0){data[j]=data[j+1]=data[j+2]=12;data[j+3]=255;continue}
      const d=depth[k],dx=rayX[k],dy=rayY[k],dz=rayZ[k],px=dx*d,py=dy*d,pz=camZ+dz*d,inv=1/radius[i]
      const nx=(px-cx[i])*inv,ny=(py-cy[i])*inv,nz=(pz-cz[i])*inv
      const v=tone(shade(i,px,py,pz,nx,ny,nz,dx,dy,dz))
      data[j]=data[j+1]=data[j+2]=v;data[j+3]=255
    }
    // Display-space silhouette antialias and a subtle foreground depth falloff.
    snapshot.set(data)
    for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
      const k=y*w+x,i=owner[k],j=k*4,edge=owner[k-1]!==i||owner[k+1]!==i||owner[k-w]!==i||owner[k+w]!==i
      const defocus=i>0?Math.abs(cz[i]+radius[i]-.5):0
      if(!edge&&defocus<2.0)continue
      const mix=edge?.20:Math.min(.23,(defocus-2.0)*.085)
      const offset=defocus>2.7?2:1
      const v=snapshot[j]*(1-mix)+(snapshot[(k-offset)*4]+snapshot[(k+offset)*4]+snapshot[(k-w*offset)*4]+snapshot[(k+w*offset)*4])*.25*mix
      data[j]=data[j+1]=data[j+2]=v
    }
    ctx.putImageData(image,0,0);dust.draw(time,camZ)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size,true)
  art.dataset.ready='';art.dataset.engine='canvas2d'
  return ()=>{stop();dust.dispose();canvas.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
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

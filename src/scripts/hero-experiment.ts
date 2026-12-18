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
    const note=clamp(Math.round((1.90-r)*8)+(glass?3:metal?2:0)+Math.floor(a.phase/TAU*3),0,scale.length-1),fundamental=scale[note]
    const amp=clamp(energy*.020,.009,.070),duration=glass?1.2:metal?1.0:.82
    const pan=context.createStereoPanner(),out=context.createGain();pan.pan.value=clamp(a.position.x/4,-.78,.78)
    out.gain.value=amp;out.connect(pan);pan.connect(master)
    const partials=glass?[[1,1],[2,.29],[3,.09],[4.02,.035]]:metal?[[1,1],[1.5,.16],[2,.12]]:[[1,1],[1.5,.055],[2,.12]]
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
    const j=-(1+(b ? .57 : .72))*vn/Math.max(.1,denominator)
    if(interacting&&-vn>.32)onImpact(a,b,clamp(-vn*.85,0,3.5))
    imp.copy(normal).multiplyScalar(j)
    tangent.copy(rel).addScaledVector(normal,-vn)
    if(tangent.lengthSq()>1e-7)imp.addScaledVector(tangent.normalize(),-Math.min(j*.27,rel.length()*.10))
    a.velocity.addScaledVector(imp,-a.invMass)
    torque.crossVectors(ra,imp);a.spin.addScaledVector(torque,-a.invInertia)
    if(b){b.velocity.addScaledVector(imp,b.invMass);torque.crossVectors(rb,imp);b.spin.addScaledVector(torque,b.invInertia)}
  }
  const attract=vec(),wake=vec(),swirl=vec()
  return (dt:number,elapsed:number,scroll:number,cursor:THREE.Vector3|null,cursorVelocity:THREE.Vector3|null,charge=0)=>{
    interacting=!!cursor
    for(const p of pieces){
      // A central spatial attractor plus a gentle home bias, not a fixed grid spring.
      attract.copy(p.home).multiplyScalar(1+scroll*.055).sub(p.position).multiplyScalar(p.finish==='emitter'?3.8:1.26)
      attract.addScaledVector(p.position,-.025)
      attract.y+=Math.sin(elapsed*.68+p.phase)*.12;attract.x+=Math.cos(elapsed*.53+p.phase)*.10
      if(cursor&&cursorVelocity&&p.finish!=='emitter'){
        wake.copy(p.position).sub(cursor)
        const distance=wake.length(),reach=p.radius+2.1
        if(distance<reach&&distance>.05){
          const weight=(1-distance/reach)**2,speed=cursorVelocity.length()
          wake.multiplyScalar(1/distance)
          attract.addScaledVector(wake,weight*(Math.min(10,speed)*1.1+charge*31))
          attract.addScaledVector(cursorVelocity,weight*1.45)
          swirl.crossVectors(wake,cursorVelocity);p.spin.addScaledVector(swirl,weight*dt*1.65)
        }
      }
      p.velocity.addScaledVector(attract,dt).multiplyScalar(Math.exp(-dt*1.15))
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
        if(p.position.distanceToSquared(cursor)>(p.radius+1.50)**2)continue
        for(const s of p.proxies)hit(p,null,s.world,cursor,s.radius+.78+charge*.42,cursorVelocity)
      }
    }
  }
}
type Palette={name:string;shadow:RGB;light:RGB;core:RGB;dust:RGB;amount:number}
// Display-space colours: the low-lit material and the emitting light have
// separate hues, so each look is a relighting rather than a global tint.
const palettes:Palette[]=[
  {name:'Monochrome',shadow:[1,1,1],light:[1,1,1],core:[1,1,1],dust:[1,1,1],amount:0},
  {name:'Cobalt / Ember',shadow:[.14,.28,.98],light:[1,.34,.31],core:[1,.53,.35],dust:[.74,.80,1],amount:1},
  {name:'Petrol / Citrine',shadow:[.075,.58,.48],light:[.81,1,.31],core:[.90,1,.57],dust:[.72,1,.87],amount:1},
  {name:'Violet / Rose',shadow:[.39,.15,.83],light:[1,.39,.67],core:[1,.65,.78],dust:[.90,.73,1],amount:1},
  {name:'Midnight / Ice',shadow:[.16,.32,.60],light:[.33,.86,1],core:[.70,.94,1],dust:[.69,.88,1],amount:1},
  {name:'Oxide / Gold',shadow:[.55,.17,.10],light:[1,.70,.26],core:[1,.85,.51],dust:[1,.80,.56],amount:1}
]
const makePalette=(p:Palette):Palette=>({name:p.name,amount:p.amount,shadow:[...p.shadow],light:[...p.light],core:[...p.core],dust:[...p.dust]})
function approachPalette(current:Palette,target:Palette,t:number){
  current.amount+=(target.amount-current.amount)*t
  if(Math.abs(current.amount-target.amount)<.001)current.amount=target.amount
  for(const key of ['shadow','light','core','dust'] as const)for(let j=0;j<3;j++)current[key][j]+=(target[key][j]-current[key][j])*t
  current.name=target.name
}
const toRgb=(rgb:RGB)=>rgb.map(v=>Math.round(v*255)).join(',')
type View={rotation:THREE.Quaternion;inverse:THREE.Quaternion;u:number;v:number;activity:number;pulse:number;travel:number;flow:number;direction:number;palette:Palette}
const ramp=(a:number,b:number,t:number)=>{const v=clamp((t-a)/(b-a),0,1);return v*v*(3-2*v)}
function flightPosition(p:Piece,view:View,out:THREE.Vector3){
  out.copy(p.position).applyQuaternion(view.rotation)
  const t=ramp(.015,.86,view.travel),spread=1+1.38*t
  out.x*=spread;out.y*=spread;out.z+=6.8*t
  if(p.finish==='emitter'){out.x+=1.75*t;out.y+=.75*t}else{out.x+=.26*t;out.y+=.12*t}
  return out
}
function createMotion(art:HTMLElement,stage:HTMLElement,shell:HTMLElement,pieces:Piece[],draw:(scroll:number,time:number,camZ:number,view:View)=>void,size:()=>void,lowPower=false){
  const audio=createSound(shell),reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let scroll=0,elapsed=0,last=0,frame=0,disposed=false,visible=true,accum=0,lastDraw=0
  const simulate=createPhysics(pieces,audio.impact)
  const cursor=vec(),cursorVelocity=vec(),target=vec(),previous=vec(),ray=vec(),rotated=vec(),cameraOrigin=vec()
  const angles=new THREE.Euler(0,0,0,'YXZ')
  const view:View={rotation:new THREE.Quaternion(),inverse:new THREE.Quaternion(),u:0,v:0,activity:0,pulse:0,travel:0,flow:0,direction:1,palette:makePalette(palettes[0])}
  let active=false,initialCursor=false,kick=0,u=0,v=0,tiltX=0,tiltY=0,tiltZ=0,depth=1.15,pressed=false,dragId=-1
  let tapX=0,tapY=0,tapAt=0,tapMoved=false,paletteIndex=0
  const colourButton=shell.querySelector<HTMLButtonElement>('[data-hero-colour]')
  const nextPalette=()=>{
    paletteIndex=(paletteIndex+1)%palettes.length;const target=palettes[paletteIndex];shell.dataset.colourway=target.name
    shell.style.setProperty('--hero-accent','rgb('+toRgb(target.core)+')')
    colourButton?.setAttribute('aria-label','Change colourway. Current: '+target.name)
    if(reduced.matches){view.palette=makePalette(target);render()}
    else view.pulse=Math.max(view.pulse,.72)
  }
  colourButton?.addEventListener('click',nextPalette);shell.dataset.colourway=palettes[0].name
  const cameraZ=()=>8.0+(art.clientWidth/art.clientHeight<.8?.55:0)-(reduced.matches?0:scroll*.42)
  // Find the first surface under the pointer, and keep the virtual collider in
  // that depth plane. Camera tilt is inverted before feeding it to the solver.
  function aim(dt:number){
    const cam=cameraZ(),aspect=art.clientWidth/Math.max(1,art.clientHeight)
    ray.set(u*aspect*.3541186,v*.3541186,-1).normalize();cameraOrigin.set(0,0,cam)
    let near=100,wanted=1.15
    for(const p of pieces){
      if(p.finish==='emitter')continue
      rotated.copy(p.position).applyQuaternion(view.rotation)
      const ox=-rotated.x,oy=-rotated.y,oz=cam-rotated.z,b=ray.x*ox+ray.y*oy+ray.z*oz,c=ox*ox+oy*oy+oz*oz-(p.radius+.16)**2,disc=b*b-c
      if(disc<0)continue;const t=-b-Math.sqrt(disc)
      if(t>.0&&t<near){near=t;wanted=rotated.z+.22}
    }
    depth+= (clamp(wanted,-1.25,2.55)-depth)*(1-Math.exp(-dt*12))
    const halfH=(cam-depth)*.3541186
    target.set(u*halfH*aspect,v*halfH,depth-.37*kick).applyQuaternion(view.inverse)
  }
  const pointer=(event:PointerEvent)=>{
    if(scroll>.13||!event.isPrimary)return
    if(event.type==='pointerdown'&&event.button===0&&!(event.target instanceof Element&&event.target.closest('a,button'))){
      pressed=true;dragId=event.pointerId;tapX=event.clientX;tapY=event.clientY;tapAt=performance.now();tapMoved=false
      if(!reduced.matches){kick=1;view.pulse=1}
      try{stage.setPointerCapture(event.pointerId)}catch{}
    }
    if(event.pointerId===dragId&&Math.hypot(event.clientX-tapX,event.clientY-tapY)>12)tapMoved=true
    if(reduced.matches)return
    const r=art.getBoundingClientRect();u=(event.clientX-r.left)/r.width*2-1;v=1-(event.clientY-r.top)/r.height*2
    if(Math.abs(u)>1.05||Math.abs(v)>1.05){reset();return}
    if(!active){aim(1);cursor.copy(target);previous.copy(target);initialCursor=true}
    active=true
  }
  const up=(event:PointerEvent)=>{
    if(event.pointerId!==dragId)return
    const tapped=pressed&&!tapMoved&&Math.hypot(event.clientX-tapX,event.clientY-tapY)<=12&&performance.now()-tapAt<750&&scroll<=.13
    pressed=false;dragId=-1;try{stage.releasePointerCapture(event.pointerId)}catch{}
    if(event.pointerType!=='mouse')reset()
    if(tapped)nextPalette()
  }
  const reset=()=>{
    if(dragId!==-1){try{stage.releasePointerCapture(dragId)}catch{};dragId=-1}
    active=false;pressed=false;tapMoved=true;initialCursor=false;cursorVelocity.set(0,0,0);kick=0;u=0;v=0
  }
  const onScroll=()=>{
    const next=reduced.matches?0:clamp(-shell.getBoundingClientRect().top/Math.max(1,shell.offsetHeight-stage.offsetHeight),0,1)
    const delta=next-scroll
    if(Math.abs(delta)>.0001){view.direction=Math.sign(delta);view.flow=Math.max(view.flow,Math.min(1,Math.abs(delta)*15))}
    scroll=next;view.travel=next
    shell.style.setProperty('--hero-scroll',String(next))
    shell.style.setProperty('--hero-copy-opacity',String(1-ramp(.01,.29,next)))
    shell.style.setProperty('--hero-field-opacity',String(1-ramp(.42,.86,next)))
    shell.style.setProperty('--hero-dust-opacity',String(1-ramp(.79,1,next)))
    shell.toggleAttribute('data-travelling',next>.001)
    shell.toggleAttribute('data-past-intro',next>.32)
    if(next>.13&&active)reset()
  }
  for(let i=0;i<72;i++)simulate(1/90,0,0,null,null)
  const render=()=>draw(reduced.matches?0:scroll,reduced.matches?0:elapsed,cameraZ(),view)
  const tick=(now:number)=>{
    if(disposed||!visible||document.hidden||reduced.matches){frame=0;return}
    const dt=last?Math.min(lowPower?.115:.055,(now-last)/1000):0;last=now;accum+=dt
    const step=1/90
    while(accum>=step){
      const ease=1-Math.exp(-step*5.7)
      approachPalette(view.palette,palettes[paletteIndex],1-Math.exp(-step*4.5))
      tiltX+=(v*.105-tiltX)*ease;tiltY+=(u*.155-tiltY)*ease;tiltZ+=(u*.028-tiltZ)*ease
      view.rotation.setFromEuler(angles.set(tiltX,tiltY,tiltZ,'YXZ'));view.inverse.copy(view.rotation).invert()
      view.u+=((active?u:0)-view.u)*ease;view.v+=((active?v:0)-view.v)*ease
      if(active){
        aim(step);previous.copy(cursor);cursor.lerp(target,initialCursor?1:Math.min(1,step*19));initialCursor=false
        cursorVelocity.copy(cursor).sub(previous).multiplyScalar(1/step).clampLength(0,20)
      }
      const energy=active?clamp(cursorVelocity.length()/14+(pressed?.18:0),0,1):0
      view.activity+=(energy-view.activity)*(1-Math.exp(-step*4))
      view.pulse=Math.max(view.pulse*Math.exp(-step*2.2),view.activity*.32)
      view.flow*=Math.exp(-step*3.1)
      elapsed+=step;simulate(step,elapsed,scroll,active?cursor:null,active?cursorVelocity:null,kick+(pressed?.18:0))
      kick*=Math.exp(-step*3.7);accum-=step
    }
    if(!lowPower||now-lastDraw>=38){lastDraw=now;render()}frame=requestAnimationFrame(tick)
  }
  const toggle=()=>{
    if(frame)cancelAnimationFrame(frame);frame=0;last=0;accum=0
    if(reduced.matches){
      reset();tiltX=tiltY=tiltZ=0;view.rotation.identity();view.inverse.identity();view.u=view.v=view.activity=view.pulse=view.travel=view.flow=0
      for(const p of pieces){p.velocity.set(0,0,0);p.spin.set(0,0,0)}
    }
    onScroll();if(visible&&!disposed){render();if(!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick)}
  }
  const resize=()=>{size();render()}
  const ro=new ResizeObserver(resize);ro.observe(art)
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);toggle()});observer.observe(stage)
  stage.addEventListener('pointermove',pointer,{passive:true});stage.addEventListener('pointerdown',pointer,{passive:true})
  stage.addEventListener('pointerup',up,{passive:true});stage.addEventListener('pointerleave',reset);stage.addEventListener('pointercancel',reset)
  window.addEventListener('scroll',onScroll,{passive:true});document.addEventListener('visibilitychange',toggle);reduced.addEventListener('change',toggle)
  onScroll();resize();toggle()
  return ()=>{
    disposed=true;colourButton?.removeEventListener('click',nextPalette);audio.dispose();if(frame)cancelAnimationFrame(frame);ro.disconnect();observer.disconnect()
    stage.removeEventListener('pointermove',pointer);stage.removeEventListener('pointerdown',pointer);stage.removeEventListener('pointerup',up);stage.removeEventListener('pointerleave',reset);stage.removeEventListener('pointercancel',reset)
    window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',toggle);reduced.removeEventListener('change',toggle)
  }
}
/** A layered volume of dust. Motes live in world space, obey the camera tilt,
 * disappear behind surfaces and catch the core light. A pointer wake gently
 * scatters the near dust without turning the scene into a particle explosion. */
function atmosphere(art:HTMLElement,pieces:Piece[]){
  const canvas=document.createElement('canvas');canvas.className='hero-atmosphere';canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d');art.append(canvas)
  const random=seedRandom(92631),point=vec(),corePoint=vec()
  const dust=Array.from({length:252},(_,i)=>{
    const layer=i<95?0:i<230?1:2
    return {x:(random()-.5)*2.40,y:(random()-.5)*2.40,z:layer===0?-1+random()*3.4:layer===1?2.3+random()*2.45:4.7+random()*.95,exit:false,
      r:layer===2?1.15+random()*2.0:.42+random()*1.35,phase:random()*TAU,drift:.12+random()*.20,a:layer===2?.15+random()*.25:.35+random()*.63,layer,wx:0,wy:0}
  })
  // Dust from farther down the passage becomes visible only as the foreground opens.
  for(let i=0;i<188;i++)dust.push({x:(random()-.5)*2.2,y:(random()-.5)*2.2,z:-9.3+random()*6.2,exit:true,r:.48+random()*1.14,phase:random()*TAU,drift:.12+random()*.20,a:.26+random()*.53,layer:0,wx:0,wy:0})
  const makeSprite=(soft:boolean,tint:RGB=[1,1,1])=>{
    const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!
    const grd=g.createRadialGradient(32,32,0,32,32,30)
    const rgb=toRgb(tint);grd.addColorStop(0,'rgba('+rgb+',1)');grd.addColorStop(soft?.24:.11,'rgba('+rgb+',.77)');grd.addColorStop(soft?.46:.33,'rgba('+rgb+',.25)');grd.addColorStop(1,'rgba('+rgb+',0)')
    g.fillStyle=grd;g.fillRect(0,0,64,64);return c
  }
  let pin=makeSprite(false),bokeh=makeSprite(true),spriteKey='255,255,255'
  let w=1,h=1,dpr=1,last=0
  function size(){w=Math.max(1,art.clientWidth);h=Math.max(1,art.clientHeight);dpr=Math.min(devicePixelRatio||1,1.75);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  function draw(time:number,camZ:number,view:View){
    if(!ctx)return
    const dt=clamp(time-last,0,.12);last=time
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h)
    const f=h/(2*Math.tan(39*Math.PI/360)),core=pieces[0],c=flightPosition(core,view,corePoint)
    const cd=camZ-c.z,flight=view.travel,field=1-ramp(.42,.86,flight),palette=view.palette
    const dustAmount=palette.amount*(1-ramp(.42,.95,flight)),dustTint=palette.dust.map(v=>1+(v-1)*dustAmount) as RGB,coreTint=palette.core.map(v=>1+(v-1)*palette.amount) as RGB,tintKey=toRgb(dustTint),coreRgb=toRgb(coreTint)
    if(tintKey!==spriteKey){pin=makeSprite(false,dustTint);bokeh=makeSprite(true,dustTint);spriteKey=tintKey}
    ctx.globalCompositeOperation='screen'
    if(cd>core.radius+.06&&field>.005){
      const x0=w*.5+c.x*f/cd,y0=h*.5-c.y*f/cd,r0=core.radius*f/cd
      if(x0>-r0*2.4&&x0<w+r0*2.4&&y0>-r0*2.4&&y0<h+r0*2.4){
        ctx.globalAlpha=field
        const bloom=ctx.createRadialGradient(x0,y0,r0*.30,x0,y0,r0*(2.4+view.pulse*.3))
        bloom.addColorStop(0,'rgba('+coreRgb+','+(.13+view.pulse*.065)+')');bloom.addColorStop(.29,'rgba('+coreRgb+',.069)');bloom.addColorStop(.61,'rgba('+coreRgb+',.013)');bloom.addColorStop(1,'rgba('+coreRgb+',0)')
        ctx.fillStyle=bloom;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1
      }
    }
    const spheres=field>.07?pieces.map(p=>{flightPosition(p,view,point);const d=camZ-point.z;return d>p.radius+.035?{x:w*.5+point.x*f/d,y:h*.5-point.y*f/d,r:p.radius*f/Math.sqrt(Math.max(.1,d*d-p.radius*p.radius)),z:point.z,rad:p.radius}:null}).filter((s):s is NonNullable<typeof s>=>s!==null):[]
    const cursorX=(view.u+1)*w*.5,cursorY=(1-view.v)*h*.5
    for(const p of dust){
      const reveal=p.exit?ramp(.14,.39,flight):1;if(reveal<.004)continue
      const span=(p.exit?Math.max(.9,8.0-p.z-8.4):8.0-p.z)*.3541186,worldX=p.x*span*w/h+Math.sin(time*p.drift+p.phase)*.26,worldY=(((p.y+time*.022+1.2)%2.4)-1.2)*span+Math.cos(time*.13+p.phase)*.14
      point.set(worldX,worldY,p.z).applyQuaternion(view.rotation)
      const rush=p.exit?13.2*ramp(.12,.96,flight):7.9*ramp(.10,.92,flight)
      point.z+=rush;const z=point.z,d=camZ-z;if(d<.62)continue
      let x=w*.5+point.x*f/d,y=h*.5-point.y*f/d
      const ex=x-cursorX,ey=y-cursorY,rr=Math.hypot(ex,ey),influence=Math.max(0,1-rr/(h*.31))
      if(rr>1&&view.activity>.01){p.wx+=(ex/rr*.8-ey/rr*.36)*influence*view.activity*dt*145;p.wy+=(ey/rr*.8+ex/rr*.36)*influence*view.activity*dt*145}
      p.wx*=Math.exp(-dt*2.0);p.wy*=Math.exp(-dt*2.0);x+=p.wx;y+=p.wy
      if(x<-16||y<-16||x>w+16||y>h+16)continue
      let occluded=false
      for(const q of spheres){const nx=(x-q.x)/q.r,ny=(y-q.y)/q.r,rs=nx*nx+ny*ny;if(rs<1&&z<q.z+q.rad*Math.sqrt(1-rs)){occluded=true;break}}
      if(occluded&&field>.60)continue
      const distance=Math.hypot(point.x-c.x,point.y-c.y,z-c.z),light=.34+.66*Math.exp(-distance*.15),twinkle=.79+.21*Math.sin(time*.61+p.phase)
      const alpha=clamp(p.a*(p.exit?Math.max(.66,light):light)*twinkle*(1+view.pulse*.28)*reveal*(occluded?1-field:1)*ramp(.62,1.22,d),0,.95)
      const r=Math.min(h*.021,p.r*(h/800)*Math.max(.72,3.6/d)*(p.layer===2?2.3:1)),sprite=p.layer===2||p.layer===0?bokeh:pin
      // Scroll speed stretches the nearest particles radially like optical motion blur.
      const radial=Math.hypot(x-w*.5,y-h*.5),streak=Math.min(h*.065,view.flow*radial*.065*(3.5/Math.max(1,d))*ramp(.06,.32,flight))
      if(streak>1.3&&radial>4){ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(y-h*.5,x-w*.5)+(view.direction<0?Math.PI:0));ctx.globalAlpha=alpha*.65;ctx.drawImage(sprite,-streak-r*2,-r*1.6,streak+r*4,r*3.2);ctx.restore()}
      ctx.globalAlpha=alpha;ctx.drawImage(sprite,x-r*2.5,y-r*2.5,r*5,r*5)
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'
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
  const uniforms={uSphere:{value:pieces.map(()=>new THREE.Vector4())},uTexRot:{value:pieces.map(()=>new THREE.Vector4())},uPulse:{value:0},uColourAmount:{value:0},uShadow:{value:new THREE.Vector3(1,1,1)},uLight:{value:new THREE.Vector3(1,1,1)},uCore:{value:new THREE.Vector3(1,1,1)},uMat:{value:pieces.map(p=>new THREE.Vector2(p.finish==='chrome'?1:0,p.rgb[0]))},uCameraZ:{value:8},uAspect:{value:1},uResolution:{value:new THREE.Vector2(1,1)},uQuality:{value:1}}
  const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}'
  const fragmentShader=[
    '#define N '+count,
    'varying vec2 vUv;uniform vec4 uSphere[N],uTexRot[N];uniform vec2 uMat[N];uniform float uCameraZ,uAspect,uQuality,uPulse,uColourAmount;uniform vec3 uShadow,uLight,uCore;uniform vec2 uResolution;',
    'struct Hit{float t;int i;vec3 p;vec3 n;};',
    'Hit intersectField(vec3 o,vec3 d){float best=100.;int id=-1;for(int j=0;j<N;j++){vec4 s=uSphere[j];if(s.z+s.w>uCameraZ-.035)continue;vec3 oc=o-s.xyz;float b=dot(d,oc),c=dot(oc,oc)-s.w*s.w,disc=b*b-c;if(disc<0.)continue;float t=-b-sqrt(disc);if(t>.001&&t<best){id=j;best=t;}}vec3 p=o+d*best;vec3 n=id<0?vec3(0.):normalize(p-uSphere[max(id,0)].xyz);return Hit(best,id,p,n);}',
    'float grain(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}',
    'vec3 rotateQ(vec4 q, vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}',
    'vec4 noiseGrad(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);float a=grain(i),b=grain(i+vec3(1.,0.,0.)),c=grain(i+vec3(0.,1.,0.)),d=grain(i+vec3(1.,1.,0.)),e=grain(i+vec3(0.,0.,1.)),g=grain(i+vec3(1.,0.,1.)),k=grain(i+vec3(0.,1.,1.)),m=grain(i+vec3(1.,1.,1.));float x0=mix(a,b,u.x),x1=mix(c,d,u.x),x2=mix(e,g,u.x),x3=mix(k,m,u.x);float y0=mix(x0,x1,u.y),y1=mix(x2,x3,u.y);return vec4(mix(y0,y1,u.z),du.x*mix(mix(b-a,d-c,u.y),mix(g-e,m-k,u.y),u.z),du.y*mix(x1-x0,x3-x2,u.z),du.z*(y1-y0));}',
    'float shading(Hit h,vec3 d){if(h.i<0)return .002;vec3 n=h.n;vec3 delta=uSphere[0].xyz-h.p;float dist=length(delta);vec3 lightDir=delta/max(.001,dist);float radius=uSphere[0].w;',
    'vec4 texQ=uTexRot[h.i];vec3 local=rotateQ(texQ,n);vec3 seed=vec3(float(h.i)*3.17,17.,9.);float broad=noiseGrad(local*5.+seed).x;float fine=grain(floor(local*550.+seed));',
    'if(h.i==0){float limb=pow(max(0.,dot(n,-d)),.65);return 2.35+.52*limb+.09*broad+.30*uPulse;}',
    'vec3 textured=n;',
    'float nd=dot(textured,lightDir),angular=clamp(radius/dist*1.16,.13,.98);float diffuse=max(0.,.5*(nd+sqrt(nd*nd+angular*angular))-.027);',
    'float gap=max(0.,dist-radius),falloff=(4.8+.58*uPulse)/(1.+gap*gap*.97);float visibility=1.,ao=1.;',
    'for(int j=1;j<N;j++){if(j==h.i)continue;vec4 s=uSphere[j];vec3 v=s.xyz-h.p;float t=dot(v,lightDir),dl=length(v);if(dl<s.w+.56){float dir=max(0.,dot(n,v/max(dl,.001)));float near=max(0.,dl-s.w);ao*=1.-.28*dir*exp(-near*near*8.);}if(t>.06&&t<dist-radius*.70){float side=length(v-lightDir*t);float pen=.25+radius*t/dist*.90;float block=1.-smoothstep(s.w-pen,s.w+pen,side);visibility*=1.-.54*block;}}',
    'vec3 halfDir=normalize(lightDir-d);float spec=pow(max(0.,dot(textured,halfDir)),mix(4.,8.,uMat[h.i].x))*falloff*mix(.022,.050,uMat[h.i].x);',
    'float ambient=.011+.024*max(0.,n.y*.45+n.z*.55);float base=uMat[h.i].y;float lit=(base*base*(ambient+diffuse*falloff*visibility)+spec*visibility)*max(.30,ao);',
    'return max(.001,lit*(.98+.04*broad+.008*(fine-.5)));}',
    'vec3 ray(vec2 uv){return normalize(vec3(uv.x*uAspect*.3541186,uv.y*.3541186,-1.));}',
    'float tone(float l){return pow(clamp(1.-exp(-l*1.13),0.,1.),.60);}',
    'vec3 chroma(float v,int kind){if(uColourAmount<.001)return vec3(v);if(kind==0)return mix(vec3(v),uCore*(.78+.22*v),uColourAmount);float exposure=smoothstep(.10,.72,v);vec3 shade=uShadow*(.89*pow(v,.62));vec3 lit=uLight*(.30+.70*v);vec3 color=mix(shade,lit,exposure);return mix(vec3(v),color,uColourAmount*smoothstep(.025,.095,v));}',
    'vec3 sampleRay(vec3 o,vec3 d){Hit h=intersectField(o,d);return chroma(tone(shading(h,d)),h.i);}',
    'void main(){vec2 uv=vUv*2.-1.;vec3 origin=vec3(0.,0.,uCameraZ),direction=ray(uv);Hit h=intersectField(origin,direction);float light=shading(h,direction);float contrast=fwidth(tone(light));float silhouette=fwidth(float(h.i));vec3 color=chroma(tone(light),h.i);',
    // Supersample silhouette pixels rather than blurring the entire image.
    // The rotated four-sample pattern resolves diagonal and curved edges.
    'if(contrast>.075||silhouette>.5){vec2 px=2./uResolution;color=(sampleRay(origin,ray(uv+px*vec2(-.375,-.125)))+sampleRay(origin,ray(uv+px*vec2(.125,-.375)))+sampleRay(origin,ray(uv+px*vec2(.375,.125)))+sampleRay(origin,ray(uv+px*vec2(-.125,.375))))*.25;}',
    'float focusZ=uSphere[0].z+uSphere[0].w*.68;float dz=h.p.z-focusZ;float signedBlur=h.i<0?-.35:(h.i==0?0.:clamp(dz*(dz>0.?.28:.18),-1.,1.));',
    'gl_FragColor=vec4(color,.5+.5*signedBlur);}'
  ].join('\n')
  const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthWrite:false,depthTest:false})
  const geometry=new THREE.PlaneGeometry(2,2);const quad=new THREE.Mesh(geometry,material);quad.frustumCulled=false;scene.add(quad)
  // Separate optical pass: the luminance texture carries signed distance from
  // the focal plane in alpha. The centre remains sharp while both near and far
  // objects acquire a smooth, continuous circle of confusion.
  const target=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false})
  const postScene=new THREE.Scene()
  const postUniforms={uImage:{value:target.texture},uSize:{value:new THREE.Vector2(1,1)}}
  const postMaterial=new THREE.ShaderMaterial({uniforms:postUniforms,vertexShader,depthWrite:false,depthTest:false,fragmentShader:[
    'varying vec2 vUv;uniform sampler2D uImage;uniform vec2 uSize;',
    'void main(){vec4 center=texture2D(uImage,vUv);float signedBlur=center.a*2.-1.,blur=abs(signedBlur);vec2 px=1./uSize;float radius=18.*uSize.y/900.;',
    'vec3 color=center.rgb;float weights=1.;if(blur>.025){',
    'for(int i=0;i<16;i++){float a=float(i)*2.39996323;float rr=sqrt((float(i)+.5)/16.);vec2 offset=vec2(cos(a),sin(a))*rr*radius*blur*px;vec4 tap=texture2D(uImage,vUv+offset);float w=exp(-rr*rr*1.5);color+=tap.rgb*w;weights+=w;}}color/=weights;',
    // A nearby foreground shape spills a little into the focal plane at its edge.
    'vec3 spill=vec3(0.);float sw=0.;for(int j=0;j<8;j++){float a=float(j)*.78539816;vec2 dir=vec2(cos(a),sin(a));vec4 q=texture2D(uImage,vUv+dir*px*radius*.32);float nearBlur=q.a*2.-1.;float w=smoothstep(.34,.64,nearBlur)*smoothstep(.07,.38,nearBlur-signedBlur);spill+=q.rgb*w;sw+=w;}if(sw>.001)color=mix(color,spill/sw,min(.34,sw*.055));',
    'gl_FragColor=vec4(color,1.);}'
  ].join('\n')})
  const screen=new THREE.Mesh(geometry,postMaterial);screen.frustumCulled=false;postScene.add(screen)
  renderer.debug.onShaderError=()=>{throw new Error('Luminous field shader compilation failed')}
  const vp=vec(),textureRotation=new THREE.Quaternion()
  let quality=1.0,lastFrame=0,average=17,lastAdjust=0,goal=1.0,cssW=1,cssH=1
  function applySize(){renderer.setPixelRatio(quality);renderer.setSize(cssW,cssH,false);uniforms.uAspect.value=cssW/cssH;uniforms.uResolution.value.set(renderer.domElement.width,renderer.domElement.height);uniforms.uQuality.value=quality>=1.05?1:quality>=.82?.66:.35;target.setSize(renderer.domElement.width,renderer.domElement.height);postUniforms.uSize.value.set(renderer.domElement.width,renderer.domElement.height)}
  const size=()=>{cssW=Math.max(1,art.clientWidth);cssH=Math.max(1,art.clientHeight);goal=Math.min(Math.max(1.5,devicePixelRatio),2,Math.sqrt(3000000/(cssW*cssH)));quality=Math.min(goal,Math.max(1.15,Math.min(1.5,devicePixelRatio)));applySize();dust.size()}
  const draw=(progress:number,time:number,camZ:number,view:View)=>{
    if(view.travel>.865){dust.draw(time,camZ,view);return}
    const now=performance.now()
    if(lastFrame&&now-lastFrame<250)average=average*.93+(now-lastFrame)*.07
    lastFrame=now
    if(now-lastAdjust>1400){const before=quality;if(average>48)quality=Math.max(Math.min(goal,.85),quality*.94);else if(average<27)quality=Math.min(goal,quality+.10);if(Math.abs(quality-before)>.02)applySize();lastAdjust=now}
    uniforms.uCameraZ.value=camZ;uniforms.uPulse.value=view.pulse;uniforms.uColourAmount.value=view.palette.amount;uniforms.uShadow.value.set(...view.palette.shadow);uniforms.uLight.value.set(...view.palette.light);uniforms.uCore.value.set(...view.palette.core);for(let i=0;i<pieces.length;i++){const p=pieces[i];flightPosition(p,view,vp);uniforms.uSphere.value[i].set(vp.x,vp.y,vp.z,p.radius);textureRotation.copy(p.rotation).premultiply(view.rotation).invert();uniforms.uTexRot.value[i].set(textureRotation.x,textureRotation.y,textureRotation.z,textureRotation.w)}
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(postScene,camera);dust.draw(time,camZ,view)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  const lost=()=>{stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{stop();dust.dispose();geometry.dispose();material.dispose();postMaterial.dispose();target.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
}

/** Software implementation of the same lighting model. Rasterise nearest
 * surfaces in screen bounds; shade the visible surface only. */
function software(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return ()=>{}
  art.append(canvas)
  const pieces=createPieces(),dust=atmosphere(art,pieces),n=pieces.length,radius=pieces.map(p=>p.radius),r2=radius.map(r=>r*r),base=pieces.map(p=>p.rgb[0]*p.rgb[0]),satin=pieces.map(p=>p.finish==='chrome'?1:0)
  const cx=new Float32Array(n),cy=new Float32Array(n),cz=new Float32Array(n)
  const neighbours:number[][]=pieces.map(()=>[])
  const texMatrices=pieces.map(()=>new Float32Array(9)),vp=vec(),tq=new THREE.Quaternion(),tm=new THREE.Matrix4();let pulse=0
  const random=seedRandom(14497),noiseGrid=Float32Array.from({length:64*64*64},()=>random())
  let gradX=0,gradY=0,gradZ=0
  function noise(x:number,y:number,z:number,gradient=false){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),uz=fz*fz*(3-2*fz)
    const x0=ix&63,x1=(ix+1)&63,y0=(iy&63)*64,y1=((iy+1)&63)*64,z0=(iz&63)*4096,z1=((iz+1)&63)*4096
    const a=noiseGrid[x0+y0+z0],b=noiseGrid[x1+y0+z0],c=noiseGrid[x0+y1+z0],d=noiseGrid[x1+y1+z0],e=noiseGrid[x0+y0+z1],g=noiseGrid[x1+y0+z1],k=noiseGrid[x0+y1+z1],m=noiseGrid[x1+y1+z1]
    const h0=a+(b-a)*ux,h1=c+(d-c)*ux,h2=e+(g-e)*ux,h3=k+(m-k)*ux,j0=h0+(h1-h0)*uy,j1=h2+(h3-h2)*uy
    if(gradient){const gx0=(b-a)+(d-c-b+a)*uy,gx1=(g-e)+(m-k-g+e)*uy;gradX=6*fx*(1-fx)*(gx0+(gx1-gx0)*uz);gradY=6*fy*(1-fy)*(h1-h0+(h3-h2-h1+h0)*uz);gradZ=6*fz*(1-fz)*(j1-j0)}
    return j0+(j1-j0)*uz
  }
  let w=1,h=1,focal=1,image=ctx.createImageData(1,1),depth=new Float32Array(1),owner=new Int16Array(1),rayX=new Float32Array(1),rayY=new Float32Array(1),rayZ=new Float32Array(1),snapshot=new Uint8ClampedArray(4),coc=new Float32Array(1),integral=new Float64Array(4)
  let lastRender=-1000,lastQuality=0,settled=true,flightMode=false
  const surfaceLut=new Uint8ClampedArray(256*3),coreLut=new Uint8ClampedArray(256*3)
  function colourLut(palette:Palette){
    for(let i=0;i<256;i++){const v=i/255,a=ramp(.10,.72,v),blend=palette.amount*ramp(.025,.095,v),shadow=.89*Math.pow(v,.62),light=.30+.70*v
      for(let c=0;c<3;c++){const tint=palette.shadow[c]*shadow*(1-a)+palette.light[c]*light*a;surfaceLut[i*3+c]=255*(v+(tint-v)*blend);coreLut[i*3+c]=255*(v+(palette.core[c]*(.78+.22*v)-v)*palette.amount)}}
  }
  function size(high=settled){
    const cw=art.clientWidth,ch=art.clientHeight;if(!cw||!ch)return
    const ratio=flightMode?Math.min(.73,Math.sqrt(480000/(cw*ch))):high?Math.min(1.45,Math.sqrt(1650000/(cw*ch))):Math.min(1,Math.sqrt(870000/(cw*ch)))
    w=Math.max(1,Math.round(cw*ratio));h=Math.max(1,Math.round(ch*ratio));focal=h/(2*Math.tan(39*Math.PI/360))
    canvas.width=w;canvas.height=h;image=ctx.createImageData(w,h);depth=new Float32Array(w*h);owner=new Int16Array(w*h);rayX=new Float32Array(w*h);rayY=new Float32Array(w*h);rayZ=new Float32Array(w*h);snapshot=new Uint8ClampedArray(w*h*4);coc=new Float32Array(w*h);integral=new Float64Array((w+1)*(h+1))
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,px=(x+.5-w*.5)/focal,py=(h*.5-y-.5)/focal,len=Math.hypot(px,py,1);rayX[i]=px/len;rayY[i]=py/len;rayZ[i]=-1/len}
    dust.size();lastRender=-1000
  }
  const tone=(l:number)=>255*Math.pow(clamp(1-Math.exp(-Math.max(.001,l)*1.13),0,1),.60)
  const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
  function shade(i:number,px:number,py:number,pz:number,nx:number,ny:number,nz:number,dx:number,dy:number,dz:number){
    const mat=texMatrices[i],tx=mat[0]*nx+mat[1]*ny+mat[2]*nz,ty=mat[3]*nx+mat[4]*ny+mat[5]*nz,tz=mat[6]*nx+mat[7]*ny+mat[8]*nz,offset=i*3.17
    const broad=noise(tx*5+offset,ty*5+17,tz*5+9)
    if(i===0){const limb=Math.pow(Math.max(0,-(nx*dx+ny*dy+nz*dz)),.65);return 2.35+.52*limb+.09*broad+.30*pulse}
    const lx=cx[0]-px,ly=cy[0]-py,lz=cz[0]-pz,dist=Math.sqrt(lx*lx+ly*ly+lz*lz),inv=1/Math.max(.001,dist),ux=lx*inv,uy=ly*inv,uz=lz*inv
    const nd=nx*ux+ny*uy+nz*uz,angular=clamp(radius[0]*inv*1.16,.13,.98),diffuse=Math.max(0,.5*(nd+Math.sqrt(nd*nd+angular*angular))-.027)
    const gap=Math.max(0,dist-radius[0]),falloff=(4.8+.58*pulse)/(1+gap*gap*.97)
    let visibility=1,ao=1
    for(const j of neighbours[i]){
      const vx=cx[j]-px,vy=cy[j]-py,vz=cz[j]-pz,d2=vx*vx+vy*vy+vz*vz,t=vx*ux+vy*uy+vz*uz,reach=radius[j]+.56
      if(d2<reach*reach){const dl=Math.sqrt(d2),dir=Math.max(0,(nx*vx+ny*vy+nz*vz)/Math.max(.001,dl)),near=Math.max(0,dl-radius[j]);ao*=1-.28*dir*Math.exp(-near*near*8)}
      if(t>.06&&t<dist-radius[0]*.70){const side=Math.sqrt(Math.max(0,d2-t*t)),pen=.25+radius[0]*t*inv*.90;const block=1-smooth(radius[j]-pen,radius[j]+pen,side);visibility*=1-.54*block}
    }
    const hx=ux-dx,hy=uy-dy,hz=uz-dz,hinv=1/Math.max(.0001,Math.sqrt(hx*hx+hy*hy+hz*hz))
    const spec=Math.pow(Math.max(0,(nx*hx+ny*hy+nz*hz)*hinv),satin[i]?8:4)*falloff*(satin[i]?.050:.022)
    const ambient=.011+.024*Math.max(0,ny*.45+nz*.55),lit=(base[i]*(ambient+diffuse*falloff*visibility)+spec*visibility)*Math.max(.3,ao)
    let seed=Math.imul(Math.floor(tx*550),73856093)^Math.imul(Math.floor(ty*550),19349663)^Math.imul(Math.floor(tz*550),83492791);seed=Math.imul(seed^(seed>>>15),2246822519)
    return Math.max(.001,lit*(.98+.04*broad+.008*((seed>>>17&255)/255-.5)))
  }
  function draw(progress:number,time:number,camZ:number,view:View){
    if(view.travel>.865){dust.draw(time,camZ,view);return}
    const start=performance.now(),moving=view.flow>.025||view.activity>.07||pieces.some(p=>p.velocity.lengthSq()>.27);pulse=view.pulse
    const inFlight=view.travel>.015;if(inFlight!==flightMode){flightMode=inFlight;size(!inFlight);lastQuality=start}
    if(start-lastQuality>210&&moving===settled){settled=!moving;size(settled);lastQuality=start}
    if(settled&&view.flow<.01&&start-lastRender<82)return
    lastRender=start
    const data=image.data;owner.fill(-1);depth.fill(Infinity)
    for(let i=0;i<n;i++){const p=pieces[i];flightPosition(p,view,vp);cx[i]=vp.x;cy[i]=vp.y;cz[i]=vp.z;tq.copy(p.rotation).premultiply(view.rotation).invert();tm.makeRotationFromQuaternion(tq);const e=tm.elements,m=texMatrices[i];m[0]=e[0];m[1]=e[4];m[2]=e[8];m[3]=e[1];m[4]=e[5];m[5]=e[9];m[6]=e[2];m[7]=e[6];m[8]=e[10]}
    for(let i=1;i<n;i++){
      const near=neighbours[i];near.length=0
      const a=pieces[i].position,dist=a.distanceTo(pieces[0].position)
      for(let j=1;j<n;j++)if(j!==i&&a.distanceTo(pieces[j].position)<dist+radius[i]+radius[j]+.65)near.push(j)
    }
    for(let i=0;i<n;i++){
      const x=cx[i],y=cy[i],z=cz[i],r=radius[i],dist=camZ-z;if(dist<=r+.035)continue
      const px=w*.5+x*focal/dist,py=h*.5-y*focal/dist,screenR=focal*r/(dist-r)*1.17
      const minX=Math.max(0,Math.floor(px-screenR)),maxX=Math.min(w-1,Math.ceil(px+screenR)),minY=Math.max(0,Math.floor(py-screenR)),maxY=Math.min(h-1,Math.ceil(py+screenR))
      const wx=-x,wy=-y,wz=dist,c=wx*wx+wy*wy+wz*wz-r*r
      for(let yPix=minY;yPix<=maxY;yPix++)for(let k=yPix*w+minX;k<=yPix*w+maxX;k++){
        const b=rayX[k]*wx+rayY[k]*wy+rayZ[k]*wz,disc=b*b-c;if(disc<0)continue
        const t=-b-Math.sqrt(disc);if(t>0&&t<depth[k]){depth[k]=t;owner[k]=i}
      }
    }
    for(let k=0;k<owner.length;k++){
      const i=owner[k],j=k*4
      if(i<0){coc[k]=-.35;data[j]=data[j+1]=data[j+2]=7;data[j+3]=255;continue}
      const d=depth[k],dx=rayX[k],dy=rayY[k],dz=rayZ[k],px=dx*d,py=dy*d,pz=camZ+dz*d,inv=1/radius[i]
      const nx=(px-cx[i])*inv,ny=(py-cy[i])*inv,nz=(pz-cz[i])*inv
      const dzFocus=pz-(cz[0]+radius[0]*.68);coc[k]=i===0?0:clamp(dzFocus*(dzFocus>0?.28:.18),-1,1)
      const v=tone(shade(i,px,py,pz,nx,ny,nz,dx,dy,dz))
      data[j]=data[j+1]=data[j+2]=v;data[j+3]=255
    }
    // Depth-dependent display-space bokeh. Three weighted, integral-image
    // kernels approximate a smooth Gaussian without expensive repeated raycasts.
    snapshot.set(data)
    const stride=w+1,rmax=18*h/900
    for(let y=0;y<h;y++){
      let sum=0;const prev=y*stride,at=(y+1)*stride
      for(let x=0;x<w;x++){sum+=snapshot[(y*w+x)*4];integral[at+x+1]=integral[prev+x+1]+sum}
    }
    function box(x:number,y:number,r:number){
      const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1)
      return (integral[y1*stride+x1]-integral[y0*stride+x1]-integral[y1*stride+x0]+integral[y0*stride+x0])/Math.max(1,(x1-x0)*(y1-y0))
    }
    const spillOffset=Math.max(1,Math.round(rmax*.32)),coloured=view.palette.amount>.001
    if(coloured)colourLut(view.palette)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=y*w+x,j=k*4,i=owner[k],signed=coc[k],r=Math.abs(signed)*rmax
      let value=snapshot[j]
      if(r>.75){
        const r1=Math.max(1,Math.round(r*.42)),r2=Math.max(1,Math.round(r*.83)),r3=Math.max(1,Math.round(r*1.2))
        const blurred=box(x,y,r1)*.48+box(x,y,r2)*.37+box(x,y,r3)*.15
        value+=(blurred-value)*Math.min(1,r)
      }else if(x>0&&x<w-1&&y>0&&y<h-1&&(owner[k-1]!==i||owner[k+1]!==i||owner[k-w]!==i||owner[k+w]!==i)){
        value=value*.76+(snapshot[(k-1)*4]+snapshot[(k+1)*4]+snapshot[(k-w)*4]+snapshot[(k+w)*4])*.06
      }
      if(signed<.49&&x>=spillOffset&&x<w-spillOffset&&y>=spillOffset&&y<h-spillOffset){
        const p0=k-spillOffset,p1=k+spillOffset,p2=k-w*spillOffset,p3=k+w*spillOffset
        let weight=0,spill=0
        for(let d=0;d<4;d++){
          const p=d===0?p0:d===1?p1:d===2?p2:p3,foreground=coc[p]
          if(foreground>.34&&foreground-signed>.08){const v=smooth(.34,.64,foreground)*smooth(.08,.38,foreground-signed);weight+=v;spill+=snapshot[p*4]*v}
        }
        if(weight>0)value+=(spill/weight-value)*Math.min(.32,weight*.09)
      }
      if(coloured){const lut=i===0?coreLut:surfaceLut,q=clamp(Math.round(value),0,255)*3;data[j]=lut[q];data[j+1]=lut[q+1];data[j+2]=lut[q+2]}
      else data[j]=data[j+1]=data[j+2]=value
    }
    ctx.putImageData(image,0,0);dust.draw(time,camZ,view)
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

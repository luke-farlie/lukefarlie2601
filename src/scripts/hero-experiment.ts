import * as THREE from 'three'

// Original zero-gravity material study: optical glass and soft-touch graphite spheres.
type Kind='orb'
type Finish='glass'|'silicone'|'chrome'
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
const layout:[number,number,number,number,Finish,number][]=[
  [-2.85,.48,-1.65,.57,'glass',0xffffff],[-1.98,1.00,-.75,.52,'silicone',0xd3d3d3],
  [-1.56,.18,1.13,.66,'glass',0xffffff],[-.66,.89,.54,.59,'chrome',0xffffff],
  [.32,.30,1.86,.56,'silicone',0xa5a5a5],[1.23,.70,.75,.73,'chrome',0xffffff],
  [2.22,.11,.00,.66,'glass',0xffffff],[2.99,-.38,-1.50,.43,'silicone',0xe2e2e2],
  [-2.26,-.60,.59,.54,'chrome',0xffffff],[-.76,-.82,.03,.66,'silicone',0xc9c9c9],
  [.16,-.57,1.83,.49,'glass',0xffffff],[1.02,-.80,.67,.62,'glass',0xffffff],
  [1.91,-.65,-.17,.50,'silicone',0xe7e7e7],[-.03,1.51,-1.05,.43,'silicone',0xf1f1f1],
  [.75,1.29,-1.80,.52,'glass',0xffffff],[-1.34,1.37,-2.01,.34,'glass',0xffffff],
  [2.41,.99,-1.55,.40,'silicone',0xd5d5d5],[-2.80,1.10,-1.92,.29,'chrome',0xffffff],
  [-3.45,.07,-.91,.28,'glass',0xffffff],[-1.94,-1.20,-1.35,.37,'glass',0xffffff],
  [-.65,-1.37,-1.72,.35,'chrome',0xffffff],[.30,-1.46,-.46,.34,'silicone',0x8c8c8c],
  [1.54,-1.19,-1.62,.35,'silicone',0xc9c9c9],[2.77,1.28,-2.01,.26,'glass',0xffffff],
  [3.47,.38,-1.06,.26,'chrome',0xffffff],[2.79,-1.30,-1.80,.27,'glass',0xffffff],
  [-2.83,-1.54,-1.87,.29,'silicone',0x777777],[.18,2.17,-1.99,.24,'glass',0xffffff],
  [-3.53,1.07,-2.38,.19,'chrome',0xffffff],[1.94,-1.97,-1.41,.30,'silicone',0x959595],
  [-.96,.24,-1.75,.48,'silicone',0xededed],[.70,.05,-2.02,.46,'glass',0xffffff],
  [-.28,.26,-.39,.41,'chrome',0xffffff],[1.44,.22,1.92,.40,'glass',0xffffff],
  [-.45,-.32,2.34,.39,'chrome',0xffffff],[2.58,.35,-2.25,.34,'silicone',0x888888]
]
function createPieces(){
  const random=seedRandom()
  return layout.map(([x,y,z,r,finish,color]):Piece=>{
    const col=new THREE.Color(color).convertLinearToSRGB(),home=vec(x,y,z),q=new THREE.Quaternion()
    const mass=Math.max(.10,r*r*r*4.0*(finish==='chrome'?1.6:finish==='glass'?1.3:1))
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

// Analytic GPU ray renderer. Reflections and transmission actually see the
// surrounding spheres, rather than all wearing the same static environment map.
function webgl(shell:HTMLElement,stage:HTMLElement,art:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'high-performance'})
  renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;art.append(renderer.domElement)
  const pieces=createPieces(),count=pieces.length,scene=new THREE.Scene(),camera=new THREE.Camera()
  const uniforms={uSphere:{value:pieces.map(()=>new THREE.Vector4())},uMat:{value:pieces.map(p=>new THREE.Vector2(p.finish==='glass'?1:p.finish==='chrome'?2:0,p.rgb[0]))},uCameraZ:{value:10.8},uAspect:{value:1},uResolution:{value:new THREE.Vector2(1,1)},uQuality:{value:1}}
  const vertexShader='varying vec2 vRayUv;void main(){vRayUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}'
  const fragmentShader=[
    '#define N '+count,
    'varying vec2 vRayUv;uniform vec4 uSphere[N];uniform vec2 uMat[N];uniform float uCameraZ,uAspect,uQuality;uniform vec2 uResolution;',
    'struct Hit{float t;int i;vec3 p;vec3 n;};',
    'float panel(vec3 d,vec3 p,vec2 size,float power){vec3 n=normalize(p),u=normalize(cross(vec3(0.,1.,0.),n)),v=cross(n,u);float f=dot(n,d);if(f<.03)return 0.;vec2 q=abs(vec2(dot(d,u),dot(d,v)))*length(p)*2./(f*size);vec2 r=max(q-vec2(.91),vec2(0.));float corner=length(r);float e=1.-smoothstep(.01,.11,corner);float edge=1.-smoothstep(.76,1.01,max(q.x,q.y));float diffuser=.72+.28*exp(-dot(q,q)*.38);return power*e*edge*diffuser;}',
    'float environment(vec3 d){float l=.002+.009*max(d.y,0.);',
    'l+=panel(d,vec3(-4.,6.,4.),vec2(7.,3.8),5.0);l+=panel(d,vec3(0.1,7.,2.),vec2(3.8,4.6),5.7);l+=panel(d,vec3(4.5,5.,3.),vec2(3.0,4.0),5.2);',
    'l+=panel(d,vec3(5.,.4,3.),vec2(1.4,5.),3.2);l+=panel(d,vec3(-5.,.5,-3.),vec2(2.,4.),2.1);l+=panel(d,vec3(0.,-5.,3.),vec2(4.5,.9),2.4);',
    'l+=panel(d,vec3(-2.,2.3,-6.),vec2(3.4,3.0),3.5);l+=panel(d,vec3(2.5,-1.4,-5.5),vec2(1.5,3.1),2.4);return l;}',
    'Hit traceSphereHit(vec3 o,vec3 d,int skip){float best=100.;int id=-1;for(int j=0;j<N;j++){if(j==skip)continue;vec4 s=uSphere[j];vec3 oc=o-s.xyz;float b=dot(d,oc),c=dot(oc,oc)-s.w*s.w,disc=b*b-c;if(disc<0.)continue;float t=-b-sqrt(disc);if(t>.003&&t<best){id=j;best=t;}}vec3 p=o+d*best;vec3 n=id<0?vec3(0.):normalize(p-uSphere[max(id,0)].xyz);return Hit(best,id,p,n);}',
    'float softDiffuse(float c,float width){return max(0.,.5*(c+sqrt(c*c+width*width))-.5*width*.28);}',
    'float matte(Hit h){vec3 n=h.n;float key=softDiffuse(dot(n,normalize(vec3(-.39,.70,.60))),.22),fill=softDiffuse(dot(n,normalize(vec3(.66,.12,.74))),.17),rim=softDiffuse(dot(n,normalize(vec3(.18,.57,-.80))),.15);float ao=1.;',
    'for(int j=0;j<N;j++){if(j==h.i||uMat[j].x>0.5)continue;vec4 s=uSphere[j];vec3 delta=s.xyz-h.p;float d=length(delta);if(d<s.w+.75){float c=max(0.,dot(n,delta/max(d,.001)));float gap=max(0.,d-s.w);ao*=1.-.45*c*exp(-gap*gap*7.);}}',
    'float g=uMat[h.i].y;return g*g*(.022+1.78*key+.24*fill+.68*rim)*max(.28,ao);}',
    'void lens(Hit h,vec3 d,out vec3 exitP,out vec3 exitD,out float f,out float ef){float cosI=clamp(-dot(d,h.n),0.,1.);f=.039+.961*pow(1.-cosI,5.);vec3 inside=refract(d,h.n,1./1.49);float travelDistance=-2.*uSphere[h.i].w*dot(inside,h.n);exitP=h.p+inside*travelDistance;vec3 normal=normalize(exitP-uSphere[h.i].xyz);exitD=refract(inside,-normal,1.49);if(dot(exitD,exitD)<.001)exitD=reflect(inside,normal);exitD=normalize(exitD);ef=.039+.961*pow(1.-clamp(dot(exitD,normal),0.,1.),5.);}',
    'float transport(vec3 o,vec3 d,int skip){float power=1.,light=0.;for(int bounce=0;bounce<5;bounce++){Hit h=traceSphereHit(o,d,skip);if(h.i<0)return light+power*environment(d);float kind=uMat[h.i].x;if(kind<.5)return light+power*matte(h);vec3 r=reflect(d,h.n);if(kind>1.5){power*=.91;d=r;o=h.p+d*.004;skip=h.i;continue;}vec3 e,t;float f,ef;lens(h,d,e,t,f,ef);light+=power*f*environment(r);power*=max(.02,(1.-f)*(1.-ef)*.985);d=t;o=e+d*.004;skip=h.i;}return light+power*environment(d)*.87;}',
    'float shade(Hit h,vec3 d){float kind=uMat[h.i].x;if(kind<.5)return matte(h);vec3 r=reflect(d,h.n);if(kind>1.5)return .97*transport(h.p+r*.004,r,h.i);vec3 e,t;float f,ef;lens(h,d,e,t,f,ef);float reflected=transport(h.p+r*.004,r,h.i);float transmitted=transport(e+t*.004,t,h.i);float internalLight=0.;if(ef>.055&&uQuality>.7){vec3 inside=refract(d,h.n,1./1.49),en=normalize(e-uSphere[h.i].xyz),bounce=reflect(inside,en);float l=-2.*uSphere[h.i].w*dot(bounce,en);vec3 e2=e+bounce*l,n2=normalize(e2-uSphere[h.i].xyz);vec3 t2=refract(bounce,-n2,1.49);if(dot(t2,t2)>.005)internalLight=transport(e2+normalize(t2)*.004,normalize(t2),h.i);}return f*reflected+(1.-f)*(1.-ef)*transmitted+(1.-f)*ef*.82*internalLight;}',
    'vec2 sampleRay(vec3 o,vec3 d){Hit h=traceSphereHit(o,d,-1);if(h.i<0)return vec2(0.0);return vec2(shade(h,d),1.0);}',
    'vec3 cameraRay(vec2 uv){return normalize(vec3(uv.x*uAspect*.3541186,uv.y*.3541186,-1.));}',
    'float displayTone(float l){return sqrt(clamp(1.-exp(-max(0.,l)*1.13),0.,1.));}',
    'void main(){vec2 uv=vRayUv*2.-1.;vec3 origin=vec3(0.,0.,uCameraZ),dir=cameraRay(uv);Hit h=traceSphereHit(origin,dir,-1);float light=h.i<0?0.:shade(h,dir),alpha=h.i<0?0.:1.;',
    // Anti-alias high-contrast glass/reflection boundaries with two targeted subpixel rays.
    'float tone=displayTone(light);float edge=fwidth(tone)+fwidth(alpha);if(uQuality>.5&&edge>.19){vec2 dp=vec2(.62,.62)/uResolution;vec2 s1=sampleRay(origin,cameraRay(uv+dp));vec2 s2=sampleRay(origin,cameraRay(uv-dp));light=(light+s1.x+s2.x)/3.;alpha=(alpha+s1.y+s2.y)/3.;}',
    // Aperture blur only affects out-of-focus foreground and background spheres.
    'if(h.i>=0){float defocus=abs(h.p.z-.57);if(defocus>1.25&&uQuality>.65){float t=(uCameraZ-.57)/-dir.z;vec3 focus=origin+dir*t;vec2 pattern=fract(gl_FragCoord.xy*.5)*2.-1.;vec3 o=origin+vec3((pattern+vec2(.3,-.3))*.085,0.);vec2 s=sampleRay(o,normalize(focus-o));light=mix(light,s.x,.31);alpha=mix(alpha,s.y,.31);}}',
    'gl_FragColor=vec4(vec3(displayTone(light/max(alpha,.01))),alpha);}'
  ].join('\n')
  const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,depthTest:false})
  const geometry=new THREE.PlaneGeometry(2,2);const quad=new THREE.Mesh(geometry,material);quad.frustumCulled=false;scene.add(quad)
  renderer.debug.onShaderError=()=>{throw new Error('Optical shader compilation failed')}
  // Render at near-native Retina density when feasible. The quality controller
  // responds to real frame cadence rather than forcing a fixed blurry low resolution.
  let quality=1.0,lastFrame=0,average=17,lastAdjust=0,goal=1.0,cssW=1,cssH=1
  function applySize(){renderer.setPixelRatio(quality);renderer.setSize(cssW,cssH,false);uniforms.uAspect.value=cssW/cssH;uniforms.uResolution.value.set(renderer.domElement.width,renderer.domElement.height);uniforms.uQuality.value=quality>=1.05?1:quality>=.82?.66:.35}
  const size=()=>{
    cssW=Math.max(1,art.clientWidth);cssH=Math.max(1,art.clientHeight)
    goal=Math.min(Math.max(1.35,devicePixelRatio),1.8,Math.sqrt(2200000/(cssW*cssH)))
    quality=Math.min(goal,Math.max(1.0,Math.min(1.35,devicePixelRatio)));applySize()
  }
  const draw=(progress:number,time:number,camZ:number)=>{
    const now=performance.now()
    if(lastFrame&&now-lastFrame<250)average=average*.93+(now-lastFrame)*.07
    lastFrame=now
    if(now-lastAdjust>1400){
      const before=quality
      if(average>42)quality=Math.max(.70,quality*.88)
      else if(average<25)quality=Math.min(goal,quality+.10)
      if(Math.abs(quality-before)>.02)applySize()
      lastAdjust=now
    }
    uniforms.uCameraZ.value=camZ;for(let i=0;i<pieces.length;i++){const p=pieces[i];uniforms.uSphere.value[i].set(p.position.x,p.position.y,p.position.z,p.radius)}
    renderer.render(scene,camera)
  }
  const stop=createMotion(art,stage,shell,pieces,draw,size)
  art.dataset.ready='';art.dataset.engine='webgl'
  const lost=()=>{stop();art.removeAttribute('data-ready')}
  renderer.domElement.addEventListener('webglcontextlost',lost)
  return ()=>{stop();geometry.dispose();material.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);renderer.dispose();renderer.domElement.remove();art.removeAttribute('data-ready');art.removeAttribute('data-engine')}
}

// Analytic glass fallback: trace rays through the front and rear curved surfaces.
// This uses the same world positions and physical spheres as WebGL, including real
// Snell refraction, Fresnel reflection and intersection with neighbouring opaque balls.
type Softbox={nx:number;ny:number;nz:number;ux:number;uy:number;uz:number;vx:number;vy:number;vz:number;halfW:number;halfH:number;strength:number}
function softboxes(){
  const entries:[number,number,number,number,number,number][]=[
    [-4,6,4,7,3.8,5.0],[.1,7,2,3.8,4.6,5.7],[4.5,5,3,3,4,5.2],[5,.4,3,1.4,5,3.2],[-5,.5,-3,2,4,2.1],[0,-5,3,4.5,.9,2.4],[-2,2.3,-6,3.4,3,3.5],[2.5,-1.4,-5.5,1.5,3.1,2.4]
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
  pieces.forEach((p,i)=>{radius[i]=p.radius;r2[i]=p.radius*p.radius;glass[i]=p.finish==='glass'?1:p.finish==='chrome'?2:0;base[i]=p.rgb[0]*.30+p.rgb[1]*.59+p.rgb[2]*.11})
  let w=1,h=1,focal=1,image=ctx.createImageData(1,1),depth=new Float32Array(1),owner=new Int16Array(1),rayX=new Float32Array(1),rayY=new Float32Array(1),rayZ=new Float32Array(1),snapshot=new Uint8ClampedArray(4)
  let lastRender=-1000,lastQuality=0,settled=true,qualityRatio=.85
  function size(high=settled){
    const cw=art.clientWidth,ch=art.clientHeight;if(!cw||!ch)return
    const ratio=high?Math.min(1.5,Math.sqrt(1130000/(cw*ch))):Math.min(qualityRatio,Math.sqrt(680000/(cw*ch)))
    w=Math.max(1,Math.round(cw*ratio));h=Math.max(1,Math.round(ch*ratio));focal=h/(2*Math.tan(39*Math.PI/360))
    canvas.width=w;canvas.height=h;image=ctx.createImageData(w,h);depth=new Float32Array(w*h);owner=new Int16Array(w*h);rayX=new Float32Array(w*h);rayY=new Float32Array(w*h);rayZ=new Float32Array(w*h);snapshot=new Uint8ClampedArray(w*h*4)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,px=(x+.5-w*.5)/focal,py=(h*.5-y-.5)/focal,len=Math.hypot(px,py,1)
      rayX[i]=px/len;rayY[i]=py/len;rayZ[i]=-1/len
    }
  }
  function env(x:number,y:number,z:number){
    let light=.002+.009*Math.max(0,y)
    for(const p of panels){
      const dot=x*p.nx+y*p.ny+z*p.nz
      if(dot<=.05)continue
      const u=Math.abs(x*p.ux+y*p.uy+z*p.uz)/(dot*p.halfW),v=Math.abs(x*p.vx+y*p.vy+z*p.vz)/(dot*p.halfH)
      const corner=Math.hypot(Math.max(0,u-.91),Math.max(0,v-.91)),c=clamp((.11-corner)/.10,0,1),t=clamp((1.01-Math.max(u,v))/.25,0,1)
      const diffuser=.72+.28*Math.exp(-(u*u+v*v)*.38);light+=p.strength*c*c*(3-2*c)*t*t*(3-2*t)*diffuser
    }
    return light
  }
  const display=(v:number)=>255*Math.sqrt(clamp(1-Math.exp(-Math.max(0,v)*1.1),0,1))
  const softDiffuse=(c:number,w:number)=>Math.max(0,.5*(c+Math.sqrt(c*c+w*w))-.14*w)
  function matte(i:number,nx:number,ny:number,nz:number,px:number,py:number,pz:number){
    const key=softDiffuse(-.40*nx+.68*ny+.61*nz,.22),fill=softDiffuse(.66*nx+.12*ny+.74*nz,.17),rim=softDiffuse(.18*nx+.57*ny-.80*nz,.15)
    let ao=1
    for(let j=0;j<n;j++){if(j===i||glass[j])continue;const dx=cx[j]-px,dy=cy[j]-py,dz=cz[j]-pz,d2=dx*dx+dy*dy+dz*dz,reach=radius[j]+.7
      if(d2<reach*reach){const d=Math.sqrt(d2),dir=Math.max(0,(nx*dx+ny*dy+nz*dz)/Math.max(.001,d)),gap=Math.max(0,d-radius[j]);ao*=1-.45*dir*Math.exp(-gap*gap*7)}
    }
    return base[i]*base[i]*(.022+1.78*key+.24*fill+.68*rim)*Math.max(.28,ao)
  }
  function through(x:number,y:number,z:number,dx:number,dy:number,dz:number,exclude:number){
    let light=0,power=1
    for(let bounce=0;bounce<5;bounce++){
      let nearest=100,hit=-1
      for(let j=0;j<n;j++){
        if(j===exclude)continue
        const ox=x-cx[j],oy=y-cy[j],oz=z-cz[j],b=dx*ox+dy*oy+dz*oz,c=ox*ox+oy*oy+oz*oz-r2[j],disc=b*b-c
        if(disc<0)continue
        const t=-b-Math.sqrt(disc);if(t>.003&&t<nearest){nearest=t;hit=j}
      }
      if(hit<0)return light+power*env(dx,dy,dz)
      const px=x+dx*nearest,py=y+dy*nearest,pz=z+dz*nearest,inv=1/radius[hit]
      const nx=(px-cx[hit])*inv,ny=(py-cy[hit])*inv,nz=(pz-cz[hit])*inv
      if(!glass[hit])return light+power*matte(hit,nx,ny,nz,px,py,pz)
      const cos=clamp(-(dx*nx+dy*ny+dz*nz),0,1),rx=dx+2*cos*nx,ry=dy+2*cos*ny,rz=dz+2*cos*nz
      if(glass[hit]===2){
        power*=.91;dx=rx;dy=ry;dz=rz;x=px+dx*.004;y=py+dy*.004;z=pz+dz*.004;exclude=hit;continue
      }
      const f=.039+.961*Math.pow(1-cos,5),eta=1/1.49,k=Math.sqrt(Math.max(0,1-eta*eta*(1-cos*cos))),b=eta*cos-k
      const ix=dx*eta+b*nx,iy=dy*eta+b*ny,iz=dz*eta+b*nz,travel=-2*radius[hit]*(ix*nx+iy*ny+iz*nz)
      const x2=px+ix*travel,y2=py+iy*travel,z2=pz+iz*travel,ex=(x2-cx[hit])*inv,ey=(y2-cy[hit])*inv,ez=(z2-cz[hit])*inv
      const c2=clamp(ix*ex+iy*ey+iz*ez,0,1),q=1-1.49*1.49*(1-c2*c2)
      light+=power*f*env(rx,ry,rz)
      if(q<0)return light+power*(1-f)*env(rx,ry,rz)
      const m=Math.sqrt(q)-1.49*c2,ef=.039+.961*Math.pow(1-Math.sqrt(q),5)
      dx=1.49*ix+m*ex;dy=1.49*iy+m*ey;dz=1.49*iz+m*ez
      power*=Math.max(.02,(1-f)*(1-ef)*.985);x=x2+dx*.004;y=y2+dy*.004;z=z2+dz*.004;exclude=hit
    }
    return light+power*env(dx,dy,dz)*.87
  }
  function optical(i:number,px:number,py:number,pz:number,nx:number,ny:number,nz:number,dx:number,dy:number,dz:number){
    const cos=clamp(-(dx*nx+dy*ny+dz*nz),0,1),f=.039+.961*Math.pow(1-cos,5),rx=dx+2*cos*nx,ry=dy+2*cos*ny,rz=dz+2*cos*nz
    const reflection=through(px+rx*.004,py+ry*.004,pz+rz*.004,rx,ry,rz,i)
    if(glass[i]===2)return reflection*.96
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
    return reflection*f+transmission*(1-f)*(1-exitF)+env(rx,ry,rz)*exitF*.13
  }
  // Trace extra subpixel rays only at high-contrast edges, preserving the clean
  // silhouette and refractive highlights without oversampling empty pixels.
  function subpixel(x:number,y:number,camZ:number){
    const uu=(x-w*.5)/focal,vv=(h*.5-y)/focal,len=Math.hypot(uu,vv,1),dx=uu/len,dy=vv/len,dz=-1/len
    let near=100,hit=-1
    for(let j=0;j<n;j++){const wx=-cx[j],wy=-cy[j],wz=camZ-cz[j],b=dx*wx+dy*wy+dz*wz,c=wx*wx+wy*wy+wz*wz-r2[j],disc=b*b-c;if(disc<0)continue;const t=-b-Math.sqrt(disc);if(t>0&&t<near){near=t;hit=j}}
    if(hit<0)return -1
    const px=dx*near,py=dy*near,pz=camZ+dz*near,inv=1/radius[hit],nx=(px-cx[hit])*inv,ny=(py-cy[hit])*inv,nz=(pz-cz[hit])*inv
    return display(glass[hit]?optical(hit,px,py,pz,nx,ny,nz,dx,dy,dz):matte(hit,nx,ny,nz,px,py,pz))
  }
  function draw(progress:number,time:number,camZ:number){
    const start=performance.now(),moving=pieces.some(p=>p.velocity.lengthSq()>.105)
    // Reduce cost only while pieces are actively colliding; restore the HD image as they settle.
    if(start-lastQuality>170&&moving===settled){settled=!moving;size(settled);lastQuality=start;lastRender=-1000}
    if(settled&&start-lastRender<150)return
    lastRender=start;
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
    // Depth-of-field falloff: subtle optical softness on the far/near layers.
    snapshot.set(data)
    if(settled){
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const k=y*w+x,j=k*4,i=owner[k]
        if(i<0&&owner[k+1]<0&&owner[k-1]<0&&owner[k+w]<0&&owner[k-w]<0)continue
        const a=snapshot[j+3],tone=snapshot[j]
        if(Math.abs(tone-snapshot[j+4])<52&&Math.abs(tone-snapshot[j-4])<52&&Math.abs(tone-snapshot[j-w*4])<52&&Math.abs(tone-snapshot[j+w*4])<52&&a===snapshot[j+7]&&a===snapshot[j-1]&&a===snapshot[j-w*4+3]&&a===snapshot[j+w*4+3])continue
        const v1=subpixel(x+.22,y+.22,camZ),v2=subpixel(x+.78,y+.78,camZ),count=(a?1:0)+(v1>=0?1:0)+(v2>=0?1:0)
        if(!count){data[j+3]=0;continue}
        const value=((a?tone:0)+Math.max(0,v1)+Math.max(0,v2))/count;data[j]=value;data[j+1]=value;data[j+2]=value;data[j+3]=Math.round(count/3*255)
      }
      snapshot.set(data)
    }
    for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
      const k=y*w+x,i=owner[k];if(i<0)continue
      const z=cz[i],defocus=Math.abs(z-.46);if(defocus<1.30)continue
      const mix=clamp((defocus-1.3)*.22,0,.36),d=defocus>2.0?2:1,a=k*4
      const p1=(k-d)*4,p2=(k+d)*4,p3=(k-d*w)*4,p4=(k+d*w)*4
      for(let channel=0;channel<4;channel++)data[a+channel]=snapshot[a+channel]*(1-mix)+(snapshot[p1+channel]+snapshot[p2+channel]+snapshot[p3+channel]+snapshot[p4+channel])*.25*mix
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

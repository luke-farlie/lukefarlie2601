// A toroidal, CMS-driven gallery. Only the nearest instance of each entry is
// keyboard accessible; extra visual copies are recycled at the viewport edges.
type Point = {x:number;y:number}
type Tile = {el:HTMLLIElement;x:number;y:number;width:number;height:number;copies:Map<string,HTMLLIElement>}
const clamp = (n:number,lo:number,hi:number) => Math.min(hi,Math.max(lo,n))
const mod = (n:number,p:number) => ((n%p)+p)%p
const wrap = (n:number,p:number) => mod(n+p/2,p)-p/2
let active:HTMLElement|undefined
let dispose: (()=>void)|undefined

function mount(){
  const root=document.querySelector<HTMLElement>('section[data-lab-canvas]')
  if(root===active)return
  dispose?.();dispose=undefined;active=root??undefined
  if(!root)return
  const field=root.querySelector<HTMLElement>('[data-lab-field]')
  const list=root.querySelector<HTMLUListElement>('[data-lab-tiles]')
  if(!field||!list)return
  const elements=Array.from(list.querySelectorAll<HTMLLIElement>('[data-lab-tile]'))
  if(!elements.length)return
  const out=root.querySelector<HTMLButtonElement>('[data-lab-out]')!
  const reset=root.querySelector<HTMLButtonElement>('[data-lab-reset]')!
  const plus=root.querySelector<HTMLButtonElement>('[data-lab-in]')!
  const events=new AbortController(),signal=events.signal
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const count=elements.length,rows=Math.max(1,Math.round(Math.sqrt(count*.85))),cols=Math.ceil(count/rows)
  const periodX=Math.max(440,cols*440),periodY=rows*334
  const tiles:Tile[]=[]
  let index=0
  for(let row=0;row<rows;row++){
    const rowCount=Math.floor(count/rows)+(row<count%rows?1:0)
    for(let col=0;col<rowCount;col++){
      const el=elements[index]
      const width=[352,318,390,336,374,358,328][index%7]
      const stagger=(row%2?27:-17)+[0,25,-25,16,-10][col%5]
      const x=(col+.5)*periodX/rowCount+(row%2?periodX/rowCount*.15:0)
      const y=(row+.5)*334+stagger
      el.style.width=width+'px'
      tiles.push({el,x:mod(x,periodX),y:mod(y,periodY),width,height:width*9/16+42,copies:new Map()})
      index++
    }
  }
  let w=1,h=1,home=1,zoom=1,cameraX=periodX*.42,cameraY=periodY*.31
  let raf=0,last=0,vx=0,vy=0,coasting=false
  let dragging=false,suppressUntil=0,lastMove=0
  const pointers=new Map<number,Point>()
  let down:Point|undefined
  const local=(p:Point):Point=>{const r=field.getBoundingClientRect();return {x:p.x-r.left,y:p.y-r.top}}
  const boundCamera=()=>{cameraX=mod(cameraX,periodX);cameraY=mod(cameraY,periodY)}
  const minZoom=()=>home*.55,maxZoom=()=>home*1.85
  const place=(el:HTMLLIElement,t:Tile,x:number,y:number)=>{
    el.style.transform='translate3d('+((x-t.width*zoom/2).toFixed(2))+'px,'+((y-t.height*zoom/2).toFixed(2))+'px,0) scale('+zoom.toFixed(4)+')'
  }
  function render(){
    const pw=periodX*zoom,ph=periodY*zoom
    for(const t of tiles){
      const x=w/2+wrap(t.x-cameraX,periodX)*zoom,y=h/2+wrap(t.y-cameraY,periodY)*zoom
      place(t.el,t,x,y)
      // Search only repeat instances intersecting the viewport plus a small
      // overscan, not a huge permanent tiled DOM.
      const marginX=t.width*zoom/2+80,marginY=t.height*zoom/2+80
      const i0=Math.ceil((-marginX-x)/pw),i1=Math.floor((w+marginX-x)/pw)
      const j0=Math.ceil((-marginY-y)/ph),j1=Math.floor((h+marginY-y)/ph)
      const keep=new Set<string>()
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        if(!i&&!j)continue
        const key=i+':'+j;keep.add(key)
        let clone=t.copies.get(key)
        if(!clone){
          clone=t.el.cloneNode(true) as HTMLLIElement
          clone.removeAttribute('data-lab-tile');clone.setAttribute('data-lab-copy','')
          clone.setAttribute('aria-hidden','true')
          clone.querySelector('a')?.setAttribute('tabindex','-1')
          list!.appendChild(clone);t.copies.set(key,clone)
        }
        place(clone,t,x+i*pw,y+j*ph)
      }
      for(const [key,clone] of t.copies)if(!keep.has(key)){clone.remove();t.copies.delete(key)}
    }
    reset.textContent=Math.round(zoom/home*100)+'%'
    out.disabled=zoom<=minZoom()+.001;plus.disabled=zoom>=maxZoom()-.001
  }
  function pan(dx:number,dy:number){
    cameraX-=dx/zoom;cameraY-=dy/zoom;boundCamera()
  }
  function zoomTo(next:number,x=w/2,y=h/2){
    next=clamp(next,minZoom(),maxZoom())
    cameraX+=(x-w/2)*(1/zoom-1/next)
    cameraY+=(y-h/2)*(1/zoom-1/next)
    zoom=next;boundCamera()
  }
  function tick(now:number){
    raf=0
    if(coasting){
      const dt=last?Math.min(32,now-last):16.67
      pan(vx*dt,vy*dt)
      const friction=Math.pow(.91,dt/16.67);vx*=friction;vy*=friction
      if(Math.hypot(vx,vy)<.012)coasting=false
    }
    last=now;render()
    if(coasting)raf=requestAnimationFrame(tick)
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(tick)}
  function stop(){coasting=false;vx=vy=0;last=0}
  function resize(){
    const old=home
    w=Math.max(1,field!.clientWidth);h=Math.max(1,field!.clientHeight)
    home=w<600?.72:w<900?.84:1
    zoom=clamp(zoom*home/old,minZoom(),maxZoom())
    render()
  }
  function resetView(){
    stop();zoom=home;cameraX=periodX*.42;cameraY=periodY*.31;schedule()
  }
  function startDrag(){
    dragging=true;field!.setAttribute('data-dragging','')
  }
  field.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0&&e.button!==1)return
    if(!pointers.size){
      stop();dragging=false;suppressUntil=0;down={x:e.clientX,y:e.clientY};lastMove=performance.now()
    }
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(pointers.size>1){startDrag();vx=vy=0}
    if(e.button===1)e.preventDefault()
  },{signal})
  window.addEventListener('pointermove',e=>{
    const previous=pointers.get(e.pointerId)
    if(!previous)return
    const old=[...pointers.values()]
    const p={x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,p)
    if(pointers.size>=2){
      const next=[...pointers.values()]
      const a=old[0],b=old[1],c=next[0],d=next[1]
      const m0={x:(a.x+b.x)/2,y:(a.y+b.y)/2},m1={x:(c.x+d.x)/2,y:(c.y+d.y)/2}
      const dist0=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),dist1=Math.hypot(c.x-d.x,c.y-d.y)
      const pivot=local(m0);zoomTo(zoom*dist1/dist0,pivot.x,pivot.y);pan(m1.x-m0.x,m1.y-m0.y)
      startDrag();vx=vy=0;schedule();return
    }
    if(!dragging&&down&&Math.hypot(p.x-down.x,p.y-down.y)>4)startDrag()
    if(!dragging)return
    const dx=p.x-previous.x,dy=p.y-previous.y,now=performance.now(),dt=Math.max(8,Math.min(70,now-lastMove))
    pan(dx,dy);vx=vx*.35+clamp(dx/dt,-2.7,2.7)*.65;vy=vy*.35+clamp(dy/dt,-2.7,2.7)*.65;lastMove=now;schedule()
  },{signal})
  function release(e:PointerEvent){
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(pointers.size){down=[...pointers.values()][0];vx=vy=0;return}
    if(dragging){
      suppressUntil=performance.now()+350
      if(e.type!=='pointercancel'&&!reduced.matches&&performance.now()-lastMove<110&&Math.hypot(vx,vy)>.035){coasting=true;last=0;schedule()}
      else stop()
    }
    dragging=false;down=undefined;field!.removeAttribute('data-dragging')
  }
  window.addEventListener('pointerup',release,{signal})
  window.addEventListener('pointercancel',release,{signal})
  window.addEventListener('blur',()=>{pointers.clear();dragging=false;field!.removeAttribute('data-dragging');stop()},{signal})
  field.addEventListener('dragstart',e=>e.preventDefault(),{signal})
  field.addEventListener('click',e=>{if(dragging||(e.detail!==0&&performance.now()<suppressUntil)){e.preventDefault();e.stopImmediatePropagation()}},{capture:true,signal})
  field.addEventListener('wheel',e=>{
    e.preventDefault();stop()
    const factor=e.deltaMode===1?16:e.deltaMode===2?h:1
    const dx=e.deltaX*factor,dy=e.deltaY*factor
    if(!e.ctrlKey&&!e.metaKey&&(e.shiftKey||Math.abs(dx)>Math.abs(dy)*.6)){pan(-(dx||dy),e.shiftKey?0:-dy)}
    else {const p=local({x:e.clientX,y:e.clientY});zoomTo(zoom*Math.exp(-clamp(dy,-250,250)*.0018),p.x,p.y)}
    schedule()
  },{passive:false,signal})
  out.addEventListener('click',()=>{stop();zoomTo(zoom/1.18);schedule()},{signal})
  plus.addEventListener('click',()=>{stop();zoomTo(zoom*1.18);schedule()},{signal})
  reset.addEventListener('click',resetView,{signal})
  field.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    switch(e.key){
      case 'ArrowLeft':stop();pan(100,0);break
      case 'ArrowRight':stop();pan(-100,0);break
      case 'ArrowUp':stop();pan(0,100);break
      case 'ArrowDown':stop();pan(0,-100);break
      case '+':case '=':stop();zoomTo(zoom*1.18);break
      case '-':stop();zoomTo(zoom/1.18);break
      case 'Home':resetView();break
      default:return
    }
    e.preventDefault();schedule()
  },{signal})
  field.addEventListener('focusin',e=>{
    const link=e.target as HTMLElement
    if(!link.matches('a:focus-visible'))return
    const t=tiles.find(t=>t.el.contains(link))
    if(!t)return
    const x=w/2+wrap(t.x-cameraX,periodX)*zoom,y=h/2+wrap(t.y-cameraY,periodY)*zoom
    const halfW=t.width*zoom/2,halfH=t.height*zoom/2
    if(x-halfW<12||x+halfW>w-12||y-halfH<100||y+halfH>h-80){stop();cameraX=t.x;cameraY=t.y;render()}
  },{signal})
  root.setAttribute('data-ready','')
  resize()
  const observer=new ResizeObserver(resize);observer.observe(field)
  dispose=()=>{events.abort();observer.disconnect();if(raf)cancelAnimationFrame(raf);for(const t of tiles)for(const clone of t.copies.values())clone.remove();root.removeAttribute('data-ready')}
}
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',()=>{dispose?.();dispose=undefined;active=undefined})

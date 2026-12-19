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
  const modeButtons=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lab-mode]'))
  const perspectiveButtons=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lab-perspective]'))
  let mode:'explore'|'list'='explore'
  let perspective=true
  let listCursor=.5
  let navigated=false
  let animations:Animation[]=[]
  const events=new AbortController(),signal=events.signal
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const count=elements.length,rows=Math.max(1,Math.round(Math.sqrt(count*.85))),cols=Math.ceil(count/rows)
  const periodX=Math.max(448,cols*448),periodY=rows*350
  const tiles:Tile[]=[]
  let index=0
  for(let row=0;row<rows;row++){
    const rowCount=Math.floor(count/rows)+(row<count%rows?1:0)
    for(let col=0;col<rowCount;col++){
      const el=elements[index]
      const width=[286,258,326,294,342,264,310][index%7]
      const stagger=(row%2?29:-22)+[14,51,-50,32,-22][col%5]
      const x=(col+.5)*periodX/rowCount+(row%2?periodX/rowCount*.20:0)+[12,-22,36,-15,26][col%5]
      const y=(row+.5)*350+stagger
      el.style.width=width+'px'
      tiles.push({el,x:mod(x,periodX),y:mod(y,periodY),width,height:width*9/16+42,copies:new Map()})
      index++
    }
  }
  // Sanity's Lab order is newest/featured first. Keep its first three
  // projects in the opening composition rather than centring the full archive.
  const featuredCount=Math.min(3,Math.floor(count/rows)+(count%rows?1:0))
  let w=1,h=1,home=1,zoom=1,cameraX=tiles[0].x,cameraY=tiles[0].y
  const featuredIndex=()=>w>=1000?Math.floor(featuredCount/2):0
  function positionFeatured(){
    const featured=w>=1000?tiles.slice(0,featuredCount):[tiles[0]]
    cameraX=featured.reduce((sum,t)=>sum+t.x,0)/featured.length
    cameraY=featured.reduce((sum,t)=>sum+t.y,0)/featured.length+h*.045/zoom
    boundCamera()
  }
  let raf=0,last=0,vx=0,vy=0,coasting=false
  let dragging=false,suppressUntil=0,lastMove=0
  const pointers=new Map<number,Point>()
  let down:Point|undefined
  const local=(p:Point):Point=>{const r=field.getBoundingClientRect();return {x:p.x-r.left,y:p.y-r.top}}
  const boundCamera=()=>{cameraX=mod(cameraX,periodX);cameraY=mod(cameraY,periodY)}
  const minZoom=()=>home*.55,maxZoom=()=>home*1.85
  const listWidth=()=>w<600?Math.min(272,w*.72):clamp(w*.205,248,320)
  const listPitch=()=>listWidth()+18
  const place=(el:HTMLLIElement,t:Tile,x:number,y:number,scale:number)=>{
    // Fold the filmstrip gently away on either side of its centre. Keep the
    // artwork itself at the pivot so the hover caption moves with the panel.
    if(mode==='list'&&perspective){
      const offset=x-w/2,norm=clamp(offset/Math.max(w/2,1),-1.25,1.25)
      const distance=Math.min(1,Math.abs(norm))
      const angle=clamp(norm*(w<600?20:36),-42,42)
      const projected=scale*(1-.10*Math.pow(distance,1.3))
      const centre=w/2+offset*(1-.11*Math.pow(distance,1.25))
      const halfWidth=t.width/2,halfImage=t.width*9/32
      el.style.transform=`translate3d(${(centre-halfWidth*projected).toFixed(2)}px,${(h*.48-halfImage*projected).toFixed(2)}px,0) scale(${projected.toFixed(4)}) translate3d(${halfWidth}px,${halfImage}px,0) perspective(850px) rotateY(${angle.toFixed(2)}deg) translate3d(${-halfWidth}px,${-halfImage}px,0)`
      return
    }
    el.style.transform='translate3d('+((x-t.width*scale/2).toFixed(2))+'px,'+((y-t.height*scale/2).toFixed(2))+'px,0) scale('+scale.toFixed(4)+')'
  }
  function geometry(t:Tile,index:number){
    if(mode==='list'){const scale=listWidth()/t.width;return {x:w/2+wrap(index+.5-listCursor,count)*listPitch(),y:h*.48+(t.height-t.width*9/16)*scale/2,scale}}
    return {x:w/2+wrap(t.x-cameraX,periodX)*zoom,y:h/2+wrap(t.y-cameraY,periodY)*zoom,scale:zoom}
  }
  function render(){
    const isList=mode==='list',pw=isList?count*listPitch():periodX*zoom,ph=periodY*zoom
    for(let index=0;index<tiles.length;index++){
      const t=tiles[index],{x,y,scale}=geometry(t,index)
      place(t.el,t,x,y,scale)
      // Search only repeat instances intersecting the viewport plus a small
      // overscan, not a huge permanent tiled DOM.
      const marginX=t.width*scale/2+(isList&&perspective?Math.max(80,w*.13):80),marginY=t.height*scale/2+80
      const i0=Math.ceil((-marginX-x)/pw),i1=Math.floor((w+marginX-x)/pw)
      const j0=isList?0:Math.ceil((-marginY-y)/ph),j1=isList?0:Math.floor((h+marginY-y)/ph)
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
        place(clone,t,x+i*pw,y+j*ph,scale)
      }
      for(const [key,clone] of t.copies)if(!keep.has(key)){clone.remove();t.copies.delete(key)}
    }
    reset.textContent=Math.round(zoom/home*100)+'%'
    out.disabled=zoom<=minZoom()+.001;plus.disabled=zoom>=maxZoom()-.001
  }
  function pan(dx:number,dy:number){
    if(Math.abs(dx)+Math.abs(dy)>.001)navigated=true
    if(mode==='list'){listCursor=mod(listCursor-dx/listPitch(),count);return}
    cameraX-=dx/zoom;cameraY-=dy/zoom;boundCamera()
  }
  function zoomTo(next:number,x=w/2,y=h/2){
    if(mode==='list')return
    next=clamp(next,minZoom(),maxZoom())
    if(Math.abs(next-zoom)>.0001)navigated=true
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
  function cancelAnimations(){for(const animation of animations)animation.cancel();animations=[]}
  function changeMode(next:'explore'|'list'){
    if(next===mode)return
    stop();if(raf){cancelAnimationFrame(raf);raf=0}
    const oldTransforms=tiles.map(t=>getComputedStyle(t.el).transform)
    // Anchor the new view on the artwork nearest the centre of the old one.
    const anchor=tiles.reduce((best,t,i)=>{
      const a=geometry(t,i),b=geometry(tiles[best],best)
      return Math.hypot(a.x-w/2,a.y-h/2)<Math.hypot(b.x-w/2,b.y-h/2)?i:best
    },0)
    cancelAnimations()
    for(const t of tiles){for(const clone of t.copies.values())clone.remove();t.copies.clear()}
    if(next==='list')listCursor=(navigated?anchor:featuredIndex())+.5
    else if(!navigated)positionFeatured()
    else {cameraX=tiles[anchor].x;cameraY=tiles[anchor].y;boundCamera()}
    mode=next;root!.dataset.view=mode
    field!.setAttribute('aria-label',mode==='list'?'Looping horizontal list of Lab experiments':'Infinite canvas of Lab experiments')
    for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.labMode===mode))
    render()
    if(reduced.matches)return
    for(let i=0;i<tiles.length;i++){
      const t=tiles[i]
      animations.push(t.el.animate([{transform:oldTransforms[i]},{transform:t.el.style.transform}],{duration:720,easing:'cubic-bezier(.19,1,.22,1)'}))
      for(const clone of t.copies.values())animations.push(clone.animate([{opacity:0},{opacity:1}],{duration:480,delay:180,easing:'ease-out',fill:'backwards'}))
    }
  }
  function changePerspective(next:boolean){
    if(next===perspective)return
    stop();if(raf){cancelAnimationFrame(raf);raf=0}
    const before=new Map<HTMLElement,string>()
    for(const t of tiles)for(const el of [t.el,...t.copies.values()])before.set(el,getComputedStyle(el).transform)
    cancelAnimations()
    perspective=next
    for(const button of perspectiveButtons)button.setAttribute('aria-pressed',String((button.dataset.labPerspective==='depth')===perspective))
    render()
    if(reduced.matches)return
    for(const t of tiles)for(const el of [t.el,...t.copies.values()]){
      const from=before.get(el)
      if(from)animations.push(el.animate([{transform:from},{transform:el.style.transform}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'}))
    }
  }
  function resize(){
    const old=home
    w=Math.max(1,field!.clientWidth);h=Math.max(1,field!.clientHeight)
    home=w<600?.80:w<900?.88:1
    zoom=clamp(zoom*home/old,minZoom(),maxZoom())
    if(!navigated){if(mode==='list')listCursor=featuredIndex()+.5;else positionFeatured()}
    render()
  }
  function resetView(){
    stop();cancelAnimations();navigated=false;zoom=home;positionFeatured();schedule()
  }
  function startDrag(){
    dragging=true;field!.setAttribute('data-dragging','')
  }
  field.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0&&e.button!==1)return
    if(!pointers.size){
      stop();cancelAnimations();dragging=false;suppressUntil=0;down={x:e.clientX,y:e.clientY};lastMove=performance.now()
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
      const pivot=local(m0);if(mode==='explore')zoomTo(zoom*dist1/dist0,pivot.x,pivot.y);pan(m1.x-m0.x,m1.y-m0.y)
      startDrag();vx=vy=0;schedule();return
    }
    if(!dragging&&down&&Math.hypot(p.x-down.x,p.y-down.y)>4)startDrag()
    if(!dragging)return
    const dx=p.x-previous.x,dy=p.y-previous.y,now=performance.now(),dt=Math.max(8,Math.min(70,now-lastMove))
    pan(dx,dy);vx=vx*.35+clamp(dx/dt,-2.7,2.7)*.65;vy=mode==='list'?0:vy*.35+clamp(dy/dt,-2.7,2.7)*.65;lastMove=now;schedule()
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
    e.preventDefault();stop();cancelAnimations()
    const factor=e.deltaMode===1?16:e.deltaMode===2?h:1
    const dx=e.deltaX*factor,dy=e.deltaY*factor
    if(mode==='list')pan(-(Math.abs(dx)>Math.abs(dy)?dx:dy),0)
    else if(!e.ctrlKey&&!e.metaKey&&(e.shiftKey||Math.abs(dx)>Math.abs(dy)*.6)){pan(-(dx||dy),e.shiftKey?0:-dy)}
    else {const p=local({x:e.clientX,y:e.clientY});zoomTo(zoom*Math.exp(-clamp(dy,-250,250)*.0018),p.x,p.y)}
    schedule()
  },{passive:false,signal})
  for(const button of modeButtons)button.addEventListener('click',()=>changeMode(button.dataset.labMode==='list'?'list':'explore'),{signal})
  for(const button of perspectiveButtons)button.addEventListener('click',()=>changePerspective(button.dataset.labPerspective==='depth'),{signal})
  out.addEventListener('click',()=>{stop();cancelAnimations();zoomTo(zoom/1.18);schedule()},{signal})
  plus.addEventListener('click',()=>{stop();cancelAnimations();zoomTo(zoom*1.18);schedule()},{signal})
  reset.addEventListener('click',resetView,{signal})
  field.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(mode==='list'){
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return
      stop();cancelAnimations()
      if(e.key==='Home'){navigated=false;listCursor=featuredIndex()+.5}
      else pan(['ArrowLeft','ArrowUp'].includes(e.key)?listPitch():-listPitch(),0)
      e.preventDefault();schedule();return
    }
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
    const index=tiles.indexOf(t),{x,y,scale}=geometry(t,index)
    const halfW=t.width*scale/2,halfH=t.height*scale/2
    if(x-halfW<12||x+halfW>w-12||y-halfH<100||y+halfH>h-80){
      stop();cancelAnimations();navigated=true;if(mode==='list')listCursor=index+.5;else{cameraX=t.x;cameraY=t.y}render()
    }
  },{signal})
  root.setAttribute('data-ready','')
  resize()
  const observer=new ResizeObserver(resize);observer.observe(field)
  dispose=()=>{events.abort();observer.disconnect();cancelAnimations();if(raf)cancelAnimationFrame(raf);for(const t of tiles)for(const clone of t.copies.values())clone.remove();root.removeAttribute('data-ready')}
}
mount()
document.addEventListener('astro:page-load',mount)
document.addEventListener('astro:before-swap',()=>{dispose?.();dispose=undefined;active=undefined})

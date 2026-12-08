(() => {
  const specs = window.hydorTourScenes;
  if (!specs?.length || !window.IntersectionObserver) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = document.createElement('div');
  pointer.dataset.hydorDemoCursor = '';
  pointer.dataset.visible = 'false';
  pointer.setAttribute('aria-hidden', 'true');
  pointer.innerHTML = '<span class="tour-ripple"></span><svg viewBox="0 0 21 25"><path d="M1.5 1.5 18.1 13.2 10.2 14.1 6.5 21.9Z" fill="#d0fff2" stroke="#101e23" stroke-width="1.75" stroke-linejoin="round"/></svg>';
  document.body.append(pointer);

  const order = ['work'];
  const scenes = specs.map(spec => ({
    spec, root:spec.root(), frame:spec.key==='work'?document.getElementById('work-slot'):spec.root(), button:document.querySelector('[data-tour-control="'+spec.key+'"]'),
    version:null, steps:null, index:0, paused:false, manual:false, started:false,
    done:false, waitingSince:0, target:null, allowMotion:false
  })).filter(s=>s.root).sort((a,b)=>order.indexOf(a.spec.key)-order.indexOf(b.spec.key));
  const visibility = new Map();
  let job=null, wakeTimer=0, wakeAt=Infinity, previousPoint=null, pointerOwner=null, settleUntil=0;
  const clock=()=>performance.now();
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const iconPaths={play:'M4 2.5 12 8l-8 5.5z',pause:'M4.5 3v10M10.5 3v10',replay:'M2 7a5.5 5.5 0 1 1 1 5M2 2v5h5'};
  const icons=Object.fromEntries(Object.entries(iconPaths).map(([name,d])=>[name,'<svg aria-hidden="true" viewBox="0 0 16 16"><path d="'+d+'" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>']));
  function renderControl(s) {
    if(!s.button)return;
    const mode=s.done?'replay':s.paused||s.manual||(reduced.matches&&!s.allowMotion)?'play':'pause';
    if(s.button.dataset.mode===mode)return;
    s.button.dataset.mode=mode;
    const label={pause:'Pause demo',play:'Play demo',replay:'Replay demo'}[mode];
    s.button.innerHTML=icons[mode]+'<span>'+label+'</span>';
    s.button.setAttribute('aria-label',label+' · '+s.button.dataset.label);
  }
  function clearPointer() {
    pointer.dataset.visible='false';
    pointer.style.transition='';
    previousPoint=null;pointerOwner=null;
    delete document.documentElement.dataset.hydorTour;
  }
  function interrupt(s) {
    if(!job || s && job.s!==s)return;
    job=null;
    clearPointer();
  }
  function schedule(ms=0) {
    const time=clock()+ms;
    if(wakeTimer && wakeAt<=time+2)return;
    clearTimeout(wakeTimer);wakeAt=time;
    wakeTimer=setTimeout(()=>{wakeTimer=0;wakeAt=Infinity;evaluate()},Math.max(0,ms));
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)visibility.set(e.target,e);
    schedule();
  },{threshold:Array.from({length:21},(_,i)=>i/20)});
  function unwatch(s) {
    if(!s.target)return;
    if(s.target!==s.frame){observer.unobserve(s.target);visibility.delete(s.target)}
    s.target=null;
  }
  function reset(s) {
    interrupt(s);unwatch(s);s.steps=null;s.index=0;s.done=false;s.started=false;s.waitingSince=0;
  }
  function finish(s) {
    s.done=true;unwatch(s);renderControl(s);
  }
  function box(el) {
    const state=visibility.get(el);
    if(!state?.isIntersecting || !state.intersectionRect.width || !state.intersectionRect.height)return null;
    const rect=el.getBoundingClientRect(),old=state.boundingClientRect,vis=state.intersectionRect;
    const left=Math.max(0,rect.left+Math.max(0,vis.left-old.left)),top=Math.max(0,rect.top+Math.max(0,vis.top-old.top));
    const right=Math.min(innerWidth,rect.right-Math.max(0,old.right-vis.right)),bottom=Math.min(innerHeight,rect.bottom-Math.max(0,old.bottom-vis.bottom));
    return right>left&&bottom>top?{left,top,right,bottom,width:right-left,height:bottom-top}:null;
  }
  const rootVisible=s=>{
    const b=box(s.frame), r=s.frame.getBoundingClientRect();
    return !!b && b.width>=Math.min(r.width*.7,110) && b.height>=Math.min(r.height*.7,210);
  };
  const targetVisible=el=>{
    const b=box(el);if(!b)return false;
    const rect=el.getBoundingClientRect();
    return b.width>=Math.min(rect.width*.7,80)&&b.height>=Math.min(rect.height*.72,48);
  };
  function nextTarget(s,step) {
    const target=step?.target();
    if(target!==s.target){
      unwatch(s);
      if(target){s.target=target;observer.observe(target)}
    }
    return target;
  }
  const full=document.getElementById('work-expanded');
  const workScene=scenes.find(s=>s.spec.key==='work');
  const modalBlocks = () => !!document.querySelector('dialog[open]');
  function safeToPlay(s) {
    return !document.hidden && !modalBlocks() &&
      !s.manual && !s.paused && !s.done && (!reduced.matches||s.allowMotion);
  }
  function pointFor(s,target) {
    const b=box(target);if(!b)return null;
    let x=b.left+Math.min(b.width*.5, b.width>140?87:80),y=b.top+Math.min(b.height*.53,34);
    if(target.matches('input[type=range]')) {
      const min=Number(target.min)||0,max=Number(target.max)||100;
      x=b.left+6+(b.width-12)*Math.max(0,Math.min(1,(Number(target.value)-min)/(max-min||1)));
    }
    return {x,y};
  }
  function drawAt(x,y,transition) {
    pointer.style.transition=transition?'transform 400ms cubic-bezier(.23,.72,.32,1),opacity 130ms':'none';
    pointer.style.transform='translate3d('+(x-1.5).toFixed(1)+'px,'+(y-1.5).toFixed(1)+'px,0)';
  }
  function advance(s) {
    s.index++;s.waitingSince=0;
  }
  async function perform(s,step,target) {
    const token={s,target,holding:false};
    job=token;
    const valid=()=>job===token&&safeToPlay(s)&&rootVisible(s);
    try{
      if(!valid())return;
      document.documentElement.dataset.hydorTour=s.spec.key;
      s.started=true;
      const p=pointFor(s,target);
      if(!p)return;
      if(!reduced.matches){
        if(pointerOwner!==s){previousPoint=null;pointerOwner=s}
        if(!previousPoint){
          const b=box(s.frame);
          drawAt(Math.max(b.left+2,p.x-32),Math.min(b.bottom-7,p.y+20),false);
          pointer.dataset.visible='true';
          pointer.getBoundingClientRect();
        }
        drawAt(p.x,p.y,true);previousPoint=p;
        pointer.dataset.visible='true';
      }
      await sleep(reduced.matches?160:485);
      if(!valid()||!target.isConnected||!targetVisible(target)||step.target()!==target)return;
      const end=pointFor(s,target);if(end&&!reduced.matches)drawAt(end.x,end.y,false);
      if(!step.point && !reduced.matches)pointer.firstElementChild.animate?.([
        {transform:'scale(.28)',opacity:.9},{transform:'scale(1.48)',opacity:0}
      ],{duration:490,easing:'ease-out'});
      token.holding=true;
      advance(s);
      if(step.dragTo&&target.matches('input[type=range]')){
        const start=Number(target.value),end=step.dragTo(target),frames=reduced.matches?1:9;
        const write=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
        for(let frame=1;frame<=frames&&valid()&&target.isConnected;frame++){
          write.call(target,String(start+(end-start)*frame/frames));
          target.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
          const p=pointFor(s,target);if(p&&!reduced.matches)drawAt(p.x,p.y,false);
          if(frame<frames)await sleep(46);
        }
        if(valid())target.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
      } else if(step.act)await step.act(target);
      else if(typeof target.click==='function')target.click();
      else target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      await sleep(step.after??1050);
    } finally {
      if(job===token){job=null;schedule()}
    }
  }
  function evaluate(){
    for(const s of scenes){
      const v=s.spec.version?.()||'default';
      if(s.version!==v){
        reset(s);s.version=v;renderControl(s);
      }
    }
    if(job){
      if(!safeToPlay(job.s)||!rootVisible(job.s)||!job.holding&&!targetVisible(job.target))interrupt();
      else return;
    }
    if(document.hidden||modalBlocks()||clock()<settleUntil){
      clearPointer();if(!document.hidden&&clock()<settleUntil)schedule(settleUntil-clock()+5);return;
    }
    const candidates=scenes.filter(s=>safeToPlay(s)&&rootVisible(s));
    const pageHeight=Math.min(innerHeight,screen.height||innerHeight);
    candidates.sort((a,b)=>{
      const aa=box(a.frame),bb=box(b.frame);
      const priority=r=>Math.min(r.height,pageHeight*.78)*Math.min(1,r.width/280);
      const difference=priority(bb)-priority(aa);
      if(a.spec.visitorSelected!==b.spec.visitorSelected && (a.spec.visitorSelected||b.spec.visitorSelected))return a.spec.visitorSelected?-1:1;
      if(Math.abs(aa.top-bb.top)>105 && Math.abs(difference)>64)return difference;
      return order.indexOf(a.spec.key)-order.indexOf(b.spec.key);
    });
    for(const s of candidates){
      if(!s.steps){s.steps=s.spec.steps();s.index=0}
      if(s.index>=s.steps.length){finish(s);continue}
      const step=s.steps[s.index];
      if(step.rotate&&s.spec.visitorSelected){finish(s);continue}
      const target=nextTarget(s,step);
      if(!target||!target.isConnected||!target.getClientRects().length){
        if(!s.waitingSince)s.waitingSince=clock();
        if(clock()-s.waitingSince>1350){advance(s);unwatch(s)}
        schedule(140);continue;
      }
      if(!visibility.has(target)){schedule(75);continue}
      if(!targetVisible(target))continue;
      perform(s,step,target).catch(()=>{interrupt(s);finish(s);schedule()});return;
    }
    clearPointer();
  }
  for(const s of scenes){
    observer.observe(s.frame);
    s.button?.addEventListener('click',()=>{
      if(s.button.dataset.mode==='pause'){s.paused=true;interrupt(s)}
      else {
        if(s.done||s.manual){reset(s);s.spec.reset?.()}
        s.manual=false;s.paused=false;s.allowMotion=true;
      }
      renderControl(s);schedule();
    });
    renderControl(s);
  }
  function takeOver(e) {
    if(!e.isTrusted)return;
    const path=e.composedPath();
    if(path.some(el=>el?.hasAttribute?.('data-tour-control')))return;
    const showsWorkflow = path.some(el => el?.matches?.('.workflow-categories,.work-selector,.work-fit-picker,.work-actions'));
    const s = scenes.find(s => path.includes(s.root) || s === workScene && showsWorkflow);
    if(!s)return;
    s.spec.visitorSelected=true;
    s.manual=true;s.paused=false;interrupt(s);renderControl(s);schedule();
  }
  for(const type of ['pointerdown','keydown','input'])document.addEventListener(type,takeOver,{capture:true,passive:true});
  const nav=document.querySelector('#workflows .page-width');
  const navWatch=new MutationObserver(()=>schedule());
  if(nav)navWatch.observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-selected','aria-pressed']});
  document.addEventListener('scroll',e=>{
    if(e.target!==document && e.target!==document.documentElement)return;
    settleUntil=clock()+115;interrupt();schedule(125);
  },{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();schedule()});
  document.addEventListener('close',()=>schedule(110),true);
  document.addEventListener('toggle',()=>schedule(90),true);
  reduced.addEventListener('change',()=>{interrupt();for(const s of scenes){s.allowMotion=false;renderControl(s)}schedule()});

  // In the conversation the frame can be as tall as the document. Measure the clipped
  // window with IntersectionObserver, which also works in an opaque, sandboxed frame.
  const probe=document.createElement('div');
  probe.setAttribute('aria-hidden','true');
  probe.style.cssText='position:fixed;inset:0;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  let lastWidth=innerWidth,largestSlice=0,lastHeight=0;
  function setHeight(entry){
    if(innerWidth!==lastWidth){largestSlice=0;lastWidth=innerWidth}
    const reported=window.visualViewport?.height||innerHeight;
    const screenHeight=screen.availHeight||screen.height||reported;
    const embedded=reported>screenHeight+90;
    if(entry?.isIntersecting && entry.intersectionRect.height>=260)
      largestSlice=Math.max(largestSlice,Math.round(entry.intersectionRect.height));
    const h=Math.round(embedded?Math.min(screenHeight,largestSlice||screenHeight):reported);
    if(h>0&&Math.abs(lastHeight-h)>2){
      lastHeight=h;document.documentElement.style.setProperty('--tour-viewport-height',h+'px');
    }
    schedule();
  }
  new IntersectionObserver(entries=>setHeight(entries.at(-1)),{threshold:Array.from({length:201},(_,i)=>i/200)}).observe(probe);
  window.addEventListener('resize',()=>setHeight(),{passive:true});
  window.visualViewport?.addEventListener('resize',()=>setHeight(),{passive:true});
  setHeight();
})();
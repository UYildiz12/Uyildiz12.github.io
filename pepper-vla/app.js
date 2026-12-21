(() => {
'use strict';
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q));
const video=$('#speech'), comparison=$('#versus'),clip=$('#clip'), stage=$('#stage');
const source='../research-outlook/media/';
const {scenes,geoms}=window.recordings, {pairs,motions}=window.clips;
const icon=(sel,name)=>$(sel+' use').setAttribute('href','#'+name);
const press=(sel,match)=> $$(sel).forEach(el=>el.setAttribute('aria-pressed',String(match(el))));
const text=(sel,value)=>$(sel).textContent=value;
const button=(label,handler)=>{
  const b=document.createElement('button');
  b.textContent=label;b.onclick=handler;return b;
};
[video,comparison,clip].forEach(v=>v.addEventListener('play',()=>{
  for(const other of [video,comparison,clip])if(other!==v)other.pause();
}));
let before=0, scene, duration, words, active=-1, timer, preview, view, displayed=0, serial=0;
const fallback=()=>{view=null;$('#paths').hidden=true;stage.classList.add('fallback');$('#render').tabIndex=-1};
try {view=makeViewer(stage,geoms)} catch (e) {fallback()}
$('#render').addEventListener('webglcontextlost',fallback);
const nice=t=>'0:'+String(Math.floor(t)).padStart(2,'0');
const time=$('#time'), chartTime=$('#chart-time'), wave=$('#wave');
const telemetry=$('#telemetry'), chart=$('#chart'), labels=$$('.readout-labels b');
function graph(t) {
  if(!telemetry.open)return;
  const width=chart.clientWidth,height=chart.clientHeight,step=(width-41)/duration,
    dpr=Math.min(2,devicePixelRatio||1), c=chart.getContext('2d');
  if(!width)return;
  if(chart.width!==Math.round(width*dpr)||chart.height!==Math.round(height*dpr)){
    chart.width=Math.round(width*dpr);chart.height=Math.round(height*dpr);
  }
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,width,height);
  const y=a=>12+(100-a)*(height-42)/200;
  c.fillStyle='#eaf1ff';
  for(const m of scene.targets){
    c.fillRect(scene.ts[m.start]*step,4,(scene.until[m.last]-scene.ts[m.start])*step,height-32);
  }
  c.font='11px Mono, monospace';c.fillStyle='#63758c';c.strokeStyle='#dbe3ef';c.lineWidth=1;
  for(let i=0;i<duration-.15;i++){
    c.fillText(i+'s',i*step,height-5);
  }
  for(const a of [90,0,-90]){
    c.beginPath();c.moveTo(0,y(a));c.lineTo(width-41,y(a));c.stroke();c.fillText(a+'°',width-31,y(a)+4);
  }
  ['#1c52f6','#028590','#bb5215'].forEach((color,i)=>{
    c.beginPath();c.strokeStyle=color;c.lineWidth=2;
    scene.angles.forEach((v,j)=>c.lineTo(j/25*step,y(v[i])));c.stroke();
    const a=scene.angles[Math.min(scene.nframes-1,Math.floor(t*25))][i];
    labels[i].textContent=Math.round(a)+'°';
    c.fillStyle=color;c.beginPath();c.arc(step*t,y(a),4,0,Math.PI*2);c.fill();
  });
  c.strokeStyle='#202837';c.lineWidth=1;c.beginPath();c.moveTo(t*step,0);c.lineTo(t*step,height-24);c.stroke();
}
new ResizeObserver(()=>graph(displayed)).observe(chart);
telemetry.ontoggle=()=>graph(displayed);
function paint(t) {
  displayed=Math.max(0,Math.min(t,duration));
  if(view)view(scene,displayed);
  const i=scene.ts.findIndex((a,j)=>a<=displayed&&displayed<scene.until[j]);
  if(i!==active) {
    words[active]?.classList.remove('spoken');words[i]?.classList.add('spoken');active=i;
  }
  time.value=chartTime.value=displayed;
  wave.style.setProperty('--progress',displayed/duration*100+'%');
  const progress=Math.ceil(displayed/duration*wave.children.length);
  while(before<progress)wave.children[before++].classList.add('done');
  while(before>progress)wave.children[--before].classList.remove('done');
  text('#clock',nice(displayed)+' / '+nice(duration));
  graph(displayed);
}
function sync(){
  cancelAnimationFrame(timer);
  if(!preview)paint(video.currentTime);
  if(!video.paused)timer=requestAnimationFrame(sync);
}
function scrub(t){
  preview=false;
  if(video.paused)$('#speak').setAttribute('aria-label','Play reply');
  video.currentTime=Number(t);paint(Number(t));
}
time.oninput=chartTime.oninput=e=>scrub(e.target.value);
function play(){
  if(preview||video.ended||video.currentTime>=duration-.01)scrub(0);
  const id=serial;
  video.play().catch(e=>{
    if(serial===id&&e.name!=='AbortError')text('#play-error','Playback failed. Select play to retry.');
  });
}
$('#speak').onclick=()=>video.paused?play():video.pause();
$('#volume').onclick=()=>{
  video.muted=!video.muted;icon('#volume',video.muted?'mute':'sound');
  $('#volume').setAttribute('aria-label',video.muted?'Unmute speech':'Mute speech');
};
function state(){
  const playing=!video.paused;
  icon('#speak',playing?'pause':'play');
  $('#speak').setAttribute('aria-label',playing?'Pause reply':preview?'Play reply from the beginning':video.ended?'Replay reply':'Play reply');
  sync();
}
video.onplay=()=>{text('#play-error','');state()};
video.onpause=video.onended=state;
video.onseeked=sync;
function selectScene(key) {
  if(scene?.key===key)return;
  const next=scenes.find(s=>s.key===key), both=scene?.key.startsWith('fork')&&key.startsWith('fork');
  const resume=!video.paused, prior=video.currentTime;
  serial++;scene=next;duration=scene.nframes/25;active=-1;
  if(!both)preview=!resume;
  else if(!resume && prior>2.2)preview=true;
  const position=preview?({directions:2.88,celebrate:2.92,empathy:3.17}[key]||1.62):both?prior:0;
  time.max=chartTime.max=duration;
  video.pause();
  video.poster=source+key+'-speech.jpg';
  video.src=source+key+'-speech.mp4';
  video.preload='auto';
  video.currentTime=position;
  press('[data-scene]',b=>b.dataset.scene===key||(key==='fork-right'&&b.dataset.scene==='fork-left'));
  $('#fork').hidden=!key.startsWith('fork');
  press('[data-side]',b=>key==='fork-'+b.dataset.side);
  text('#question',scene.question);
  const reply=$('#reply');reply.replaceChildren();
  words=scene.words.map((w,i)=>{
    const b=button(w,()=>scrub(scene.ts[i]+.001));
    const cue=scene.targets.find(m=>i>=m.start&&i<=m.last);
    if(cue)b.classList.add('cue');
    b.title=(cue?cue.action+' · ':'')+scene.ts[i].toFixed(2)+' s';
    reply.append(b,' ');return b;
  });
  $('#cue-list').replaceChildren(...scene.targets.map(m=>button('“'+scene.words.slice(m.start,m.last+1).join(' ').replace(/[,.!?]+$/,'')+'”   ·   '+m.action,()=>scrub((scene.ts[m.last]+scene.until[m.last])/2))));
  before=0;
  wave.replaceChildren(...scene.wave.map(value=>{
    const line=document.createElement('i');line.style.height=(8+value*.92)+'%';return line;
  }));
  paint(position);state();
  if(resume)play();
}
$$('[data-scene]').forEach(b=>b.onclick=()=>selectScene(b.dataset.scene));
$$('[data-side]').forEach(b=>b.onclick=()=>selectScene('fork-'+b.dataset.side));
selectScene('directions');

function showPair(i,run) {
  const p=pairs[i];
  press('[data-pair]',b=>Number(b.dataset.pair)===i);
  comparison.poster=source+p.key+'.jpg';comparison.src=source+p.key+'.mp4';
  text('#prompt','“'+p.prompt+'”');
  text('#stime','≈ '+p.sonnet+' s');text('#ptime',p.pepper+' s');
  $('#sbar').style.width=p.sonnet/10.1*100+'%';
  $('#pbar').style.width=p.pepper/10.1*100+'%';
  if(run)comparison.play().catch(()=>{});
}
$$('[data-pair]').forEach(b=>b.onclick=()=>showPair(Number(b.dataset.pair),true));
showPair(0,false);

const dialog=$('#modal');
let filter='all',expanded=false,list=motions,selected;
function library() {
  const subset=expanded?list:list.slice(0,8);
  $('#library').replaceChildren(...subset.map((m,i)=>{
    const b=button('',()=>openClip(i));
    const pic=document.createElement('img'),name=document.createElement('span');
    pic.loading=i<8?'eager':'lazy';pic.src=source+m.key+'.jpg';pic.alt='';name.textContent=m.title;
    b.append(pic,name);b.insertAdjacentHTML('beforeend','<svg><use href="#play"/></svg>');
    b.setAttribute('aria-label','Play '+m.title);
    return b;
  }));
  $('#more').hidden=list.length<=8;
  $('#more').firstChild.textContent=expanded?'Show fewer ':'Show all '+list.length+' ';
  $('#more').setAttribute('aria-expanded',String(expanded));
}
function openClip(i){
  selected=(i+list.length)%list.length;const m=list[selected];
  $('#figure-view').hidden=true;$('#clip-view').hidden=false;
  dialog.classList.remove('large');
  text('#modal-title',m.title);
  text('#clip-label',(selected+1)+' / '+list.length+'   ·   v'+m.version+(m.prompt?'   ·   Prompt':'   ·   Training example'));
  text('#clip-text',m.prompt||'Pepper mimes playing the '+m.title.toLowerCase()+'.');
  clip.src=source+m.key+'.mp4';clip.poster=source+m.key+'.jpg';clip.setAttribute('aria-label',m.title);
  if(!dialog.open)dialog.showModal();
  clip.play().catch(()=>{});
}
$('#prev').onclick=()=>openClip(selected-1);
$('#next').onclick=()=>openClip(selected+1);
dialog.onkeydown=e=>{
  if($('#clip-view').hidden||e.target===clip)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();openClip(selected+(e.key==='ArrowRight'?1:-1));
  }
};
dialog.onclose=()=>{clip.pause();clip.removeAttribute('src');clip.load()};
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
$('#close-modal').onclick=()=>dialog.close();
$('#expand').onclick=()=>{
  $('#figure-view').hidden=false;$('#clip-view').hidden=true;
  dialog.classList.add('large');text('#modal-title','Architecture and training');dialog.showModal();
};
$$('[data-filter]').forEach(b=>b.onclick=()=>{
  filter=b.dataset.filter;
  press('[data-filter]',btn=>btn===b);
  list=motions.filter(m=>filter==='all'||(filter==='prompt'?m.prompt:!m.prompt));
  expanded=false;library();
});
$('#more').onclick=()=>{
  expanded=!expanded;library();
  if(!expanded)$('#motions').scrollIntoView();
};
library();
})();

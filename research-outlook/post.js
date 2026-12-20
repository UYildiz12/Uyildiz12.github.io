(() => {
  const viewer = document.querySelector('#viewer');
  const full = viewer.querySelector('img');
  for (const button of document.querySelectorAll('.enlarge')) {
    button.addEventListener('click', () => {
      const img = button.querySelector('img');
      full.src = img.currentSrc || img.src;
      full.alt = img.alt;
      viewer.classList.toggle('magnifiable', img.naturalWidth > innerWidth || img.naturalHeight > innerHeight);
      viewer.showModal();
    });
  }
  viewer.addEventListener('click', e => {
    if (e.target === full && viewer.classList.contains('magnifiable')) {
      viewer.classList.toggle('magnified');
    } else viewer.close();
  });
  viewer.addEventListener('close', () => {
    viewer.classList.remove('magnified');
    full.removeAttribute('src');
  });

  const open = document.querySelector('#menu-open');
  const close = document.querySelector('#menu-close');
  const nav = document.querySelector('.site-navigation');
  nav.id = 'site-menu';
  open.setAttribute('aria-controls', nav.id);
  open.setAttribute('aria-expanded', 'false');
  function showMenu(show) {
    document.body.classList.toggle('menu--opened', show);
    open.setAttribute('aria-expanded', String(show));
    document.querySelector('main').inert = show;
    (show ? close : open).focus({preventScroll: true});
  }
  open.addEventListener('click', () => showMenu(true));
  close.addEventListener('click', () => showMenu(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('menu--opened')) showMenu(false);
  });
  matchMedia('(min-width: 801px)').addEventListener('change', e => {
    if (e.matches && document.body.classList.contains('menu--opened')) showMenu(false);
  });
})();

(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = document.querySelector('#pepper-demos');
  const picker=stage.querySelector('select');
  const panels=[...stage.querySelectorAll('.speaking')];
  const groupFor = video => video.closest('.demo, #pepper-music');
  function refresh(group) {
    const running = Array.from(group.querySelectorAll('video')).some(v => !v.paused);
    group.querySelector('.playback').textContent = running ? 'Pause' : 'Play';
  }
  function update(group, start) {
    group.querySelectorAll('video').forEach(v => {
      if (start) v.play().catch(() => refresh(group));
      else v.pause();
    });
    refresh(group);
  }
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      const group = change.target;
      const visible = change.isIntersecting && change.intersectionRatio >= .2;
      const enabled = group.dataset.mode === 'play' || (!group.dataset.mode && !reduceMotion.matches);
      update(group, visible && enabled);
    }
  }, {threshold: [0,.2]});
  document.querySelectorAll('.playback').forEach(button => {
    const group = button.closest('.demo, #pepper-music');
    button.addEventListener('click', () => {
      const start = button.textContent === 'Play';
      group.dataset.mode = start ? 'play' : 'pause';
      update(group,start);
    });
    for (const video of group.querySelectorAll('video')) {
      video.addEventListener('play', () => refresh(groupFor(video)));
      video.addEventListener('pause', () => refresh(groupFor(video)));
    }
    observer.observe(group);
  });
  function showMotion(i) {
    picker.selectedIndex=(i+panels.length)%panels.length;
    for(const panel of panels) {
      const active=panel.id===picker.value;
      panel.hidden=!active;
      const video=panel.querySelector('video');
      if(active) {
        if(video.muted){
          panel.dataset.mode='play';
          update(panel,true);
        } else video.play().catch(()=>{});
      } else {
        video.pause();
        if(video.readyState) video.currentTime=0;
      }
    }
  }
  const [back,forward]=stage.querySelectorAll('.transport button');
  back.addEventListener('click',()=>showMotion(picker.selectedIndex-1));
  forward.addEventListener('click',()=>showMotion(picker.selectedIndex+1));
  picker.addEventListener('change',()=>showMotion(picker.selectedIndex));
  const soundClips = document.querySelectorAll('video[controls]');
  for (const video of soundClips) {
    video.addEventListener('play', () => soundClips.forEach(v => { if (v !== video) v.pause(); }));
  }
})();
(() => {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function player(root, clips, toggle, render) {
    let selected=0, visible=false, manual=null;
    const current=()=>clips[selected];
    function refresh(){
      const v=current();
      toggle.textContent=v.ended?'Replay':v.paused?'Play':'Pause';
      render(selected,v);
    }
    function run(){
      const v=current();
      if(v.ended) v.currentTime=0;
      v.play().catch(refresh);
    }
    function choose(i,play=true){
      const old=current();
      old.pause();
      selected=(i+clips.length)%clips.length;
      clips.forEach((v,k)=>v.hidden=k!==selected);
      if(current().readyState)current().currentTime=0;
      refresh();
      if(play){manual=true;run()}
    }
    clips.forEach((v,i)=>{
      for(const event of ['timeupdate','play','pause','ended','loadedmetadata'])
        v.addEventListener(event,()=>{if(i===selected)refresh()});
      v.addEventListener('click',()=>toggle.click());
    });
    toggle.addEventListener('click',()=>{
      manual=current().paused;
      if(manual)run();else current().pause();
    });
    new IntersectionObserver(entries=>{
      visible=entries[entries.length-1].intersectionRatio>.2;
      if(!visible)current().pause();
      else if((manual??!reduce.matches)&&!current().ended)run();
    },{threshold:[0,.21]}).observe(root);
    refresh();
    return {choose,current,move:d=>choose(selected+d),pause:()=>{manual=false;current().pause()}};
  }

  const tutor=document.querySelector('.lesson');
  const answers=[...tutor.querySelectorAll('.framing button')];
  const algebra=tutor.querySelector('.algebra'), worked=tutor.querySelector('.worked');
  const explanation=tutor.querySelector('.hint-step');
  const lines=['15 ÷ 3','3x ÷ 3 = 15 ÷ 3','3 × 5 = 15','15 ÷ 3'];
  let last='';
  const tutorPlayer=player(tutor,[...tutor.querySelectorAll('video')],tutor.querySelector('.lesson-play'),(i,v)=>{
    const t=v.currentTime;
    const phase=t<1.35?0:t<2.65?1:t<4.6?2:3;
    if(last===i+'-'+phase)return;
    last=i+'-'+phase;
    tutor.dataset.phase=phase;
    tutor.dataset.style=i;
    algebra.hidden=phase>=2;
    worked.hidden=phase<2;
    explanation.textContent=lines[i];
    tutor.querySelector('.groups').hidden=i!==0;
    tutor.querySelector('.solution').style.visibility=phase===3?'visible':'hidden';
    tutor.querySelector('.worksheet').setAttribute('aria-label',phase===3?'The solution is x equals 5':phase===2?lines[i]:'The learner writes x equals 12 for 3x equals 15');
  });
  answers.forEach((b,i)=>b.addEventListener('click',()=>{
    answers.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
    document.getElementById('reply').textContent='“'+b.dataset.line+'”';
    tutorPlayer.choose(i);
  }));

  const stage=document.getElementById('sonnet');
  const details=stage.querySelector('details');
  const videos=[...stage.querySelectorAll('video')];
  const [prev,control,next]=stage.querySelectorAll('.transport button');
  const gestures=['Peekaboo','Scarecrow'];
  const duo=player(stage,videos,control,i=>{
    const name=document.getElementById('action');
    const text=gestures[i];
    if(name.textContent!==text)name.textContent=text;
    document.getElementById('number').textContent='0'+(i+1)+' / 02';
    stage.querySelectorAll('.pair-prompt').forEach((el,k)=>el.hidden=k!==i);
  });
  prev.addEventListener('click',()=>duo.move(-1));
  next.addEventListener('click',()=>duo.move(1));
  videos.forEach(v=>v.addEventListener('ended',()=>{if(!details.open&&!reduce.matches)duo.move(1)}));
  details.addEventListener('toggle',()=>{if(details.open)duo.pause()});

  const flow=document.querySelector('#speech-action');
  const tabs=[...flow.querySelectorAll('.talk-tabs button')];
  const replies=[...flow.querySelectorAll('.utterance')];
  const voices=[...flow.querySelectorAll('video')];
  const label=flow.querySelector('.sync-label');
  const setting=flow.querySelector('.fork-setting');
  const alternatives=[...setting.querySelectorAll('button')];
  const credit=flow.querySelector('figcaption');
  const trainingCaption=credit.textContent;
  let shown=0, trail=0, frame, highlighted;
  const tokens=replies.map(line=>[...line.querySelectorAll('[data-at]')]);
  function sync(){
    cancelAnimationFrame(frame);
    const v=voices[shown], t=v.currentTime;
    const word=(!v.ended && t<Number(replies[shown].dataset.end)) ?
      tokens[shown].findLast(w=>Number(w.dataset.at)<=t) : undefined;
    if(highlighted!==word){
      highlighted?.classList.remove('spoken');
      word?.classList.add('spoken');
      highlighted=word;
      flow.classList.toggle('running',Boolean(word?.dataset.action));
    }
    if(!v.paused&&!v.ended)frame=requestAnimationFrame(sync);
  }
  voices.forEach((v,i)=>{
    ['playing','play','pause','ended','seeking','seeked','timeupdate'].forEach(name=>
      v.addEventListener(name,()=>{if(i===shown)sync()}));
  });
  function pickContext(i){
    voices[shown].pause();
    shown=i;
    if(i<2)trail=i;
    setting.hidden=i>1;
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(Number(tab.dataset.scene)===(i<2?0:i))));
    alternatives.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(j===trail)));
    voices.forEach((v,j)=>{replies[j].hidden=v.hidden=i!==j});
    label.textContent=replies[i].dataset.description;
    credit.textContent=i<2 ? trainingCaption : 'Pepper-VLA v7.4 · Saved model output in simulation.';
    const v=voices[i];
    v.currentTime=0;
    sync();
    v.play().catch(sync);
  }
  tabs.forEach(tab=>tab.addEventListener('click',()=>pickContext(Number(tab.dataset.scene)||trail)));
  alternatives.forEach(btn=>btn.addEventListener('click',()=>pickContext(Number(btn.dataset.trail))));
  new IntersectionObserver(items=>{
    if(!items[0].isIntersecting)voices[shown].pause();
  }).observe(flow);
  const soundPlayers=document.querySelectorAll('audio,video[controls]');
  for(const source of soundPlayers) source.addEventListener('play',()=>{
    for(const other of soundPlayers) if(other!==source&&!other.paused)other.pause();
  });
})();
(() => {
 const study=document.getElementById('block-study');
 const plan=study.querySelector('#push-sequence');
 const forecast=study.querySelector('#push-forecast');
 const feedback=study.querySelector('.push-feedback');
 const directions=study.querySelectorAll('[data-rotation]');
 const ends=study.querySelectorAll('[data-end]');
 const sense=sign=>sign===1?'clockwise':'counterclockwise';
 let rotation=-1, end=-1;
 function draw(){
   directions.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.rotation)===rotation)));
   ends.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.end)===end)));
   plan.querySelectorAll('.push-pose').forEach((pose,i)=>pose.setAttribute('transform','rotate('+(180+45*i*rotation)+')'));
   plan.setAttribute('aria-label','The block turns '+sense(rotation)+' from upside down to upright.');
   forecast.querySelector('#push-contact').setAttribute('transform','translate('+(59-27*end)+' 76)');
   forecast.querySelector('#push-next').setAttribute('transform','translate(218 44) rotate('+(180+18*end)+')');
   forecast.setAttribute('aria-label','Push up on the '+(end===1?'left':'right')+' end to start a '+sense(end)+' turn.');
   const keep=rotation===end;
   feedback.classList.toggle('revise',!keep);
   feedback.querySelector('b').textContent=keep?'Keep the push':'Revise the push';
   feedback.querySelector('span').textContent='The block starts turning '+sense(end)+(keep?', as planned.':', away from the first subgoal.');
 }
 directions.forEach(b=>b.addEventListener('click',()=>{rotation=Number(b.dataset.rotation);draw()}));
 ends.forEach(b=>b.addEventListener('click',()=>{end=Number(b.dataset.end);draw()}));
 draw();
})();
(() => {
 const input=document.getElementById('turn-delta');
 const degrees=x=>String(x).replace('-','−')+'°';
 const series=[...document.querySelectorAll('#transfer .turn-strip')].map(row=>[...row.querySelectorAll('svg')]);
 function redraw(){
   const turn=Number(input.value);
   series.forEach((frames,j)=>frames.forEach((svg,k)=>{
      const angle=j*15+k*turn;
      svg.querySelector('use').setAttribute('transform','rotate('+angle+')');
      svg.nextElementSibling.textContent=degrees(angle);
   }));
   document.getElementById('turn-value').textContent=(turn>0?'+':'')+degrees(turn);
   input.setAttribute('aria-valuetext',turn===0?'No rotation':Math.abs(turn)+' degrees '+(turn<0?'counterclockwise':'clockwise'));
   document.getElementById('turn-example').textContent='15° '+(turn<0?'−':'+')+' 4 × '+degrees(Math.abs(turn))+' = '+degrees(15+4*turn);
 }
 input.addEventListener('input',redraw);redraw()
})();
(() => {
 const panel = document.getElementById('delivery');
 const causes = panel.querySelectorAll('[data-cause]');
 const swap = document.getElementById('replace-courier');
 function render(cause) {
   const kiosk = cause === 'kiosk';
   const label = kiosk ? 'B' : 'A';
   const bin = swap.checked && !kiosk ? 'A' : 'B';
   causes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cause === cause)));
   document.getElementById('label-letter').textContent = label;
   document.getElementById('step-label').textContent = 'Label ' + label;
   document.getElementById('courier-action').textContent = swap.checked ? 'Courier 2' : 'Courier';
   document.getElementById('bin-letter').textContent = bin;
   panel.querySelectorAll('[data-bin]').forEach(node => node.textContent = 'Bin ' + bin);
   document.getElementById('delivery-verdict').textContent = !swap.checked
     ? 'Both explanations predict bin B.'
     : kiosk ? 'The label is still B, so the parcel stays in B.' : 'The new courier reads A and delivers to A.';
 }
 causes.forEach(button => button.addEventListener('click', () => render(button.dataset.cause)));
 swap.addEventListener('change', () => render(panel.querySelector('[aria-pressed="true"]').dataset.cause));
 render('kiosk');
})();

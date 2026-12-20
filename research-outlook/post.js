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
      tokens[shown].findLast((w,k,list)=>Number(w.dataset.at)<=t && (t<Number(w.dataset.until) || (list[k+1] && Number(list[k+1].dataset.at)-Number(w.dataset.until)<=.121))) : undefined;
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
    credit.textContent=i<2 ? trainingCaption : [
      'Pepper-VLA v7.4 · Retimed in simulation.',
      'Pepper-VLA v7.4 · We added subtle co-speech gestures to the still pose.',
      'Pepper-VLA v7.4 · Mirrored for the listener and retimed in simulation.'
    ][i-2];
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

// Released Multiarrangement schedules, zero-based clip indices.
(() => {
  const el=document.getElementById('pair-design');
  if (!el) return;
  const plans=[[[0,1,21,31,35,40,49,51],[0,2,3,6,15,16,30,33],[0,4,5,10,17,22,23,50],[0,7,11,14,18,27,29,45],[0,8,11,34,37,39,42,50],[0,9,12,20,25,32,42,44],[0,13,19,24,37,38,41,43],[0,26,28,34,36,46,47,48],[1,2,4,13,18,25,36,39],[1,3,10,24,28,40,42,45],[1,5,8,14,16,20,41,47],[1,6,7,22,34,40,43,44],[1,9,27,33,38,40,48,50],[1,11,15,17,19,26,32,40],[1,12,23,29,30,37,40,46],[2,5,8,14,20,40,41,47],[2,7,16,17,31,38,42,46],[2,9,16,19,23,34,45,51],[2,10,11,12,16,21,43,48],[2,16,22,27,28,32,35,37],[2,16,24,26,29,44,49,50],[3,4,12,14,26,34,35,38],[3,5,11,13,27,44,46,51],[3,7,21,23,32,36,41,50],[3,8,19,22,25,29,31,48],[3,9,17,18,37,43,47,49],[3,20,23,26,27,31,39,43],[4,6,9,11,28,29,31,41],[4,7,15,20,24,37,48,51],[4,8,32,33,43,45,46,49],[4,13,16,18,25,36,39,40],[4,19,21,27,30,42,44,47],[5,6,21,25,26,37,38,45],[5,7,12,19,28,33,39,49],[5,9,15,29,35,36,42,43],[5,18,24,30,31,32,34,48],[6,8,12,17,24,27,36,51],[6,10,18,19,20,35,46,50],[6,10,29,32,38,39,47,51],[6,13,14,23,32,42,48,49],[7,8,9,10,13,26,30,35],[7,11,23,24,25,33,35,47],[8,15,18,21,23,28,38,44],[9,14,15,21,22,24,39,46],[10,14,19,31,33,36,37,44],[10,15,25,27,34,41,46,49],[11,20,22,30,36,38,45,49],[12,13,15,22,31,45,47,50],[12,18,22,26,33,41,42,51],[13,17,20,21,28,29,33,34],[14,17,25,28,30,43,50,51],[17,30,35,39,41,44,45,48]],[[0,1,3,6,15,16,30,33],[0,1,13,19,24,38,41,43],[0,2,7,14,18,27,29,45],[0,2,9,12,20,25,32,44],[0,4,5,10,17,22,23,50],[0,8,11,34,37,39,42,50],[0,21,31,35,40,43,49,51],[0,26,28,34,36,46,47,48],[1,2,5,33,36,39,48,51],[1,2,8,10,20,21,23,42],[1,3,9,17,18,37,47,49],[1,4,11,14,25,26,29,46],[1,6,7,22,34,40,43,44],[1,12,13,15,31,45,47,50],[1,16,22,27,28,32,35,37],[2,3,4,12,14,34,35,38],[2,4,6,9,11,28,31,41],[2,6,13,22,30,37,43,47],[2,7,16,17,31,38,42,46],[2,11,15,17,19,26,32,40],[2,16,24,26,29,44,49,50],[3,5,11,13,27,44,46,51],[3,7,21,23,32,36,41,50],[3,8,19,22,25,29,31,48],[3,10,24,25,28,40,42,45],[3,20,23,26,27,31,39,43],[4,7,15,20,24,37,48,51],[4,8,32,33,43,45,46,49],[4,13,16,18,25,36,39,40],[4,19,21,27,30,42,44,47],[5,6,7,12,19,28,39,49],[5,6,21,25,26,37,38,45],[5,8,14,16,20,40,41,47],[5,9,15,29,35,36,42,43],[5,18,24,30,31,32,34,38],[6,8,12,17,24,27,36,51],[6,10,18,19,20,35,46,50],[6,10,29,32,38,39,47,51],[6,13,14,23,32,42,48,49],[7,8,9,10,13,26,30,35],[7,11,23,24,25,33,35,47],[8,9,27,33,38,40,48,50],[8,14,15,18,23,28,38,44],[9,14,15,21,22,24,39,46],[9,16,19,23,34,45,47,51],[10,11,12,16,18,21,43,48],[10,14,19,31,33,36,37,44],[10,15,25,27,34,37,41,49],[11,20,22,30,36,38,45,49],[12,18,22,26,33,41,42,51],[12,23,29,30,37,40,41,46],[13,17,20,21,28,29,33,34],[14,17,25,28,30,43,50,51],[17,30,35,39,41,44,45,48]]];
  const slider=el.querySelector('input'),play=el.querySelector('.ma-play'),out=el.querySelector('output');
  const panels=[...el.querySelectorAll('.ma-panel')];
  const canvases=panels.map(p=>p.querySelector('canvas'));
  const colors=['#ebedef','#a4d4d2','#17567c','#bc4418'];
  const pair=[1,40], counts=plans.map(()=>new Uint8Array(52*52));
  let timer=0;
  function select(i,j){
    if (i===j || i<0 || j<0 || i>51 || j>51) return;
    pair[0]=i; pair[1]=j;
    const label='Clips '+(Math.min(i,j)+1)+' and '+(Math.max(i,j)+1);
    const chosen=el.querySelector('.ma-chosen');
    if(chosen.textContent!==label) chosen.textContent=label;
    panels.forEach((p,k)=>{
      const pin=p.querySelector('.ma-pin');
      pin.style.left=(j+.5)*100/52+'%';
      pin.style.top=(i+.5)*100/52+'%';
      const seen=counts[k][52*i+j];
      const display=el.querySelector(k?'.ma-pair-b':'.ma-pair-a');
      display.textContent=seen+'×';
    });
  }
  function draw(){
    const t=Number(slider.value);
    plans.forEach((rows,k)=>{
      const current=Math.min(t,rows.length), data=counts[k];
      data.fill(0);
      let seen=0, max=0;
      for(let n=0;n<current;n++) {
        const row=rows[n];
        for(let i=0;i<row.length;i++) for(let j=i+1;j<row.length;j++) {
          const freq=++data[52*row[i]+row[j]];
          if(freq===1)seen++;
          max=Math.max(max,freq);
          data[52*row[j]+row[i]]=freq;
        }
      }
      const canvas=canvases[k], ctx=canvas.getContext('2d');
      const gap=canvas.clientWidth<252?0:1;
      ctx.clearRect(0,0,832,832);
      data.forEach((freq,index)=>{
        const x=index%52,y=Math.floor(index/52);
        if(x===y)return;
        ctx.fillStyle=colors[Math.min(3,freq)];
        ctx.fillRect(16*x+gap,16*y+gap,16-2*gap,16-2*gap);
      });
      const panel=panels[k];
      panel.querySelector('.ma-count').textContent=seen.toLocaleString('en-US')+' / 1,326 pairs';
      panel.querySelector('.ma-max').textContent=max;
      panel.querySelector('math').setAttribute('aria-label','Maximum pair count '+max);
      canvas.setAttribute('aria-label',(k?'Balanced':'Compact')+', '+current+(current===1?' trial. ':' trials. ')+seen+' pairs covered. Maximum pair count '+max+'. Arrow keys select a cell.');
    });
    select(...pair);
    out.textContent='Trial '+t+' / 54';
    slider.setAttribute('aria-valuetext',t+' of 54 trials. Compact stops at trial 52.');
    play.textContent=timer?'Pause':t===54?'Replay':'Play';
  }
  canvases.forEach(canvas=>{
    function pick(e){
      const rect=canvas.getBoundingClientRect();
      select(Math.floor(52*(e.clientY-rect.top)/rect.height),Math.floor(52*(e.clientX-rect.left)/rect.width));
    }
    canvas.addEventListener('click',pick);
    canvas.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
      if(!delta)return;
      e.preventDefault();
      const [di,dj]=delta;
      let i=pair[0]+di,j=pair[1]+dj;
      if(i===j){i+=di;j+=dj}
      select(i,j);
    });
  });
  function pause(){clearInterval(timer);timer=0}
  slider.addEventListener('input',()=>{pause();draw()});
  play.addEventListener('click',()=>{
    if(timer){pause();draw();return}
    if(slider.value===slider.max)slider.value=0;
    timer=setInterval(()=>{
      slider.stepUp();
      if(slider.value===slider.max)pause();
      draw();
    },150);
    draw();
  });
  new IntersectionObserver(([entry])=>{if(!entry.isIntersecting&&timer){pause();draw()}}).observe(el);
  new ResizeObserver(draw).observe(canvases[0]);
  draw();
})();

// Browser implementation of Multiarrangement's weighted estimator and Lift-the-Weakest.
// https://github.com/UYildiz12/Multiarrangement-for-videos/blob/master/multiarrangement/adaptive/lift_weakest.py
(() => {
  const N=8, all=Array.from({length:N},(_,i)=>i);
  const pairs=xs=>xs.flatMap((a,k)=>xs.slice(k+1).map(b=>[Math.min(a,b),Math.max(a,b)]));
  const ij=pairs(all), zeros=n=>new Float64Array(n);
  function estimate(trials){
    const n=trials.length, W=zeros(N*N),D=zeros(N*N);
    const views=Array.from({length:N*N},()=>[]);
    trials.forEach(({ids,pos},t)=>{
      const obs=pairs(ids).map(([a,b])=>[a*N+b,Math.hypot(pos[a][0]-pos[b][0],pos[a][1]-pos[b][1])]);
      const meanSquare=obs.reduce((sum,[p,d])=>sum+d*d,0)/obs.length;
      for(const [p,d] of obs) if(d>1e-12)views[p].push({t,d,log:Math.log(d),w:d*d/meanSquare});
    });
    // Solve (L+I) beta = r from overlaps between trials.
    const L=Array.from({length:n},(_,a)=>{const v=zeros(n);v[a]=1;return v});
    const r=zeros(n);
    for(const group of views)if(group.length>1){
      const total=group.reduce((s,e)=>s+e.w,0);
      const avg=group.reduce((s,e)=>s+e.log*e.w,0)/total;
      for(const a of group){
        r[a.t]+=a.w*(a.log-avg);
        L[a.t][a.t]+=a.w;
        for(const b of group)L[a.t][b.t]-=a.w*b.w/total;
      }
    }
    for(let c=0;c<n;c++){
      const d=L[c][c];
      for(let j=c;j<n;j++)L[c][j]/=d;
      r[c]/=d;
      for(let i=0;i<n;i++)if(i!==c){
        const f=L[i][c];
        for(let j=c;j<n;j++)L[i][j]-=f*L[c][j];
        r[i]-=f*r[c];
      }
    }
    // k2012 weights, squared distances measured in arena-radius units.
    let ss=0;
    for(const [a,b] of ij){
      const p=a*N+b;
      for(const v of views[p]){
        W[p]+=v.d*v.d;
        D[p]+=Math.exp(-r[v.t])*v.d**3;
      }
      if(W[p]) D[p]/=W[p];
      ss+=D[p]*D[p];
    }
    const scale=Math.sqrt(ss/ij.length)||1;
    for(const [a,b] of ij){
      D[b*N+a]=D[a*N+b]/=scale;
      W[b*N+a]=W[a*N+b];
    }
    return {D,W};
  }
  function choose({D,W}){
    const seed=ij.reduce((p,q)=>W[q[0]*N+q[1]]<W[p[0]*N+p[1]]?q:p);
    const result=seed.slice();
    const score=ids=>{
      const set=pairs(ids).map(([a,b])=>a*N+b);
      const max=Math.max(...set.map(i=>D[i]))||1;
      return set.reduce((s,p)=>s+Math.exp(-10*W[p])*(1-Math.exp(-10*(D[p]/max)**2)),0)/ids.length**1.5;
    };
    let current=0;
    while(result.length<N){
      const options=all.filter(i=>!result.includes(i)).map(i=>({i,e:score([...result,i])}));
      const best=options.reduce((a,b)=>b.e>a.e?b:a);
      if(result.length>=3 && best.e<=current)break;
      result.push(best.i);
      current=best.e;
    }
    return result;
  }
  // End of numeric routines.
  const arena=document.querySelector('#ma-arena');
  if(!arena)return;
  const lab=arena.closest('figure');
  const grid=lab.querySelector('.ma-heat'),next=lab.querySelector('.ma-next'),undo=lab.querySelector('.ma-undo');
  const tokens=[...arena.querySelectorAll('button')];
  const labels='ABCDEFGH', name=ids=>ids.map(i=>labels[i]).join(' · ');
  const initial=()=>({ids:all,pos:[[-.61,-.34],[-.29,-.54],[.25,-.61],[.6,-.34],[.63,.23],[.31,.47],[-.22,.61],[-.57,.31]]});
  const history=[];
  let trial=initial(),suggestion,drag=null;
  const cells=[];
  for(let i=-1;i<N;i++)for(let j=-1;j<N;j++){
    const c=document.createElement('span');
    if(i<0||j<0){
      c.textContent=labels[Math.max(i,j)]||'';
      c.className='axis';
    }else cells[i*N+j]=c;
    grid.append(c);
  }
  function update(){
    tokens.forEach((token,i)=>{
      token.hidden=!trial.ids.includes(i);
      if(!token.hidden){
        token.style.left=(50+50*trial.pos[i][0])+'%';
        token.style.top=(50+50*trial.pos[i][1])+'%';
      }
    });
    const {D,W}=estimate([...history,trial]);
    suggestion=choose({D,W});
    const [a,b]=suggestion;
    const max=Math.max(...D);
    cells.forEach((c,p)=>{
      const i=Math.floor(p/N),j=p%N;
      const d=D[p]/max;
      c.className=i===j?'zero':p===a*N+b||p===b*N+a?'weak':'';
      c.style.background=i===j?'transparent':'rgb('+[235-210*d,245-161*d,244-129*d].map(Math.round).join(',')+')';
      c.title=labels[i]+'–'+labels[j]+'  '+D[p].toFixed(3);
    });
    grid.setAttribute('aria-label','Estimated dissimilarities. Least evidence for '+labels[a]+' and '+labels[b]+'.');
    lab.querySelector('.ma-seed').textContent=labels[a]+' + '+labels[b];
    lab.querySelector('.ma-next-group').textContent=name(suggestion);
    lab.querySelector('.ma-sample').textContent=String(history.length+1);
    lab.querySelector('.ma-w').textContent=W[a*N+b].toFixed(3);
    lab.querySelector('.ma-d').textContent=D[a*N+b].toFixed(3);
    next.disabled=history.length>=19;
    undo.disabled=history.length===0;
  }
  function place(i,x,y){
    const radius=Math.hypot(x,y);
    if(radius>.79){x*=.79/radius;y*=.79/radius}
    if(trial.ids.some(j=>j!==i && Math.hypot(trial.pos[j][0]-x,trial.pos[j][1]-y)<.354))return;
    trial.pos[i]=[x,y];
    update();
  }
  tokens.forEach((token,i)=>{
    token.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag)return;
      e.preventDefault();
      const box=arena.getBoundingClientRect();
      drag={i,id:e.pointerId,x:e.clientX,y:e.clientY,start:trial.pos[i],scale:2/box.width};
      token.setPointerCapture(e.pointerId);
      token.classList.add('moving');
    });
    token.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId||drag.i!==i)return;
      place(i,drag.start[0]+(e.clientX-drag.x)*drag.scale,drag.start[1]+(e.clientY-drag.y)*drag.scale);
    });
    token.addEventListener('lostpointercapture',()=>{drag=null;token.classList.remove('moving')});
    token.addEventListener('keydown',e=>{
      const ds={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!ds)return;
      e.preventDefault();
      const d=e.shiftKey?.1:.03;
      place(i,trial.pos[i][0]+ds[0]*d,trial.pos[i][1]+ds[1]*d);
    });
  });
  next.addEventListener('click',()=>{
    if(drag||history.length>=19)return;
    history.push(trial);
    const pos=Array(N);
    suggestion.forEach((i,k)=>{
      const a=2*Math.PI*k/suggestion.length-Math.PI/2;
      pos[i]=[.69*Math.cos(a),.69*Math.sin(a)];
    });
    trial={ids:suggestion.slice(),pos};
    update();
  });
  undo.addEventListener('click',()=>{if(history.length&&!drag){trial=history.pop();update()}});
  lab.querySelector('.ma-reset').addEventListener('click',()=>{
    history.length=0;
    trial=initial();
    update();
  });
  update();
})();

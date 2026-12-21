// The pose buffer holds a translation (20,000 units/m) and xyzw quaternion per mesh.
// All parts, including fingers, follow the saved MuJoCo poses on the speech clock.
function makeViewer(root, meshData) {
  const T = window.THREE, canvas = root.querySelector('#render'), overlay = root.querySelector('#trace');
  const options = {alpha:true, antialias:true, powerPreference:'low-power'};
  const context = canvas.getContext('webgl2',options) || canvas.getContext('webgl',options);
  if(!context)throw new Error('3D unavailable');
  const renderer = new T.WebGLRenderer({canvas,context,...options});
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.01,10);
  camera.up.set(0,0,1);
  const flat = (color, shine, specular) => new T.MeshPhongMaterial({color,shininess:shine,specular,side:T.DoubleSide});
  const materials = [null,flat(0xf6f8ff,56,0x526585),flat(0xe9effa,70,0x606b7d),flat(0xa2afc4,90,0x8596ad),
    flat(0x384459,36,0x242c34),flat(0x030612,135,0x1d2633),flat(0x18273f,75,0x334469),flat(0x0e2141,98,0x132440)];
  function unpack(b64) {
    const raw=atob(b64), bytes=new Uint8Array(raw.length);
    for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    return new Int16Array(bytes.buffer);
  }
  const meshes=meshData.map(([name,mat,points,indices])=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from(unpack(points),x=>x/80000),3));
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(unpack(indices).buffer),1));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,materials[mat]);
    mesh.name=name;
    mesh.castShadow=true;mesh.receiveShadow=mat!==5 && name!=='Pelvis';
    scene.add(mesh);
    return mesh;
  });
  const eyes=meshes[meshData.findIndex(g=>g[1]===5)];
  const glint=new T.MeshBasicMaterial({color:0xd9f5ff});
  for(const xyz of [[.01353,-.00781,-.01909],[-.00897,.03484,.04475]]){
    const catchlight=new T.Mesh(new T.SphereGeometry(.00245,12,8),glint);
    catchlight.position.set(...xyz);eyes.add(catchlight);
  }
  const ear=meshes[meshData.findIndex(g=>g[1]===6)];
  const led=new T.MeshBasicMaterial({color:0x57cdff});
  for (const side of [-1,1]) {
    const ring=new T.Mesh(new T.TorusGeometry(.026,.0016,8,56),led);
    ring.position.set(.0001,.0004,side*.1069);ear.add(ring);
  }
  // A small audio level display on the simulated tablet.
  const tablet=meshes[meshData.findIndex(g=>g[1]===7)];
  const bars=[], bar=new T.BoxGeometry(.001,.006,.003);
  for(let i=-10;i<=10;i++){
    const strip=new T.Mesh(bar,new T.MeshBasicMaterial({color:Math.abs(i)<5?0x8ce7ff:0x4e97ff}));
    strip.position.set(.001, -.011-i*.00046, i*.0065);
    tablet.add(strip);bars.push(strip);
  }
  scene.add(new T.HemisphereLight(0xeaf2ff,0xb0c4ea,1.46));
  function lamp(x,y,z,c,intensity) {
    const l=new T.DirectionalLight(c,intensity);l.position.set(x,y,z);
    l.target.position.set(0,0,.8);scene.add(l,l.target);return l;
  }
  const key=lamp(2.6,-2.5,5.2,0xfffcf6,2.05);
  lamp(-2,2,2.2,0xb6d9ff,2.12);lamp(1,3,1.1,0xf5faff,.55);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  key.castShadow=true;Object.assign(key.shadow.camera,{near:.1,far:9,left:-.85,right:.85,top:.85,bottom:-.85});
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.0039;key.shadow.bias=-.00027;
  const other=new T.Quaternion(),pos=new T.Vector3(),pt=new T.Vector3(),ctx=overlay.getContext('2d');
  const hands=['l_wrist','r_wrist'].map(n=>meshes.findIndex(m=>m.name===n));
  const stride=meshes.length*7;
  let clip, frames, current=0, yaw=0, tilt=0, drag, width=0, height=0, showPath=false, frameId;
  const reset=root.querySelector('#reset');
  const path=document.querySelector('#paths');
  function resize() {
    width=root.clientWidth;height=root.clientHeight;
    if(!width || !height)return;
    const pixelRatio=Math.min(window.devicePixelRatio||1,2);
    renderer.setPixelRatio(pixelRatio);renderer.setSize(width,height,false);
    overlay.width=Math.round(width*pixelRatio);overlay.height=Math.round(height*pixelRatio);
    ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    request();
  }
  function point(frame,index) {
    const k=frame*stride+index*7;
    pt.set(frames[k]/20000,frames[k+1]/20000,frames[k+2]/20000).project(camera);
    return [(pt.x+1)*width/2,(1-pt.y)*height/2];
  }
  function trace(f,index,dir) {
    const first=Math.max(0,f-26),last=Math.min(clip.nframes-1,f+9),all=[];
    for(let j=first;j<=last;j++)all.push(point(j,index));
    let length=0;
    for(let i=1;i<all.length;i++)length+=Math.hypot(all[i][0]-all[i-1][0],all[i][1]-all[i-1][1]);
    if (length<width*.065)return;
    ctx.save();
    const color=dir===0?'#1659f7':'#008a9b';
    ctx.globalAlpha=Math.min(.96,length/width*3);
    ctx.lineWidth=1.65;ctx.strokeStyle=color;ctx.fillStyle=color;
    ctx.beginPath();
    all.slice(0,f-first+1).forEach(p=>ctx.lineTo(...p));ctx.stroke();
    ctx.beginPath();ctx.setLineDash([2,4]);
    all.slice(f-first).forEach(p=>ctx.lineTo(...p));ctx.stroke();ctx.setLineDash([]);
    for(let j=0;j<=f-first;j+=4) {
      ctx.beginPath();ctx.arc(...all[j],2.65,0,Math.PI*2);ctx.fill();
    }
    const here=all[f-first];ctx.beginPath();ctx.arc(...here,6,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    ctx.restore();
  }
  function render() {
    frameId=null;
    if(!clip || !width || !height)return;
    const angle=yaw+({directions:.38,'fork-right':.27,'fork-left':-.27}[clip.key] ?? .11);
    const wide=clip.key==='celebrate';
    const span=Math.max(wide?1.17:1.04,(wide?1.04:.94)*width/height);
    const h=height/width*span;
    const center=clip.key==='directions' ? .125 : 0;
    const target=new T.Vector3(0,center,(wide ? 1.26 : 1.195)+h*(wide ? .16 : .12)-h/2);
    camera.left=-span/2;camera.right=span/2;camera.top=h/2;camera.bottom=-h/2;
    camera.position.set(2.7*Math.cos(angle),2.7*Math.sin(angle)+center,target.z+.39+tilt);
    camera.lookAt(target);camera.updateProjectionMatrix();
    const t=Math.min(clip.nframes-1,current*25),a=Math.floor(t),b=Math.min(clip.nframes-1,a+1);
    meshes.forEach((mesh,i)=>{
      const j=a*stride+7*i,k=b*stride+7*i;
      pos.fromArray(frames,k).multiplyScalar(.00005);
      mesh.position.fromArray(frames,j).multiplyScalar(.00005).lerp(pos,t-a);
      other.fromArray(frames,k+3).normalize();
      mesh.quaternion.fromArray(frames,j+3).normalize().slerp(other,t-a);
    });
    bars.forEach((m,i)=>{
      const peak=clip.wave[Math.max(0,Math.min(123,Math.round(124*t/clip.nframes)+i-10))]/100;
      m.scale.y=1+(peak*7+.6)*(1-Math.abs(i-10)/14);
    });
    renderer.render(scene,camera);
    ctx.clearRect(0,0,width,height);
    if(showPath)hands.forEach((hand,i)=>trace(a,hand,i));
  }
  function request(){if(!frameId)frameId=requestAnimationFrame(render)}
  function rotate(dx,dy) {
    yaw+=dx;tilt=Math.max(-1,Math.min(1.3,tilt+dy));reset.disabled=Math.abs(yaw)+Math.abs(tilt)<.001;request();
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onpointermove=e=>{
    if(!drag)return;
    rotate((e.clientX-drag[0])*4/width,(e.clientY-drag[1])*3/height);
    drag=[e.clientX,e.clientY];
  };
  canvas.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){rotate(e.key==='ArrowRight' ? .17 : -.17,0);e.preventDefault()}
    if(e.key==='Home'){reset.click();e.preventDefault()}
  };
  reset.onclick=()=>rotate(-yaw,-tilt);
  path.onclick=()=>{showPath=!showPath;path.setAttribute('aria-pressed',String(showPath));request()};
  resize();new ResizeObserver(resize).observe(root);
  return (next,time)=>{
    if(clip!==next){
      clip=next;
      frames=unpack(clip.poses);
    }
    current=time;request();
  };
}

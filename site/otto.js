import * as THREE from "three";
import { GLTFLoader } from "./assets/three/addons/loaders/GLTFLoader.js";
const stage=document.getElementById("otto-stage");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const mobile=matchMedia("(max-width: 760px)");
let renderer;
try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  stage.append(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(38,1,.05,200);
  scene.add(new THREE.HemisphereLight(0xe9ebed,0x1a1c1e,2));
  const light=(color,intensity,x,y,z)=>{const l=new THREE.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l);return l};
  light(0xf5f5f5,3.2,-3.8,5,6);
  const rim=light(0x00d9e8,1.2,2.8,3.5,-5);
  light(0xb4b7ba,1.6,4,-1,4);
  const holder=new THREE.Group();scene.add(holder);
  const gltf=await new GLTFLoader().loadAsync("./assets/otto.glb");
  const model=gltf.scene;
  const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  model.position.sub(center);holder.add(model);
  const mixer=gltf.animations.length?new THREE.AnimationMixer(model):null;
  const clip=gltf.animations[0];
  if(mixer){mixer.clipAction(clip).play();mixer.setTime(0);}
  // Runtime expressions use the original eyes, controls, geometry and cyan material.
  model.updateMatrixWorld(true);
  const eyes=["CTRL_EYE_L","CTRL_EYE_R"].map(name=>{
    const node=model.getObjectByName(name),blink=clip?.tracks.find(t=>t.name===name+".scale")?.createInterpolant();
    if(!node)return {node,blink};
    let smile;node.traverse(o=>{if(o.isMesh&&!smile)smile=o});
    if(!smile||Array.isArray(smile.material))return {node,blink};
    smile.geometry.computeBoundingBox();
    const center=node.worldToLocal(smile.localToWorld(smile.geometry.boundingBox.getCenter(new THREE.Vector3())));
    const extent=smile.geometry.boundingBox.getSize(new THREE.Vector3());
    smile.material=smile.material.clone();
    const ringMaterial=smile.material.clone();
    for(const m of [smile.material,ringMaterial]){m.transparent=true;m.depthWrite=false;}
    const ring=new THREE.Mesh(new THREE.TorusGeometry(extent.x*.37,extent.x*.073,12,40),ringMaterial);
    ring.position.copy(center);ring.position.z+=extent.z*.38;
    ring.visible=false;node.add(ring);
    return {node,blink,smile,ring};
  });
  const tips=Array.from({length:6},(_,i)=>model.getObjectByName("T0"+(i+1)+"_TIP")).filter(Boolean);
  const poses={
    idle:{yaw:.04,pitch:0,roll:0,x:0,y:0,energy:0,eyeL:1,eyeR:1,ring:0,phase:.10,gesture:0},
    news:{yaw:-.13,pitch:-.09,roll:-.025,x:-.025,y:.055,energy:1.1,eyeL:1.35,eyeR:1.35,ring:1,phase:.34,gesture:.12},
    repo:{yaw:-.14,pitch:.07,roll:.12,x:.018,y:.025,energy:.65,eyeL:.72,eyeR:.98,ring:1,phase:.60,gesture:.075},
    video:{yaw:-.04,pitch:-.025,roll:-.07,x:-.01,y:.025,energy:.9,eyeL:.78,eyeR:.78,ring:0,phase:.80,gesture:.16}
  };
  const target={...poses.idle};
  stage.dataset.pose="idle";stage.dataset.expression="relaxed";stage.dataset.eyeRig=eyes.every(e=>e.ring)?"expression-ready":"original";
  const current={...target};
  let stopped=false,frame=0,last=0;
  function resize(){
    renderer.setPixelRatio(Math.min(devicePixelRatio,mobile.matches?1:1.5));
    const w=Math.max(stage.clientWidth,1),h=Math.max(stage.clientHeight,1);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    const distance=Math.max(size.y*1.95,size.x/(2*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect)*1.24,size.z*2.6);
    camera.position.set(size.x*.23,size.y*.12,distance);camera.lookAt(0,0,0);
    renderer.render(scene,camera);
  }
  function updateTarget(event){
    const d=event.detail||{};
    const mode=poses[d.mode]?d.mode:"idle",pose=poses[mode];
    const local=THREE.MathUtils.clamp(d.local||0,0,1),slide=THREE.MathUtils.clamp(d.slide||0,0,1);
    Object.assign(target,pose);
    target.phase=THREE.MathUtils.clamp(pose.phase+(local-.5)*.12+(slide-.5)*.10,.03,.94);
    target.yaw+=d.active?(slide-.5)*.09:0;
    target.pitch+=d.active?THREE.MathUtils.clamp((d.relative||0)*.09,-.05,.05):0;
    target.roll+=d.active?(slide-.5)*.06:0;
    stage.dataset.pose=mode;stage.dataset.expression=({idle:"relaxed",news:"surprised",repo:"curious",video:"happy"})[mode];
    if(reduced.matches)draw(0,true);
  }
  function draw(t,still=false){
    const dt=last?Math.min((t-last)/1000,.06):0;last=t;
    const blend=still?1:1-Math.exp(-dt*5);
    for(const k of Object.keys(current))current[k]+=(target[k]-current[k])*blend;
    const phase=THREE.MathUtils.clamp(current.phase+(still?0:Math.sin(t*.0012)*.038),.02,.97);
    const poseTime=clip?phase*clip.duration:0;
    if(mixer&&clip.duration>0)mixer.setTime(still?0:poseTime);
    eyes.forEach(({node,blink,smile,ring},i)=>{
      if(!node)return;
      const v=still?1:(blink?.evaluate(poseTime)?.[1]??1),expression=i===0?current.eyeL:current.eyeR;
      node.scale.y=Math.max(.16,(current.ring>.5?Math.max(.85,v):v)*expression);
      if(smile&&ring){
        const amount=THREE.MathUtils.clamp(current.ring,0,1);
        smile.visible=amount<.98;smile.material.opacity=1-amount;
        ring.visible=amount>.02;ring.material.opacity=amount;
        ring.rotation.z=(i===0?1:-1)*current.roll*.65;
      }
    });
    if(mixer&&!still)tips.forEach((tip,i)=>tip.rotateZ(Math.sin(t*.0019+i*.7)*current.gesture));
    holder.position.x=still?0:current.x*size.x;
    holder.position.y=(still?0:Math.sin(t*.00075)*size.y*.021)+current.y*size.y;
    holder.rotation.set(still?0:current.pitch,still?0:current.yaw+Math.sin(t*.00035)*.025,still?0:current.roll);
    rim.intensity=1.2+current.energy*.85;
    renderer.render(scene,camera);
  }
  function animate(t){frame=0;if(stopped||document.hidden||reduced.matches)return;draw(t);frame=requestAnimationFrame(animate)}
  function sync(){cancelAnimationFrame(frame);frame=0;last=0;if(stopped||document.hidden)return;if(reduced.matches)draw(0,true);else frame=requestAnimationFrame(animate)}
  resize();new ResizeObserver(resize).observe(stage);
  document.addEventListener("radar:focus",updateTarget);
  if(window.radarFocus)updateTarget({detail:window.radarFocus});
  document.addEventListener("visibilitychange",sync);
  reduced.addEventListener("change",sync);
  mobile.addEventListener("change",resize);
  stage.dataset.state="ready";
  stage.dataset.rig=mixer?"animated":"static";
  sync();
  renderer.domElement.addEventListener("webglcontextlost",()=>{stopped=true;cancelAnimationFrame(frame);stage.dataset.state="fallback";renderer.domElement.style.display="none"});
}catch(error){console.warn("OTTO: fallback activo",error);renderer?.dispose();renderer?.domElement.remove();stage.dataset.state="fallback";}

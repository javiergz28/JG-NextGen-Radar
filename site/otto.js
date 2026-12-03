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
  const target={yaw:0,pitch:0,y:0,energy:0,progress:0};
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
    target.progress=THREE.MathUtils.clamp(d.progress||0,0,1);
    target.yaw=d.active?-.12:0;
    target.pitch=d.active?THREE.MathUtils.clamp((d.relative||0)*.10,-.08,.08):0;
    target.y=d.active?-.015:0;
    target.energy=d.active?1:0;
    if(reduced.matches)draw(0,true);
  }
  function draw(t,still=false){
    const dt=last?Math.min((t-last)/1000,.06):0;last=t;
    const blend=still?1:1-Math.exp(-dt*5);
    for(const k of Object.keys(current))current[k]+=(target[k]-current[k])*blend;
    if(mixer&&clip.duration>0)mixer.setTime(still?0:current.progress*clip.duration*.94);
    holder.position.y=(still?0:Math.sin(t*.00075)*size.y*.022)+current.y*size.y;
    holder.rotation.set(still?0:current.pitch,still?0:current.yaw+Math.sin(t*.00035)*.035,0);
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

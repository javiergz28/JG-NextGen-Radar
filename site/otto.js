import * as THREE from "three";
import { GLTFLoader } from "./assets/three/addons/loaders/GLTFLoader.js";
const stage=document.getElementById("otto-stage");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let renderer;
try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  stage.append(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(38,1,.05,200);
  scene.add(new THREE.HemisphereLight(0xe9ebed,0x1a1c1e,2));
  for(const [color,intensity,x,y,z] of [[0xf5f5f5,3.2,-3.8,5,6],[0x00d9e8,1.4,2.8,3.5,-5],[0xb4b7ba,1.6,4,-1,4]]){const light=new THREE.DirectionalLight(color,intensity);light.position.set(x,y,z);scene.add(light);}
  const holder=new THREE.Group();scene.add(holder);
  const gltf=await new GLTFLoader().loadAsync("./assets/otto.glb");
  const model=gltf.scene;const bounds=new THREE.Box3().setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());const size=bounds.getSize(new THREE.Vector3());model.position.sub(center);holder.add(model);
  let distance;
  function resize(){const w=Math.max(stage.clientWidth,1),h=Math.max(stage.clientHeight,1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();distance=Math.max(size.y*1.95,size.x/(2*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect)*1.22,size.z*2.6);camera.position.set(size.x*.23,size.y*.12,distance);camera.lookAt(0,0,0);renderer.render(scene,camera);}
  resize();new ResizeObserver(resize).observe(stage);
  const clock=new THREE.Clock();
  const draw=()=>{const t=clock.getElapsedTime();holder.position.y=reduced.matches?0:Math.sin(t*.75)*size.y*.025;holder.rotation.y=reduced.matches?0:Math.sin(t*.35)*.055;renderer.render(scene,camera);};
  stage.dataset.state="ready";
  function animate(){if(!document.hidden&&!reduced.matches)draw();requestAnimationFrame(animate);}
  animate();
  reduced.addEventListener("change",draw);
  renderer.domElement.addEventListener("webglcontextlost",()=>{stage.dataset.state="fallback";renderer.domElement.style.display="none";});
}catch(error){console.warn("OTTO: fallback activo",error);renderer?.dispose();renderer?.domElement.remove();stage.dataset.state="fallback";}

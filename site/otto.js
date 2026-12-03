import * as THREE from "three";
import { GLTFLoader } from "./assets/three/addons/loaders/GLTFLoader.js";
const stage=document.getElementById("otto-stage");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const mobile=matchMedia("(max-width: 760px)");
let renderer;
const energyTubes=[],reactiveMaterials=[];
const state={color:new THREE.Color("#00D9E8"),energy:.54,charge:0,flow:.9,fusion:.72};
const shaderVertex = `
 varying vec2 vEnergyUv;
 varying vec3 vEyeNormal;
 void main() {
   vEnergyUv = uv;
   vEyeNormal = normalize(normalMatrix * normal);
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 }`;

// O6T-D4.1A: a smooth-union signed-distance field, rather than repeated ellipses.
// The five unequal cores use separate phases; a continuous travel accumulator avoids
// a position jump when the user changes the energy flow speed.
const shaderFragment = `
 uniform vec3 uColor;
 uniform float uEnergy;
 uniform float uCharge;
 uniform float uFlow;
 uniform float uFusion;
 uniform float uTravel;
 uniform float uDirection;
 uniform float uTime;
 uniform float uSeed;
 varying vec2 vEnergyUv;
 varying vec3 vEyeNormal;

 float smoothUnion(float a,float b,float k){
   float h=max(k-abs(a-b),0.0)/max(k,.01);
   return min(a,b)-h*h*k*.25;
 }
 float roundEllipse(float u,float phi,float center,float width,float turn,float stretch){
   float signedDistance=u-center;
   signedDistance-=floor(signedDistance+.5);
   float angle=atan(sin(phi-turn),cos(phi-turn));
   float bend=.012*sin(phi*2.0+uTravel*.41+center*6.2831853)
              +.007*sin(phi*3.0-uTravel*.23+uSeed);
   vec2 q=vec2((signedDistance+bend)/max(.025,width),angle/max(.55,stretch));
   return length(q)-1.0;
 }

 void main(){
   float u=vEnergyUv.x;
   float phi=vEnergyUv.y*6.2831853;
   float combined=2.0;
   // Five visually different cores; nearby cores fuse into a continuous silhouette.
   for(int i=0;i<5;i++){
     float id=float(i);
     float base=(id+.27+.29*sin(id*2.51+uSeed))/5.0;
     float drift=.027*sin(uTravel*(.24+.035*id)+id*2.07+uSeed);
     float offset=uTravel*uDirection*(.020+.0013*id);
     float center=fract(base+drift+offset);
     float sizeVariation=.5+.5*sin(id*2.63+uSeed*1.17);
     float width=.046+.096*sizeVariation*sizeVariation
                 +.008*sin(uTravel*.31+id*1.31);
     float turn=.61*sin(id*1.83+uSeed*1.4)
                 +.39*sin(uTravel*.23+id*1.73+uSeed);
     float height=.83+.74*(.5+.5*cos(id*2.59+uSeed));
     float d=roundEllipse(u,phi,center,width,turn,height);
     combined=smoothUnion(combined,d,.50+uFusion*.91);
   }
   float surface=1.0-smoothstep(-.13,.13,combined);
   float core=1.0-smoothstep(-.43,-.09,combined);
   float rim=clamp(surface-core,0.0,1.0);
   // Soft charge front + a saturated tail on the *same* fluid geometry.
   // The edge stays continuous when the slider moves, without creating meshes.
   float progress=1.0-smoothstep(uCharge-.026,uCharge+.026,u);
   float chargeLevel=smoothstep(.005,.92,uCharge);
   float chargeFront=exp(-pow((u-uCharge)/.038,2.0))*chargeLevel;
   float flowPulse=1.0+(.045+.055*clamp(uFlow/2.5,0.0,1.0))*sin(uTravel*1.22+uSeed);
   float front=.68+.32*max(0.0,normalize(vEyeNormal).z);
   vec3 pearl=mix(uColor,vec3(.88,.96,1.0),.05+.16*core);
   vec3 fluidColor=pearl*(.40*rim+1.03*core)*front;
   vec3 trailColor=uColor*(progress*chargeLevel*.46+chargeFront*.73);
   vec3 color=(fluidColor+trailColor+uColor*.008)*(.22+2.05*pow(clamp(uEnergy,0.0,1.0),1.62))*flowPulse;
   float alpha=clamp(surface*.70+core*.17+progress*chargeLevel*.21+chargeFront*.12+.015,0.0,.98);
   gl_FragColor=vec4(color,alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

function buildEnergy(anchor, data) {
  const flat = data.jg_energy_path_xyz || [];
  if (!Array.isArray(flat) || flat.length<18) return null;
  const pts=[];
  for(let i=0;i<flat.length;i+=3) pts.push(new THREE.Vector3(flat[i],flat[i+1],flat[i+2]));
  // glTF may rotate Blender's Z-up vertex coordinates into Y-up; compare to the real conduit.
  const geom = anchor.geometry;
  geom.computeBoundingBox();
  const position=geom.attributes.position;
  const candidates=[
    (p)=>p.clone(),
    (p)=>new THREE.Vector3(p.x,p.z,-p.y),
    (p)=>new THREE.Vector3(p.x,-p.z,p.y),
  ];
  let chosen=0, best=Infinity;
  candidates.forEach((convert,i)=>{
    let sum=0;
    for(let j=0;j<pts.length;j+=Math.max(1,Math.floor(pts.length/12))){
      const p=convert(pts[j]); let dist=Infinity;
      for(let k=0;k<position.count;k+=Math.max(1,Math.floor(position.count/1500))){
        const dx=p.x-position.getX(k),dy=p.y-position.getY(k),dz=p.z-position.getZ(k);
        const dd=dx*dx+dy*dy+dz*dz;if(dd<dist)dist=dd;
      }
      sum+=dist;
    }
    if(sum<best){best=sum;chosen=i}
  });
  const line=pts.map(candidates[chosen]);
  const ring=data.jg_energy_type!=='headband';
  const curve=new THREE.CatmullRomCurve3(line,ring,'centripetal',.48);
  const tubular=ring?88:112;
  const width=ring?.013:.096;
  const tube=new THREE.TubeGeometry(curve,tubular,width,ring?8:10,ring);
  const uniforms={
    uColor:{value:state.color.clone()},uEnergy:{value:state.energy},
    uCharge:{value:state.charge},uFlow:{value:state.flow},
    uTime:{value:0},uTravel:{value:0},uFusion:{value:state.fusion},
    uDirection:{value:ring?(data.jg_energy_type==='left_ear'?-1:1):1},
    uSeed:{value:ring?(data.jg_energy_type==='left_ear'?1.7:3.7):.12}
  };
  const mat=new THREE.ShaderMaterial({vertexShader:shaderVertex,fragmentShader:shaderFragment,uniforms,transparent:true,side:THREE.FrontSide,depthWrite:false,blending:THREE.NormalBlending,toneMapped:true});
  const mesh=new THREE.Mesh(tube,mat);
  mesh.name='OTTO_WEB_FLUID_'+data.jg_energy_type;
  mesh.frustumCulled=false;mesh.renderOrder=8;
  anchor.add(mesh);
  energyTubes.push({mesh,uniforms,type:data.jg_energy_type});
  const curveBox=new THREE.Box3().setFromPoints(line);
  const geomCenter=geom.boundingBox.getCenter(new THREE.Vector3());
  const pathCenter=curveBox.getCenter(new THREE.Vector3());
  const shift=geomCenter.clone().sub(pathCenter);
  return {type:data.jg_energy_type,points:pts.length,orientation:chosen,fit:best.toFixed(3),geomCenter:geomCenter.toArray(),pathCenter:pathCenter.toArray(),shift:shift.toArray(),geomSize:geom.boundingBox.getSize(new THREE.Vector3()).toArray(),pathSize:curveBox.getSize(new THREE.Vector3()).toArray()};
}

function decorateMaterials(root) {
  const shared=new WeakMap();
  root.traverse((obj)=>{
    if(!obj.isMesh) return;
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    const mapped=materials.map((mat)=>{
      if(!mat)return mat;
      if(shared.has(mat))return shared.get(mat);
      const name=mat.name||'';
      let m=mat;
      if(name.includes('O6T_B_MAT_SEMITRANSPARENT_CYAN_RING_BASE') || name.includes('O6T_C_REACTIVE_DARK_INSET')){
        m=mat.clone();m.color.set('#1e5165');m.roughness=.20;
        m.metalness=.20;m.forceSinglePass=true;
        if(name.includes('REACTIVE_DARK_INSET')){m.color.set('#172b43');m.roughness=.25}
        reactiveMaterials.push({material:m,dark:name.includes('REACTIVE_DARK_INSET')});
      }else if(name.includes('O6S_MAT_OPTICAL_CONDUIT_GLASS') || name.includes('O6T_B_MAT_OPTICAL_RING_GLASS')){
        m=mat.clone();
        m.transparent=true;m.opacity=.13;m.depthWrite=false;m.metalness=.035;
        m.roughness=.10;m.color.set('#b7dce9');m.side=THREE.FrontSide;
        m.forceSinglePass=true;
      }else if(name.includes('MAT_VISOR_OBSIDIAN')){
        m=mat.clone();m.roughness=Math.max(.20,m.roughness);
      }else if(name.includes('MAT_GRAPHITE_')){
        m=mat.clone();m.roughness=Math.max(.27,m.roughness);
      }
      shared.set(mat,m);
      return m;
    });
    obj.material=Array.isArray(obj.material)?mapped:mapped[0];
  });
}


try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.28;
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
  decorateMaterials(model);
  model.traverse(o=>{if(o.isMesh&&o.userData?.jg_energy_path_xyz)buildEnergy(o,o.userData)});
  stage.dataset.energyChannels=String(energyTubes.length);
  let flowDistance=0;
  const flowByMode={idle:.62,news:1.32,repo:.84,video:1.15};
  let flowTarget=flowByMode.idle;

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
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile.matches?1.35:1.8));
    const w=Math.max(stage.clientWidth,1),h=Math.max(stage.clientHeight,1);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    const distance=Math.max(size.y*1.95,size.x/(2*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect)*1.24,size.z*2.6);
    camera.position.set(size.x*.36,size.y*.12,distance);camera.lookAt(0,0,0);
    renderer.render(scene,camera);
  }
  function updateTarget(event){
    const d=event.detail||{};
    const mode=poses[d.mode]?d.mode:"idle",pose=poses[mode];
    const local=THREE.MathUtils.clamp(d.local||0,0,1),slide=THREE.MathUtils.clamp(d.slide||0,0,1);
    Object.assign(target,pose);flowTarget=flowByMode[mode];
    target.phase=THREE.MathUtils.clamp(pose.phase+(local-.5)*.12+(slide-.5)*.10,.03,.94);
    target.yaw+=d.active?(slide-.5)*.09:0;
    target.pitch+=d.active?THREE.MathUtils.clamp((d.relative||0)*.09,-.05,.05):0;
    target.roll+=d.active?(slide-.5)*.06:0;
    stage.dataset.pose=mode;stage.dataset.expression=({idle:"relaxed",news:"surprised",repo:"curious",video:"happy"})[mode];
    if(reduced.matches)draw(0,true);
  }
  function draw(t,still=false){
    const elapsed=last?Math.max(0,(t-last)/1000):0;last=t;
    const dt=Math.min(elapsed,.12);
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
    // The exact original optical flow geometry and shader, driven by contextual energy.
    state.energy=THREE.MathUtils.lerp(.50,.94,THREE.MathUtils.clamp(current.energy,0,1));
    state.flow+=(flowTarget-state.flow)*(still?1:1-Math.exp(-dt*5));
    if(!still)flowDistance+=Math.min(elapsed,.25)*state.flow*(.68+1.12*state.flow);
    const luminous=Math.pow(state.energy,1.55);
    for(const item of energyTubes){
      const u=item.uniforms;
      u.uColor.value.copy(state.color);u.uEnergy.value=state.energy;u.uCharge.value=0;
      u.uFlow.value=state.flow;u.uTravel.value=flowDistance;u.uTime.value=t*.001;u.uFusion.value=state.fusion;
    }
    for(const r of reactiveMaterials){
      r.material.color.copy(state.color).multiplyScalar(r.dark?.11:.18);
      r.material.emissive.copy(state.color).multiplyScalar(r.dark?.012+.058*luminous:.010+.265*luminous);
    }
    rim.intensity=1.2+current.energy*.85;
    stage.dataset.energyTravel=flowDistance.toFixed(3);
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

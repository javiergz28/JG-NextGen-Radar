import * as THREE from "three";
import { GLTFLoader } from "./assets/three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "./assets/three/addons/utils/BufferGeometryUtils.js";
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

const r4BatchRequested=true;
function batchHeadHardware(root){
  const result={enabled:r4BatchRequested,groups:0,sources:0,drawCallsSaved:0,meshes:[]};
  if(!r4BatchRequested)return result;
  const head=root.getObjectByName('CTRL_HEAD');
  if(!head?.isBone)return result;
  const eligible=head.children.filter(o=>{
    if(!o.isMesh||o.isSkinnedMesh||o.children.length||!o.visible)return false;
    if(!/^(O6P_[LR]_|O6T_D_MESH_HEADSET_(LEFT|RIGHT)_HINGE)/.test(o.name))return false;
    const mat=o.material,g=o.geometry;
    if(Array.isArray(mat)||!mat||mat.transparent||mat.opacity<1||mat.transmission>0)return false;
    if(!g?.index||g.groups.length||!g.attributes.position||g.morphAttributes.position?.length)return false;
    o.updateMatrix();
    return o.matrix.determinant()>0;
  });
  const buckets=new Map();
  for(const mesh of eligible){
    const g=mesh.geometry,key=mesh.material.uuid+'|'+Object.keys(g.attributes).sort().join(',')+'|'+
      Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b)).map(([name,a])=>
        name+':'+a.itemSize+':'+a.array.constructor.name+':'+a.normalized).join('|');
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(mesh);
  }
  for(const meshes of buckets.values()){
    if(meshes.length<2)continue;
    const geometries=meshes.map(o=>o.geometry.clone().applyMatrix4(o.matrix));
    let merged=null;
    try{merged=mergeGeometries(geometries,false)}finally{
      for(const geometry of geometries)geometry.dispose();
    }
    if(!merged)continue;
    merged.computeBoundingSphere();
    const batched=new THREE.Mesh(merged,meshes[0].material);
    batched.name='OTTO_R4_HEAD_BATCH_'+meshes[0].material.name;
    batched.renderOrder=meshes[0].renderOrder;
    head.add(batched);
    for(const original of meshes)original.visible=false;
    result.groups++;
    result.sources+=meshes.length;
    result.drawCallsSaved+=meshes.length-1;
    result.meshes.push({name:batched.name,sources:meshes.map(o=>o.name),
      triangles:merged.index.count/3});
  }
  return result;
}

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
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"high-performance"});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.28;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.transmissionResolutionScale=.65;
  stage.append(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(38,1,.05,200);
  scene.add(new THREE.HemisphereLight(0x91c9f1,0x0b1424,1.15));
  const light=(color,intensity,x,y,z)=>{const l=new THREE.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l);return l};
  light(0xe4f6ff,3.2,-3.8,5,6);
  const rim=light(0x00d9e8,2.6,2.8,3.5,-5);
  light(0x8195b8,1.3,4,-1,4);
  const holder=new THREE.Group();scene.add(holder);
  const gltf=await new GLTFLoader().loadAsync("./assets/otto.glb");
  const model=gltf.scene;
  decorateMaterials(model);
  model.traverse(o=>{if(o.isMesh&&o.userData?.jg_energy_path_xyz)buildEnergy(o,o.userData)});
  stage.dataset.energyChannels=String(energyTubes.length);
  let flowDistance=0;
  const flowByMode={idle:1.35,news:2.15,repo:1.85,video:1.65};
  // Section colors are confined to the optical energy, eyes and their light.
  const colors={idle:"#00D9E8",news:"#FFB45C",repo:"#A079FF",video:"#44E7A8"};
  const targetColor=new THREE.Color(colors.idle);
  stage.dataset.energyTarget=colors.idle;
  const earLights=[-1.5,1.5].map(x=>{const l=new THREE.PointLight(0x00d9e8,.38,3,2);l.position.set(x,3.05,0);model.add(l);return l});
  try{const batching=batchHeadHardware(model);stage.dataset.drawCallsSaved=String(batching.drawCallsSaved)}catch(e){console.warn("OTTO: batching skipped",e)}

  let flowTarget=flowByMode.idle;

  const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  model.position.sub(center);holder.add(model);
  const mixer=gltf.animations.length?new THREE.AnimationMixer(model):null;
  const clip=gltf.animations[0];
  if(mixer){mixer.clipAction(clip).play();mixer.setTime(0);}
  // Runtime expressions use the original eyes, controls, geometry and cyan material.
  model.updateMatrixWorld(true);
  // Preserve the GLB blink track. Expression geometry lives on a separate
  // pivot; never multiply the previous frame's animated bone scale.
  const eyes=["CTRL_EYE_L","CTRL_EYE_R"].map((name,i)=>{
    const node=model.getObjectByName(name);
    if(!node)return {node};
    const track=clip?.tracks.find(t=>t.name===name+".scale");
    const blink=track?.createInterpolant();
    const base=node.scale.clone();
    const smile=model.getObjectByName(i===0?"O6T_D_MESH_EYE_LEFT_SMILE":"O6T_D_MESH_EYE_RIGHT_SMILE");
    if(!smile?.isMesh||Array.isArray(smile.material))return {node,base,blink};
    smile.geometry.computeBoundingBox();
    const bounds=smile.geometry.boundingBox,center=bounds.getCenter(new THREE.Vector3());
    const pivot=new THREE.Group();
    pivot.position.copy(smile.position).add(center.clone().multiply(smile.scale).applyQuaternion(smile.quaternion));
    pivot.quaternion.copy(smile.quaternion);pivot.scale.copy(smile.scale);
    node.add(pivot);pivot.add(smile);
    smile.position.copy(center).negate();smile.quaternion.identity();smile.scale.set(1,1,1);
    const home=pivot.scale.clone();
    const attr=smile.geometry.attributes.position;
    const samples=[];
    for(let k=0;k<attr.count;k++)samples.push([attr.getX(k)-center.x,attr.getZ(k)-center.z]);
    function sampledDepth(x){
      let sum=0,count=0,nearest=Infinity,near=0;
      for(const point of samples){const d=Math.abs(point[0]-x);if(d<.024){sum+=point[1];count++}if(d<nearest){nearest=d;near=point[1]}}
      return count?sum/count:near;
    }
    const zl=sampledDepth(-.12),zr=sampledDepth(.12),slope=(zr-zl)/.24,depth=(x)=>(zl+zr)*.5+.045+slope*x-.012*Math.pow(x/.19,2);
    const pts=[],spiralPts=[];
    for(let k=0;k<64;k++){const a=2*Math.PI*k/64,x=.158*Math.cos(a);pts.push(new THREE.Vector3(x,.15*Math.sin(a),depth(x)))}
    for(let k=0;k<80;k++){const f=k/79,a=-.35+3.5*Math.PI*f,r=.125*(1-f)+.025,x=r*Math.cos(a);spiralPts.push(new THREE.Vector3(x,r*Math.sin(a),depth(x)+.008))}
    smile.material=smile.material.clone();
    const ringMaterial=smile.material.clone(),spiralMaterial=smile.material.clone();
    for(const mat of [smile.material,ringMaterial,spiralMaterial]){mat.transparent=true;mat.depthWrite=false;}
    const ring=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true,"centripetal"),80,.025,7,true),ringMaterial);
    const spiral=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts,false,"centripetal"),72,.018,7,false),spiralMaterial);
    ring.visible=false;spiral.visible=false;pivot.add(ring,spiral);
    return {node,base,blink,smile,pivot,home,ring,spiral,sign:i===0?-1:1};
  });
  const tentacleActors=[];
  const tentacleGestureWeights={idle:1,greeting:0,processing:0,charging:0,complete:0,failed:0};
  const GESTURE_KEYS=Object.keys(tentacleGestureWeights);
  const ottoJointBounds={x:[.27,.44,.53,.59],y:[.25,.38,.45,.49],z:[.30,.43,.53,.59]};
  const ottoBodyMotion={cog:null,head:null,cogPitch:new THREE.Euler(),headPitch:new THREE.Euler(),cogQ:new THREE.Quaternion(),headQ:new THREE.Quaternion(),bob:0,tilt:0,headTilt:0,accent:0};
  let tentacleMoodStart=0,tentacleIntensity=1,tentacleApplied=1,tentaclePhase=0,playing=true,currentExpressionMode="greeting";
  let revealPose={greeting:0,beat:0,flourish:0,progress:1};
  let activeMode="idle",life=0;
function setupTentacleActors(root){
  const segments=['BASE','MID_A','MID_B','TIP'];
  ottoBodyMotion.cog=root.getObjectByName('CTRL_COG');
  ottoBodyMotion.head=root.getObjectByName('CTRL_HEAD');
  if(!ottoBodyMotion.cog?.isBone||!ottoBodyMotion.head?.isBone)throw new Error('CTRL_COG / CTRL_HEAD no disponibles para animación expresiva');
  for(let i=1;i<=6;i++){
    const prefix='T'+String(i).padStart(2,'0');
    const bones=segments.map(s=>root.getObjectByName(prefix+'_'+s));
    if(bones.some(b=>!b||!b.isBone))throw new Error('Rig de tentáculo incompleto: '+prefix);
    if(bones[1].parent!==bones[0]||bones[2].parent!==bones[1]||bones[3].parent!==bones[2])
      throw new Error('Cadena de tentáculo inconsistente: '+prefix);
    tentacleActors.push({
      name:prefix,index:i-1,side:i<=3?-1:1,
      outer:[1,6].includes(i),inner:[3,4].includes(i),
      bones,deltas:segments.map(()=>new THREE.Quaternion()),
      eulers:segments.map(()=>new THREE.Euler(0,0,0,'XYZ')),
      angles:segments.map(()=>new THREE.Vector3()),originalBones:bones.map(b=>b.name)
    });
  }
}
function updateTentacles(dt){
  // Never accumulate local rotation while paused or before O5's AnimationMixer update.
  if(!playing||!mixer||tentacleActors.length!==6)return;
  const alpha=1-Math.exp(-Math.min(dt,.075)*6.3);
  for(const key of GESTURE_KEYS){
    tentacleGestureWeights[key]=THREE.MathUtils.lerp(
      tentacleGestureWeights[key],key===currentExpressionMode?1:0,alpha);
  }
  tentacleApplied=THREE.MathUtils.lerp(tentacleApplied,tentacleIntensity,alpha);
  const w=tentacleGestureWeights;
  // Time integral avoids phase jumps when the user adjusts the movement dial.
  tentaclePhase+=Math.min(dt,.075)*(.55+.75*tentacleApplied);
  const t=tentaclePhase,strength=1.47*Math.pow(tentacleApplied,1.28);
  const elapsed=Math.max(0,t-tentacleMoodStart);
  const arrival=Math.exp(-elapsed*1.35);
  const cheer=Math.max(0,Math.sin(elapsed*8.2))*Math.exp(-elapsed*.24);
  const countdown=state.charge;
  for(const actor of tentacleActors){
    const i=actor.index,side=actor.side;
    const outer=actor.outer?1:.55,inner=actor.inner?1:.42;
    for(let j=0;j<4;j++){
      const tip=j/3, lag=j*.81;
      const jointWeight=[.45,.92,1.13,1.03][j];
      // Idle: clearly readable underwater breathing without frantic movement.
      let x=w.idle*(.028+.066*tip)*Math.sin(t*1.45+i*.84-lag);
      let y=w.idle*(.018+.050*tip)*Math.cos(t*1.02+i*.7-lag);
      let z=w.idle*(.042+.074*tip)*Math.sin(t*1.25+i*1.14-lag);
      // Greeting: outer arms wave visibly, other arms echo the greeting.
      // One side starts half a beat later, making the character feel responsive.
      const hello=Math.sin(t*4.6+(side>0?1.3:0)-j*.93);
      const waveScale=actor.outer?1:.55;
      x+=w.greeting*(.087+.215*tip)*waveScale*hello;
      y+=w.greeting*(.040+.132*tip)*waveScale*Math.cos(t*4.6+(side>0?1.3:0)-j*.93);
      z+=w.greeting*side*(.090+.206*tip)*waveScale*(.45+.55*Math.sin(t*3.2+i*.36));
      x+=w.greeting*arrival*.12*(actor.outer?1:.35);
      // Processing: two central arms perform alternating 'typing' beats.
      const think=Math.sin(t*5.5+(i%2)*Math.PI+j*.76);
      x+=w.processing*(.062+.232*tip)*inner*think;
      y+=w.processing*(.018+.135*tip)*inner*Math.sin(t*4.1+i*.75-j*1.15);
      z+=w.processing*side*(.066+.169*tip)*inner*Math.sin(t*4.75+i*.45+lag);
      // Charging: a fast ripple travels from base to tip, amplitude grows with power.
      const chargeWave=Math.sin(t*(3.5+1.8*countdown)-i*.68-j*1.06);
      const chargeScale=.54+.46*countdown;
      x+=w.charging*(.074+.223*tip)*chargeScale*chargeWave;
      y+=w.charging*(.055+.166*tip)*chargeScale*Math.cos(t*3.15-i*.7-j*1.06);
      z+=w.charging*side*(.064+.179*tip)*chargeScale*Math.sin(t*2.85+i*.65+j*.85);
      // Success: arms open in a celebratory V and bounce to two emphatic beats.
      const dance=Math.sin(t*5.15+i*.57-j*.78);
      x+=w.complete*side*(.071+.178*tip)*dance;
      y+=w.complete*(.083+.171*tip)*Math.sin(t*4.4+i*.73-j*.62);
      z+=w.complete*side*(.148+.236*tip)*(.88+.23*Math.sin(t*4.8+i*.62));
      z+=w.complete*side*cheer*.09;
      // Failure: theatrical 'oh no' droop and tiny perplexed oscillation.
      const shiver=Math.sin(t*6.9+i*1.2+j*.56);
      x+=w.failed*(-.091-.177*tip)+w.failed*(.023+.009*tip)*shiver;
      y+=w.failed*(.026+.075*tip)*shiver;
      z+=w.failed*(-side)*(.111+.192*tip)+w.failed*.022*Math.cos(t*6.6+i*.85-j*.52);
      // Scroll choreography is additive to O5; outer tentacles lead a two-beat wave.
      const greet=revealPose.greeting||0,beat=revealPose.beat||0,flourish=revealPose.flourish||0;
      const lead=actor.outer?1:actor.inner?.28:.55;
      const delayed=Math.sin((revealPose.progress||0)*Math.PI*9-j*.67+(side>0?0:1.35));
      x+=greet*lead*(.09+.28*tip)*delayed+flourish*(.06+.09*tip);
      y+=greet*lead*(.05+.14*tip)*Math.cos((revealPose.progress||0)*Math.PI*9-j*.67);
      z+=greet*side*lead*(.11+.24*tip)*(1+.25*beat)+flourish*side*.11;
      // Restrict the roots more strongly than the distal joints to protect the body silhouette.
      const boundX=ottoJointBounds.x[j],boundY=ottoJointBounds.y[j],boundZ=ottoJointBounds.z[j];
      x=THREE.MathUtils.clamp(x*jointWeight*strength,-boundX,boundX);
      y=THREE.MathUtils.clamp(y*jointWeight*strength,-boundY,boundY);
      z=THREE.MathUtils.clamp(z*jointWeight*strength,-boundZ,boundZ);
      actor.angles[j].set(x,y,z);
      actor.eulers[j].set(x,y,z,'XYZ');
      actor.bones[j].quaternion.multiply(actor.deltas[j].setFromEuler(actor.eulers[j]));
    }
  }
  // A very small whole-body performance makes the motion visible at web scale.
  // Apply only AFTER O5, with reused quaternions and no frame-to-frame accumulation.
  const body=ottoBodyMotion;
  const bob=strength*(
    w.idle*.035*Math.sin(t*1.35)+
    w.greeting*(.045*Math.sin(t*4.3)+.032*arrival)+
    w.processing*.029*Math.sin(t*5.1)+
    w.charging*(.025+.052*state.charge)*Math.sin(t*3.6)+
    w.complete*(.052+.073*cheer+.026*Math.sin(t*4.8))+
    w.failed*(-.081+.016*Math.sin(t*6.1))
  );
  const sway=strength*(
    w.idle*.018*Math.sin(t*1.15)+
    w.greeting*.055*Math.sin(t*3.15)+
    w.processing*.028*Math.sin(t*3.8)+
    w.charging*.040*Math.sin(t*3.2)+
    w.complete*.076*Math.sin(t*4.4)+
    w.failed*.036*Math.sin(t*6.7)
  );
  const nod=strength*(
    w.idle*.018*Math.sin(t*1.28)+
    w.greeting*.040*Math.sin(t*3.75)+
    w.processing*.053*Math.sin(t*4.5)+
    w.charging*.033*Math.sin(t*3.8)+
    w.complete*(-.045+.042*Math.sin(t*5.0))+
    w.failed*(.077+.018*Math.sin(t*6.5))
  );
  body.bob=THREE.MathUtils.clamp(bob,-.12,.17);
  body.tilt=THREE.MathUtils.clamp(sway,-.09,.09);
  body.headTilt=THREE.MathUtils.clamp(nod,-.085,.095);
  body.accent=cheer;
  body.cog.position.y+=body.bob;
  body.cogPitch.set(0,0,body.tilt);
  body.cog.quaternion.multiply(body.cogQ.setFromEuler(body.cogPitch));
  body.headPitch.set(body.headTilt,0,body.tilt*.28);
  body.head.quaternion.multiply(body.headQ.setFromEuler(body.headPitch));
  // SkinnedMesh reads refreshed bone matrices during the next renderer.render.
}

  setupTentacleActors(model);
  stage.dataset.tentacleJoints=String(tentacleActors.reduce((n,a)=>n+a.bones.length,0));

  const poses={
    idle:{yaw:.04,pitch:0,roll:0,x:0,y:0,energy:.35,eyeL:1,eyeR:1,ring:1,phase:.10,gesture:0},
    news:{yaw:-.13,pitch:-.09,roll:-.025,x:-.025,y:.055,energy:1.1,eyeL:1.07,eyeR:1.07,ring:1,phase:.34,gesture:.12},
    repo:{yaw:-.14,pitch:.07,roll:.12,x:.018,y:.025,energy:.65,eyeL:.90,eyeR:1.00,ring:1,phase:.60,gesture:.075},
    video:{yaw:-.04,pitch:-.025,roll:-.07,x:-.01,y:.025,energy:.9,eyeL:.78,eyeR:.78,ring:0,phase:.80,gesture:.16}
  };
  const target={...poses.idle};
  stage.dataset.pose="idle";stage.dataset.expression="relaxed";stage.dataset.eyeRig=eyes.every(e=>e.ring)?"expression-ready":"original";
  const current={...target};
  let stopped=false,frame=0,last=0,warmFrames=0,arrival=0;
  stage.dataset.entrance="preparing";
  function resize(){
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile.matches?1.35:1.6));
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
    Object.assign(target,pose);flowTarget=flowByMode[mode];activeMode=mode;targetColor.set(colors[mode]);stage.dataset.energyTarget=colors[mode];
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
    if(!still)life+=dt;
    const greet=activeMode==="idle"&&life<3.2;
    const nextMode=greet?"greeting":({idle:"idle",news:"greeting",repo:"processing",video:"complete"})[activeMode];
    if(nextMode!==currentExpressionMode){currentExpressionMode=nextMode;tentacleMoodStart=tentaclePhase}
    revealPose={greeting:greet?Math.sin(Math.PI*Math.min(1,life/3.2))*.8:0,beat:greet?Math.sin(life*4):0,flourish:0,progress:Math.min(1,life/3.2)};
    if(mixer){if(still)mixer.setTime(0);else mixer.update(dt);}

    // Sample the original scale channel at the absolute clip time. The mixer
    // can skip writing unchanged values, so reading node.scale would compound
    // expression scaling frame after frame.
    const clipTime=clip&&clip.duration>0?mixer.time%clip.duration:0;
    const cameraYaw=Math.atan2(camera.position.x,camera.position.z)-current.yaw;
    const rear=1-THREE.MathUtils.smoothstep(Math.abs(cameraYaw),1.35,1.82);
    let maxEyeScale=0;
    eyes.forEach(({node,base,blink,smile,pivot,home,ring,spiral,sign},i)=>{
      if(!node)return;
      const sampled=blink?.evaluate(clipTime);
      node.scale.set(base.x,THREE.MathUtils.clamp(sampled?.[1]??base.y,.06,1),base.z);
      if(!pivot)return;
      const expression=THREE.MathUtils.clamp(i===0?current.eyeL:current.eyeR,.80,1.06);
      const angle=Math.abs(cameraYaw);
      const far=cameraYaw*sign<0?1-THREE.MathUtils.smoothstep(angle,.58,.94):1;
      const visible=rear*far;
      pivot.scale.copy(home);pivot.scale.y*=expression;
      pivot.rotation.z=sign*THREE.MathUtils.clamp(current.roll*.22,-.035,.035);
      const amount=THREE.MathUtils.clamp(current.ring,0,1);
      const thinking=activeMode==="repo";
      const opacity=visible*amount;
      smile.visible=visible*(1-amount)>.025;smile.material.opacity=visible*(1-amount);
      ring.visible=opacity>.025&&!(thinking&&i===1);ring.material.opacity=opacity;
      spiral.visible=opacity>.025&&thinking&&i===1;spiral.material.opacity=opacity;
      for(const glyph of [smile,ring,spiral]){
        glyph.material.color.copy(state.color);
        glyph.material.emissive?.copy(state.color);
      }
      maxEyeScale=Math.max(maxEyeScale,node.scale.y*expression);
    });
    stage.dataset.eyeMaxScale=maxEyeScale.toFixed(4);
    if(!still)updateTentacles(dt);
    holder.position.x=still?0:current.x*size.x;
    holder.position.y=(still?0:Math.sin(t*.00075)*size.y*.021)+current.y*size.y;
    holder.rotation.set(still?0:current.pitch,still?0:current.yaw+Math.sin(t*.00035)*.025,still?0:current.roll);
    // The exact original optical flow geometry and shader, driven by contextual energy.
    state.color.lerp(targetColor,still?1:1-Math.exp(-dt*5));
    stage.dataset.energyColor="#"+state.color.getHexString();
    state.energy=THREE.MathUtils.lerp(.68,1,THREE.MathUtils.clamp(current.energy,0,1));
    state.fusion=THREE.MathUtils.lerp(.35,.72,THREE.MathUtils.clamp(current.energy,0,1));
    state.flow+=(flowTarget-state.flow)*(still?1:1-Math.exp(-dt*5));
    if(!still)flowDistance+=Math.min(elapsed,.5)*state.flow*(.68+1.12*state.flow);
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
    rim.color.copy(state.color);rim.intensity=.72+2.50*luminous;
    for(const l of earLights){l.color.copy(state.color);l.intensity=.05+.92*luminous;}
    stage.dataset.energyTravel=flowDistance.toFixed(3);
    stage.dataset.motionTime=tentaclePhase.toFixed(3);
    renderer.render(scene,camera);
    if(still){
      arrival=1;stage.dataset.entrance="complete";
      renderer.domElement.style.transform="none";
    }else{
      warmFrames++;
      if(warmFrames>=3){
        arrival=Math.min(1,arrival+dt/1.15);
        const ease=1-Math.pow(1-arrival,3);
        renderer.domElement.style.transform="translate3d("+((1-ease)*112)+"%,0,0) rotate("+((1-ease)*7)+"deg)";
        stage.dataset.entrance=arrival>=1?"complete":"entering";
      }
    }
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

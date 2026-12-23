import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const $=id=>document.getElementById(id),canvas=$("game"),radar=$("radar"),rctx=radar.getContext("2d");
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:"high-performance"});
const isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,isMobile?1:1.15));renderer.setSize(canvas.clientWidth||1200,canvas.clientHeight||720,false);
renderer.shadowMap.enabled=false;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x020711);scene.fog=new THREE.FogExp2(0x07182b,.00010);
const skyGeo=new THREE.SphereGeometry(7800,24,16);
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{uTime:{value:0}},vertexShader:"varying vec3 vDir; void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",fragmentShader:"varying vec3 vDir;uniform float uTime; float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);} float fbm(vec3 p){float v=0.0,a=.55;for(int i=0;i<3;i++){v+=noise(p)*a;p*=2.03;a*=.5;}return v;} void main(){vec3 d=normalize(vDir);float n=fbm(d*5.2+vec3(0.,uTime*.002,0.));float band=fbm(d*vec3(9.,3.,9.)+vec3(1.7,0.,2.));float cloud=smoothstep(.43,.78,n*.72+band*.32);vec3 col=vec3(.002,.006,.016);col+=cloud*vec3(.025,.075,.16);col+=pow(cloud,2.2)*vec3(.055,.095,.16);float stars=step(.9978,hash(floor(d*2400.)));col+=stars*vec3(.72,.83,1.0);float glow=pow(max(0.,1.-abs(d.y+.18)*3.2),5.);col+=glow*vec3(.012,.026,.065);gl_FragColor=vec4(col,1.);}"});
const sky=new THREE.Mesh(skyGeo,skyMat);sky.frustumCulled=false;scene.add(sky);
const camera=new THREE.PerspectiveCamera(58,1,1,9000);
scene.add(new THREE.HemisphereLight(0x9fcfff,0x10182d,2.1));
const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(-900,1400,600);sun.castShadow=false;scene.add(sun);
// Open-space scene: no artificial floor or ground grid.
const starGeo=new THREE.BufferGeometry(),starPos=[],starColors=[];for(let i=0;i<2600;i++){starPos.push((Math.random()-.5)*6500,Math.random()*2600-300,(Math.random()-.5)*5000);const v=.55+Math.random()*.45;starColors.push(v*.72,v*.84,v)}starGeo.setAttribute("position",new THREE.Float32BufferAttribute(starPos,3));starGeo.setAttribute("color",new THREE.Float32BufferAttribute(starColors,3));scene.add(new THREE.Points(starGeo,new THREE.PointsMaterial({size:2.2,sizeAttenuation:true,vertexColors:true,transparent:true,opacity:.9})));
const world={width:3000,height:2000};let socket,myId=null,players=[],npcs=[],cargo=[],asteroids=[],joined=false,selected=null,lastMove=0,lastUi=0,lastWorldSync=0,dest=null,shots=[],touchMove={x:0,y:0};
let me={x:1500,y:1000,angle:0,hp:100,shield:100,credits:0,exp:0,level:1,faction:"EA",name:"Pilot",fuel:100,ores:{Fe:0,Ti:0,Kr:0},reputation:0,modules:0,cargoUsed:0};
const color=f=>f==="EA"?0x49baff:f==="MD"?0xff5868:0x69e68c,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const playerMeshes=new Map(),alienMeshes=new Map(),cargoMeshes=new Map(),asteroidMeshes=new Map(),shotMeshes=[];
const mat=(c,metal=.65)=>new THREE.MeshStandardMaterial({color:c,metalness:metal,roughness:.32,emissive:c,emissiveIntensity:.13});
function makeShip(c,alien=false){
 const g=new THREE.Group(), C=new THREE.Color(c);
 const standard=(color,metalness=.7,roughness=.28,emissive=0)=>new THREE.MeshStandardMaterial({color,metalness,roughness,emissive:color,emissiveIntensity:emissive});
 const glow=(color,intensity=1.5)=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,metalness:.35,roughness:.2});
 const add=(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=false;m.receiveShadow=false;g.add(m);return m};
 if(!alien){
  // GOLIATH BATTLECRUISER — twin crescent blades and narrow central hull,
  // rebuilt to match the supplied front/top reference silhouette.
  const hull=standard(0x89929a,.94,.24,.1),silver=standard(0xd0d5d8,.92,.2,.08),edge=standard(0x59636d,.9,.24,.08),dark=standard(0x111820,.9,.3,.04),red=standard(0x9d2936,.72,.28,.18),redGlow=glow(0xff563e,1.35),glass=glow(0x9bdff0,1.45),thruster=glow(0x7bdcff,2.4);
  // Long, very slim central keel; bow points toward +X.
  add(new THREE.ConeGeometry(5.2,84,8),hull,16,0,0,0,0,-Math.PI/2);
  add(new THREE.CylinderGeometry(3.8,5.4,48,8),dark,-12,0,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(8,29,6),silver,2,0,0);
  add(new THREE.BoxGeometry(5,22,8),dark,-13,0,0);
  // Raised narrow bridge and armored dorsal spine.
  add(new THREE.ConeGeometry(3.4,23,7),silver,8,4,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(4.2,13,4),glass,10,5,0);
  add(new THREE.BoxGeometry(3,30,4),edge,-3,0,0);
  // Two long hooked crescent blades. Extruded in the ship plane for a
  // clean silhouette when viewed from the game's overhead camera.
  const makeBlade=(side)=>{
   const s=new THREE.Shape();
   s.moveTo(1,side*7);
   s.bezierCurveTo(13,side*15,25,side*42,48,side*61);
   s.bezierCurveTo(43,side*38,36,side*17,23,side*4);
   s.bezierCurveTo(15,side*-2,7,side*1,1,side*7);
   const geo=new THREE.ExtrudeGeometry(s,{depth:4,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:1.1,bevelThickness:.8});
   const blade=add(geo,hull,-2,0,0,Math.PI/2,0,0);
   blade.position.z=side*1.5;
   const line=new THREE.CatmullRomCurve3([
    new THREE.Vector3(2,0,side*8),new THREE.Vector3(15,0,side*18),
    new THREE.Vector3(28,0,side*39),new THREE.Vector3(47,0,side*60)
   ]);
   add(new THREE.TubeGeometry(line,24,1.05,6,false),silver);
   // Inner dark bevel and red insignia on each outer shoulder.
   const plate=add(new THREE.BoxGeometry(13,3,7),red,-5,0,side*24,0,0,side*.12);
   plate.rotation.x=side*.08;
   add(new THREE.BoxGeometry(7,1.4,4),redGlow,-7,2,side*26,0,0,side*.12);
   add(new THREE.SphereGeometry(1.6,8,6),redGlow,4,1,side*13);
  };
  makeBlade(-1);makeBlade(1);
  // Lower swept fins and paired rear engine pods, matching the red side details.
  for(const side of [-1,1]){
   const fin=add(new THREE.ConeGeometry(6,25,5),dark,-25,-1,side*11,Math.PI/2,0,-Math.PI/2);
   fin.scale.set(1,.72,1);
   add(new THREE.BoxGeometry(14,4,8),hull,-24,-2,side*9);
   add(new THREE.BoxGeometry(9,3,6),silver,-29,-3,side*9);
   add(new THREE.BoxGeometry(10,3,7),red,-22,2,side*13,0,0,side*.16);
   add(new THREE.BoxGeometry(5,1.4,4),redGlow,-24,4,side*14);
   add(new THREE.CylinderGeometry(3.2,4.2,15,10),dark,-35,0,side*6,0,0,Math.PI/2);
   add(new THREE.CylinderGeometry(2.2,2.8,3,10),thruster,-43,0,side*6,0,0,Math.PI/2);
   add(new THREE.TorusGeometry(3.2,.7,6,16),silver,-41,0,side*6,0,Math.PI/2,0);
  }
  // Center tail, gun housings and fine metallic panel seams.
  add(new THREE.ConeGeometry(3.5,19,6),silver,-37,0,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(7,3,5),dark,-17,-5,0);
  add(new THREE.BoxGeometry(4,2,4),silver,-20,-6,0);
  add(new THREE.SphereGeometry(2,10,8),glass,18,-2,0);
  const seamMat=standard(0x303b45,.86,.32,.02);
  add(new THREE.BoxGeometry(1,32,1),seamMat,-2,-2,0);
 } else {
  const skin=standard(C,.48,.42,.3),armor=standard(0x202c42,.76,.3,.2),bio=glow(0x8effd0,1.7),eye=glow(0xff4b8c,2.8);
  // Alien silhouettes combine an armored carapace with an organic core.
  const core=add(new THREE.IcosahedronGeometry(14,2),skin,0,0,0);core.scale.set(1.25,.78,1);
  add(new THREE.SphereGeometry(9,18,12),armor,8,3,0).scale.set(1.25,.75,.9);
  add(new THREE.SphereGeometry(5,16,10),bio,14,4,0).scale.set(1.1,.65,.7);
  for(const side of [-1,1]){
   add(new THREE.SphereGeometry(3.1,12,8),eye,16,7,side*4).scale.set(1.2,.7,.65);
   const limb=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-3,0,side*7),new THREE.Vector3(-12,5,side*16),new THREE.Vector3(-21,1,side*22),new THREE.Vector3(-27,-4,side*17)]),18,2.4,7,false);
   add(limb,skin);
   const blade=add(new THREE.ConeGeometry(3.4,17,7),armor,-21,1,side*17,0,0,Math.PI/2);blade.rotation.z=side*.45;
   add(new THREE.TorusGeometry(7,1.2,6,24),bio,-4,1,side*10,Math.PI/2,0,0);
  }
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;add(new THREE.ConeGeometry(2.5,13,6),armor,-9,10*Math.cos(a),10*Math.sin(a),0,0,Math.PI/2+a)}
  add(new THREE.SphereGeometry(4,12,8),glow(0xffb04a,2.1),-13,-3,0);
 }
 g.traverse(o=>{if(o.isMesh)o.castShadow=false});
 return g;
}
const planet=new THREE.Mesh(new THREE.SphereGeometry(210,48,32),new THREE.MeshStandardMaterial({color:0x315d82,roughness:.85,metalness:.08}));planet.position.set(900,-5,-650);scene.add(planet);const ring=new THREE.Mesh(new THREE.TorusGeometry(290,8,8,100),new THREE.MeshStandardMaterial({color:0x7895aa,metalness:.8,roughness:.3}));ring.position.copy(planet.position);ring.rotation.x=1.25;scene.add(ring);
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function pos(x,y,height=0){return new THREE.Vector3(x-1500,height,1000-y)}
function addEntity(map,id,create){let mesh=map.get(id);if(!mesh){mesh=create();scene.add(mesh);map.set(id,mesh)}return mesh}
function disposeObject(root){root.traverse(o=>{if(o.isMesh){o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose()}})}
function connect(){const proto=location.protocol==="https:"?"wss:":"ws:";socket=new WebSocket(proto+"//"+location.host);socket.onopen=()=>$("status").textContent="POŁĄCZONO Z GALAKTYKĄ";socket.onclose=()=>$("status").textContent="ROZŁĄCZONO";socket.onerror=()=>$("status").textContent="BŁĄD POŁĄCZENIA";socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==="welcome"){myId=m.id;world=m.world;players=m.players||[];npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[]}if(m.type==="identified"){joined=true;me.name=m.name;me.faction=m.faction;$("pilotName").textContent=m.name}if(m.type==="state"){players=m.players||[];npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[]}if(m.type==="hit"&&m.target===myId){me.hp=m.hp;me.shield=m.shield??me.shield}if(m.type==="target")selected=m.id;if(m.type==="chat"){$("chatLog").innerHTML+="<br><b>"+m.name+":</b> "+m.text;$("chatLog").scrollTop=$("chatLog").scrollHeight}if(m.type==="notice"||m.type==="kill")$("feed").textContent=m.text||("Zniszczono "+m.name+" · nagroda "+m.reward+" CR");if(m.type==="map"){world=m.world;npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[]}}}
connect();
$("join").onclick=()=>{if(socket?.readyState!==1){$("feed").textContent="Serwer niedostępny";return}socket.send(JSON.stringify({type:"identify",name:$("pilot").value,faction:$("faction").value}))};
$("mapSelect").onchange=e=>{if(joined)socket.send(JSON.stringify({type:"map",map:e.target.value}))};
$("refill").onclick=()=>socket?.send(JSON.stringify({type:"refill"}));
function getMe(){return players.find(p=>p.id===myId)}
function target(){return npcs.find(n=>n.id===selected)||players.find(p=>p.id===selected)||asteroids.find(a=>a.id===selected)}
function setTarget(id){selected=id;socket?.send(JSON.stringify({type:"target",id}));}
function nextTarget(){const list=[...npcs,...asteroids,...players.filter(p=>p.id!==myId&&p.faction!==me.faction)].sort((a,b)=>dist(a,me)-dist(b,me));if(list.length)setTarget(list[0].id)}
function fire(){
 if(!joined||!selected)return;
 const t=target();if(!t)return;
 if(t.ore){socket.send(JSON.stringify({type:"mine",target:selected}));return}
 const weapon=$("weapon").value;
 socket.send(JSON.stringify({type:"shoot",target:selected,weapon}));
 const beams=new THREE.Group();
 const from=pos(me.x,me.y,14),to=pos(t.x,t.y,10);
 const direction=new THREE.Vector3().subVectors(to,from),length=direction.length();
 if(length<1)return;
 const unit=direction.clone().normalize();
 const side=new THREE.Vector3(-unit.z,0,unit.x).normalize();
 const muzzleOffsets=[-9,-3,3,9];
 const isRocket=weapon==="rocket";
 for(let i=0;i<(isRocket?1:4);i++){
  const offset=isRocket?0:muzzleOffsets[i];
  const start=from.clone().addScaledVector(side,offset);
  const end=to.clone().addScaledVector(side,offset*.28);
  const vector=new THREE.Vector3().subVectors(end,start),beamLength=vector.length();
  const center=start.clone().add(end).multiplyScalar(.5);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(isRocket?1.8:3.1,isRocket?1.8:3.1,beamLength,8),new THREE.MeshBasicMaterial({color:isRocket?0xffa04b:0x00ff36,transparent:true,opacity:.96,depthWrite:false,blending:THREE.AdditiveBlending}));
  beam.position.copy(center);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector.normalize());beams.add(beam);
  if(!isRocket){
   const core=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,beamLength,6),new THREE.MeshBasicMaterial({color:0xcaffd0,transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending}));
   core.position.copy(center);core.quaternion.copy(beam.quaternion);beams.add(core);
  }
 }
 scene.add(beams);shots.push({mesh:beams,life:12});
}
$("attack").onclick=fire;$("touchFire")?.addEventListener("pointerdown",e=>{e.preventDefault();fire()});$("touchTarget")?.addEventListener("pointerdown",e=>{e.preventDefault();nextTarget()});
window.addEventListener("keydown",e=>{if([" ","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.code==="Space")fire()});window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);const keys={};
function aim(e){const r=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-r.left)/r.width*2-1;pointer.y=-(e.clientY-r.top)/r.height*2+1;raycaster.setFromCamera(pointer,camera);const p=new THREE.Vector3();raycaster.ray.intersectPlane(ground,p);return{x:p.x+1500,y:1000-p.z}}
canvas.addEventListener("pointerdown",e=>{if(e.target.closest?.(".touch-controls"))return;const q=aim(e);let hit=[...npcs,...asteroids,...players.filter(p=>p.id!==myId)].find(o=>dist(o,q)<65);if(hit)setTarget(hit.id);else if(joined)dest=q});
canvas.addEventListener("dblclick",nextTarget);
function syncMeshes(list,map,alien){const keep=new Set();for(const o of list){keep.add(o.id);const m=addEntity(map,o.id,()=>makeShip(alien?o.color:color(o.faction),alien));m.userData.targetPos=pos(o.x,o.y,alien?10:0);m.userData.targetAngle=-(o.angle||0);if(o.id===selected)m.scale.setScalar(1.25);else m.scale.setScalar(1);if(alien){m.userData.hp=o.hp;m.userData.maxHp=o.maxHp}}for(const [id,m] of map)if(!keep.has(id)){scene.remove(m);disposeObject(m);map.delete(id)}}
function interpolateMeshes(map,dt){const alpha=1-Math.pow(.55,dt*60);for(const m of map.values()){if(m.userData.targetPos)m.position.lerp(m.userData.targetPos,alpha);if(m.userData.targetAngle!==undefined)m.rotation.y=m.userData.targetAngle}}
function renderRadar(){rctx.fillStyle="#061525";rctx.fillRect(0,0,210,150);rctx.strokeStyle="#244b68";for(let x=0;x<210;x+=35){rctx.beginPath();rctx.moveTo(x,0);rctx.lineTo(x,150);rctx.stroke()}for(let y=0;y<150;y+=30){rctx.beginPath();rctx.moveTo(0,y);rctx.lineTo(210,y);rctx.stroke()}const dot=(o,c)=>{rctx.fillStyle=c;rctx.beginPath();rctx.arc(o.x/world.width*210,o.y/world.height*150,2.7,0,7);rctx.fill()};npcs.forEach(n=>dot(n,"#ed6a72"));asteroids.forEach(a=>dot(a,"#e8c77b"));players.forEach(p=>dot(p,p.id===myId?"#fff":"#5bbcff"));dot(me,"#fff")}
function hud(){const t=target();$("hp").textContent=Math.round(me.hp);$("shield").textContent=Math.round(me.shield??100);$("hpBar").style.width=Math.max(0,me.hp)+"%";$("shieldBar").style.width=Math.max(0,me.shield??100)+"%";$("credits").textContent=me.credits||0;$("fuelValue").textContent=Math.round(me.fuel??100)+" / 100";$("oreValue").textContent=(me.ores?.Fe||0)+" Fe · "+(me.ores?.Ti||0)+" Ti · "+(me.ores?.Kr||0)+" Kr";$("repValue").textContent=me.reputation||0;$("zoneValue").textContent=Math.hypot(me.x-1500,me.y-1000)<260?"SAFE ZONE":"SPACE ZONE";$("pilotStatus").textContent=joined?"ONLINE":"OFFLINE";$("invFe").textContent=me.ores?.Fe||0;$("invTi").textContent=me.ores?.Ti||0;$("invKr").textContent=me.ores?.Kr||0;$("invAmmo").textContent="∞ / "+(me.ammo?.missile||0)+" / "+(me.ammo?.rocket||0);$("invModules").textContent=me.modules||0;$("invCargo").textContent=(me.cargoUsed||0)+" / 100";$("hullValue").textContent=Math.round(me.hp);$("shieldValue").textContent=Math.round(me.shield??100);$("exp").textContent=me.exp||0;$("level").textContent=me.level||1;$("coords").textContent="X: "+Math.round(me.x)+" Y: "+Math.round(me.y);$("targetName").textContent=t?t.name+" · HP "+Math.round(t.hp??100):"Brak celu";$("targetBar").style.width=t?.maxHp?Math.max(0,t.hp/t.maxHp*100)+"%":"0%";$("objects").innerHTML=[...npcs].sort((a,b)=>dist(a,me)-dist(b,me)).slice(0,6).map(n=>'<div data-id="'+n.id+'">◈ '+n.name+' · '+Math.round(dist(n,me))+' m</div>').join("")||"Brak obcych w pobliżu";$("objects").querySelectorAll("[data-id]").forEach(el=>el.onclick=()=>setTarget(el.dataset.id))}
function resize(){const w=canvas.clientWidth||1200,h=canvas.clientHeight||720;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}new ResizeObserver(resize).observe(canvas);
let lastFrame=performance.now();
function animate(now=performance.now()){if(document.hidden)return;requestAnimationFrame(animate);const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;const p=getMe();if(p)Object.assign(me,p);if(joined){let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);if(dest){const d=Math.hypot(dest.x-me.x,dest.y-me.y);if(d>14){dx+=(dest.x-me.x)/d;dy+=(dest.y-me.y)/d}else dest=null}dx+=touchMove.x;dy+=touchMove.y;if(dx||dy){const l=Math.hypot(dx,dy);me.x=THREE.MathUtils.clamp(me.x+dx/l*300*dt,20,world.width-20);me.y=THREE.MathUtils.clamp(me.y+dy/l*300*dt,20,world.height-20)}const t=target();if(t)me.angle=Math.atan2(t.y-me.y,t.x-me.x);else if(dest)me.angle=Math.atan2(dest.y-me.y,dest.x-me.x);if(Date.now()-lastMove>55&&socket?.readyState===1){socket.send(JSON.stringify({type:"move",x:me.x,y:me.y,angle:me.angle}));lastMove=Date.now()}}
if(now-lastWorldSync>=100){syncMeshes(players,playerMeshes,false);syncMeshes(npcs,alienMeshes,true);lastWorldSync=now}interpolateMeshes(playerMeshes,dt);interpolateMeshes(alienMeshes,dt);const rockKeep=new Set();for(const a of asteroids){rockKeep.add(a.id);let rock=asteroidMeshes.get(a.id);if(!rock){rock=new THREE.Mesh(new THREE.IcosahedronGeometry(20+Math.random()*12,1),new THREE.MeshStandardMaterial({color:a.ore==="Fe"?0x8b9ba8:a.ore==="Ti"?0x7d9bb4:0x9b80b9,roughness:.9,metalness:.25}));rock.rotation.set(Math.random()*2,Math.random()*2,0);scene.add(rock);asteroidMeshes.set(a.id,rock)}rock.position.copy(pos(a.x,a.y,-8));rock.rotation.y+=.002}for(const [id,rock] of asteroidMeshes)if(!rockKeep.has(id)){scene.remove(rock);rock.geometry.dispose();rock.material.dispose();asteroidMeshes.delete(id)}
for(let i=shots.length-1;i>=0;i--){shots[i].life--;if(shots[i].life<=0){scene.remove(shots[i].mesh);disposeObject(shots[i].mesh);shots.splice(i,1)}else{shots[i].mesh.children.forEach(part=>{if(part.material)part.material.opacity=Math.min(1,shots[i].life/5)})}}
const ship=playerMeshes.get(myId);const focus=ship?ship.position:pos(me.x,me.y);camera.position.lerp(new THREE.Vector3(focus.x+0,focus.y+390,focus.z+560),1-Math.pow(.925,dt*60));camera.lookAt(focus.x,focus.y,focus.z-70);
planet.rotation.y+=.0007*dt*60;ring.rotation.z+=.0005*dt*60;renderer.render(scene,camera);const uiNow=performance.now();if(uiNow-lastUi>=200){hud();renderRadar();lastUi=uiNow}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){lastFrame=performance.now();requestAnimationFrame(animate)}});
animate();
const joystick=$("touchJoystick"),stick=$("touchStick");if(joystick&&stick){let active=null;const move=e=>{const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.34,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len);touchMove={x:dx/len*k,y:dy/len*k};stick.style.transform="translate("+touchMove.x*max+"px,"+touchMove.y*max+"px)"};joystick.addEventListener("pointerdown",e=>{active=e.pointerId;joystick.setPointerCapture(active);move(e)});joystick.addEventListener("pointermove",e=>{if(e.pointerId===active)move(e)});const up=e=>{if(e.pointerId!==active)return;active=null;touchMove={x:0,y:0};stick.style.transform="translate(0,0)"};joystick.addEventListener("pointerup",up);joystick.addEventListener("pointercancel",up)}

/* Orbital MMO command deck */
document.querySelectorAll(".deck-tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".deck-tab").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".game-panel").forEach(x=>x.classList.toggle("active",x.id==="panel-"+b.dataset.panel))}));
const command=(type,extra={})=>{if(socket?.readyState===1)socket.send(JSON.stringify({type,...extra}))};
$("repairShip").onclick=()=>command("repair");$("upgradeShip").onclick=()=>command("upgrade");$("researchDrive").onclick=()=>command("research",{kind:"drive"});$("researchLaser").onclick=()=>command("research",{kind:"laser"});$("sellOre").onclick=()=>command("sellOre");
$("sendChat").onclick=()=>{const v=$("chatInput").value.trim();if(v){command("chat",{text:v});$("chatInput").value=""}};$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("sendChat").click()});

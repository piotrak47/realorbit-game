import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const $=id=>document.getElementById(id),canvas=$("game"),radar=$("radar"),rctx=radar.getContext("2d");
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:"high-performance"});
const isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,isMobile?1:1.15));renderer.setSize(canvas.clientWidth||1200,canvas.clientHeight||720,false);
renderer.shadowMap.enabled=false;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x020817);scene.fog=new THREE.FogExp2(0x020817,.00012);
const skyGeo=new THREE.SphereGeometry(7800,24,16);
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{uTime:{value:0}},vertexShader:"varying vec3 vDir; void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",fragmentShader:"varying vec3 vDir;uniform float uTime; float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);} float fbm(vec3 p){float v=0.0,a=.55;for(int i=0;i<3;i++){v+=noise(p)*a;p*=2.03;a*=.5;}return v;} void main(){vec3 d=normalize(vDir);float n=fbm(d*5.2+vec3(0.,uTime*.002,0.));float band=fbm(d*vec3(9.,3.,9.)+vec3(1.7,0.,2.));float cloud=smoothstep(.43,.78,n*.72+band*.32);vec3 col=vec3(.004,.008,.022);col+=cloud*vec3(.035,.075,.19);col+=pow(cloud,2.2)*vec3(.11,.035,.16);float stars=step(.9978,hash(floor(d*2400.)));col+=stars*vec3(.72,.83,1.0);float glow=pow(max(0.,1.-abs(d.y+.18)*3.2),5.);col+=glow*vec3(.012,.026,.065);gl_FragColor=vec4(col,1.);}"});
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
  // GOLIATH BATTLECRUISER — silhouette based on the user's reference:
  // two tall swept crescent blades, narrow central spine and red side armor.
  const hull=standard(0x8995a0,.9,.27,.12),silver=standard(0xc3cbd1,.88,.24,.1),dark=standard(0x202832,.92,.3,.08),black=standard(0x090f17,.75,.32),red=standard(0x8d2834,.72,.3,.18),redGlow=glow(0xff563e,1.15),glass=glow(0x8bd8ed,1.25),thruster=glow(0x7bdcff,2.1);
  // Long central armored keel; the pointed bow faces +X.
  add(new THREE.ConeGeometry(5.2,76,8),hull,7,0,0,0,0,-Math.PI/2);
  add(new THREE.CylinderGeometry(4.4,6.2,43,8),dark,-5,0,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(15,5,8),silver,-5,2,0);
  add(new THREE.BoxGeometry(24,3,5),dark,-16,1,0);
  // Raised command spine and narrow blue cockpit.
  add(new THREE.BoxGeometry(8,15,7),silver,5,5,0);
  add(new THREE.ConeGeometry(3.2,17,7),glass,13,9,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(4,8,4),dark,-9,7,0);
  // Paired crescent-shaped outer blades. Shape coordinates are forward X / lateral Y.
  const bladeShape=new THREE.Shape();
  bladeShape.moveTo(-25,5);
  bladeShape.quadraticCurveTo(-3,12,17,31);
  bladeShape.quadraticCurveTo(25,39,34,48);
  bladeShape.quadraticCurveTo(29,29,21,15);
  bladeShape.quadraticCurveTo(9,-1,-13,-5);
  bladeShape.quadraticCurveTo(-23,-4,-25,5);
  const bladeGeo=new THREE.ExtrudeGeometry(bladeShape,{depth:3.2,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:1.1,bevelThickness:.7});
  for(const side of [-1,1]){
   const blade=add(bladeGeo,hull,-2,-1,side*0,Math.PI/2,0,0);
   blade.scale.z=side;
   // Inner silver cutting edge follows the hooked crescent.
   const edgeCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(-26,-1,side*5),new THREE.Vector3(-7,-1,side*8),
    new THREE.Vector3(12,-1,side*19),new THREE.Vector3(25,-1,side*34),
    new THREE.Vector3(34,-1,side*48)
   ]);
   add(new THREE.TubeGeometry(edgeCurve,22,1.25,6,false),silver);
   // Red heraldic armor plates near the blade roots, echoing the reference art.
   const pod=add(new THREE.BoxGeometry(13,3,8),red, -12,0,side*13,0,0,side*.18);
   pod.rotation.x=side*.12;
   add(new THREE.BoxGeometry(7,1.2,4),redGlow,-14,2,side*15,0,0,side*.18);
   // Secondary lower swept fins and armored engine nacelles.
   const fin=add(new THREE.ConeGeometry(7,25,5),dark,-24,-2,side*10,Math.PI/2,0,-Math.PI/2);
   fin.scale.set(1,.7,1);
   add(new THREE.BoxGeometry(12,4,7),hull,-25,-2,side*7);
   add(new THREE.CylinderGeometry(3.1,4.2,13,10),dark,-32,0,side*5,0,0,Math.PI/2);
   add(new THREE.CylinderGeometry(2.2,2.8,3,10),thruster,-40,0,side*5,0,0,Math.PI/2);
   add(new THREE.TorusGeometry(3.2,.7,6,16),silver,-38,0,side*5,0,Math.PI/2,0);
   // Small red running lights on the outer shoulders.
   add(new THREE.SphereGeometry(1.7,8,6),redGlow,-5,1,side*20);
  }
  // Layered ventral armor, central weapon housings and rear stabilizer.
  add(new THREE.BoxGeometry(12,3,13),dark,-19,-5,0);
  add(new THREE.BoxGeometry(7,2,9),silver,-25,-5,0);
  add(new THREE.ConeGeometry(4,18,6),hull,-31,-2,0,0,0,-Math.PI/2);
  add(new THREE.BoxGeometry(5,2,5),red,-28,3,0);
  add(new THREE.SphereGeometry(2,10,8),glass,18,-2,0);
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
function fire(){if(!joined||!selected)return;const t=target();if(!t)return;if(t.ore){socket.send(JSON.stringify({type:"mine",target:selected}));return}socket.send(JSON.stringify({type:"shoot",target:selected,weapon:$("weapon").value}));const a=pos(me.x,me.y,14),b=pos(t.x,t.y,10),line=new THREE.BufferGeometry().setFromPoints([a,b]);const beam=new THREE.Line(line,new THREE.LineBasicMaterial({color:$("weapon").value==="rocket"?0xff9b43:0x65eaff}));scene.add(beam);shots.push({mesh:beam,life:12})}
$("attack").onclick=fire;$("touchFire")?.addEventListener("pointerdown",e=>{e.preventDefault();fire()});$("touchTarget")?.addEventListener("pointerdown",e=>{e.preventDefault();nextTarget()});
window.addEventListener("keydown",e=>{if([" ","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.code==="Space")fire()});window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);const keys={};
function aim(e){const r=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-r.left)/r.width*2-1;pointer.y=-(e.clientY-r.top)/r.height*2+1;raycaster.setFromCamera(pointer,camera);const p=new THREE.Vector3();raycaster.ray.intersectPlane(ground,p);return{x:p.x+1500,y:1000-p.z}}
canvas.addEventListener("pointerdown",e=>{if(e.target.closest?.(".touch-controls"))return;const q=aim(e);let hit=[...npcs,...asteroids,...players.filter(p=>p.id!==myId)].find(o=>dist(o,q)<65);if(hit)setTarget(hit.id);else if(joined)dest=q});
canvas.addEventListener("dblclick",nextTarget);
function syncMeshes(list,map,alien){const keep=new Set();for(const o of list){keep.add(o.id);const m=addEntity(map,o.id,()=>makeShip(alien?o.color:color(o.faction),alien));m.userData.targetPos=pos(o.x,o.y,alien?10:0);m.userData.targetAngle=-(o.angle||0);if(o.id===selected)m.scale.setScalar(1.25);else m.scale.setScalar(1);if(alien){m.userData.hp=o.hp;m.userData.maxHp=o.maxHp}}for(const [id,m] of map)if(!keep.has(id)){scene.remove(m);disposeObject(m);map.delete(id)}}
function interpolateMeshes(map,dt){const alpha=1-Math.pow(.55,dt*60);for(const m of map.values()){if(m.userData.targetPos)m.position.lerp(m.userData.targetPos,alpha);if(m.userData.targetAngle!==undefined)m.rotation.y=m.userData.targetAngle}}
function renderRadar(){rctx.fillStyle="#020a16";rctx.fillRect(0,0,210,150);rctx.strokeStyle="#1d3852";for(let x=0;x<210;x+=35){rctx.beginPath();rctx.moveTo(x,0);rctx.lineTo(x,150);rctx.stroke()}for(let y=0;y<150;y+=30){rctx.beginPath();rctx.moveTo(0,y);rctx.lineTo(210,y);rctx.stroke()}const dot=(o,c)=>{rctx.fillStyle=c;rctx.beginPath();rctx.arc(o.x/world.width*210,o.y/world.height*150,2.7,0,7);rctx.fill()};npcs.forEach(n=>dot(n,"#ed6a72"));asteroids.forEach(a=>dot(a,"#e8c77b"));players.forEach(p=>dot(p,p.id===myId?"#fff":"#5bbcff"));dot(me,"#fff")}
function hud(){const t=target();$("hp").textContent=Math.round(me.hp);$("shield").textContent=Math.round(me.shield??100);$("hpBar").style.width=Math.max(0,me.hp)+"%";$("shieldBar").style.width=Math.max(0,me.shield??100)+"%";$("credits").textContent=me.credits||0;$("fuelValue").textContent=Math.round(me.fuel??100)+" / 100";$("oreValue").textContent=(me.ores?.Fe||0)+" Fe · "+(me.ores?.Ti||0)+" Ti · "+(me.ores?.Kr||0)+" Kr";$("repValue").textContent=me.reputation||0;$("zoneValue").textContent=Math.hypot(me.x-1500,me.y-1000)<260?"SAFE ZONE":"SPACE ZONE";$("pilotStatus").textContent=joined?"ONLINE":"OFFLINE";$("invFe").textContent=me.ores?.Fe||0;$("invTi").textContent=me.ores?.Ti||0;$("invKr").textContent=me.ores?.Kr||0;$("invAmmo").textContent="∞ / "+(me.ammo?.missile||0)+" / "+(me.ammo?.rocket||0);$("invModules").textContent=me.modules||0;$("invCargo").textContent=(me.cargoUsed||0)+" / 100";$("hullValue").textContent=Math.round(me.hp);$("shieldValue").textContent=Math.round(me.shield??100);$("exp").textContent=me.exp||0;$("level").textContent=me.level||1;$("coords").textContent="X: "+Math.round(me.x)+" Y: "+Math.round(me.y);$("targetName").textContent=t?t.name+" · HP "+Math.round(t.hp??100):"Brak celu";$("targetBar").style.width=t?.maxHp?Math.max(0,t.hp/t.maxHp*100)+"%":"0%";$("objects").innerHTML=[...npcs].sort((a,b)=>dist(a,me)-dist(b,me)).slice(0,6).map(n=>'<div data-id="'+n.id+'">◈ '+n.name+' · '+Math.round(dist(n,me))+' m</div>').join("")||"Brak obcych w pobliżu";$("objects").querySelectorAll("[data-id]").forEach(el=>el.onclick=()=>setTarget(el.dataset.id))}
function resize(){const w=canvas.clientWidth||1200,h=canvas.clientHeight||720;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}new ResizeObserver(resize).observe(canvas);
let lastFrame=performance.now();
function animate(now=performance.now()){if(document.hidden)return;requestAnimationFrame(animate);const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;const p=getMe();if(p)Object.assign(me,p);if(joined){let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);if(dest){const d=Math.hypot(dest.x-me.x,dest.y-me.y);if(d>14){dx+=(dest.x-me.x)/d;dy+=(dest.y-me.y)/d}else dest=null}dx+=touchMove.x;dy+=touchMove.y;if(dx||dy){const l=Math.hypot(dx,dy);me.x=THREE.MathUtils.clamp(me.x+dx/l*300*dt,20,world.width-20);me.y=THREE.MathUtils.clamp(me.y+dy/l*300*dt,20,world.height-20)}const t=target();if(t)me.angle=Math.atan2(t.y-me.y,t.x-me.x);else if(dest)me.angle=Math.atan2(dest.y-me.y,dest.x-me.x);if(Date.now()-lastMove>55&&socket?.readyState===1){socket.send(JSON.stringify({type:"move",x:me.x,y:me.y,angle:me.angle}));lastMove=Date.now()}}
if(now-lastWorldSync>=100){syncMeshes(players,playerMeshes,false);syncMeshes(npcs,alienMeshes,true);lastWorldSync=now}interpolateMeshes(playerMeshes,dt);interpolateMeshes(alienMeshes,dt);const rockKeep=new Set();for(const a of asteroids){rockKeep.add(a.id);let rock=asteroidMeshes.get(a.id);if(!rock){rock=new THREE.Mesh(new THREE.IcosahedronGeometry(20+Math.random()*12,1),new THREE.MeshStandardMaterial({color:a.ore==="Fe"?0x8b9ba8:a.ore==="Ti"?0x7d9bb4:0x9b80b9,roughness:.9,metalness:.25}));rock.rotation.set(Math.random()*2,Math.random()*2,0);scene.add(rock);asteroidMeshes.set(a.id,rock)}rock.position.copy(pos(a.x,a.y,-8));rock.rotation.y+=.002}for(const [id,rock] of asteroidMeshes)if(!rockKeep.has(id)){scene.remove(rock);rock.geometry.dispose();rock.material.dispose();asteroidMeshes.delete(id)}
for(let i=shots.length-1;i>=0;i--){shots[i].life--;if(shots[i].life<=0){scene.remove(shots[i].mesh);shots[i].mesh.geometry.dispose();shots[i].mesh.material.dispose();shots.splice(i,1)}}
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

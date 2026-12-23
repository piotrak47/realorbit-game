/* REALORBIT 3D client — original Three.js scene and assets generated at runtime. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
const $=id=>document.getElementById(id),canvas=$("game"),radar=$("radar"),rctx=radar.getContext("2d");
const isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let socket,myId=null,players=[],npcs=[],cargo=[],asteroids=[],joined=false,selected=null,dest=null,lastMove=0,lastUi=0,lastFrame=performance.now(),touchMove={x:0,y:0};
let world={width:3000,height:2000,station:[1500,1000],safeRadius:260};
let me={x:1500,y:1000,angle:0,hp:100,shield:100,credits:0,exp:0,level:1,faction:"EA",name:"Pilot",fuel:100,ores:{Fe:0,Ti:0,Kr:0},reputation:0,modules:0,cargoUsed:0,ammo:{missile:30,rocket:12}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x020711);scene.fog=new THREE.FogExp2(0x020711,.000035);
const camera=new THREE.PerspectiveCamera(54,1,.1,30000);camera.position.set(0,1150,680);camera.lookAt(0,0,0);
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isMobile,alpha:false,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,isMobile?1:1.5));renderer.setSize(canvas.clientWidth||1200,canvas.clientHeight||720,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
scene.add(new THREE.HemisphereLight(0x9bcfff,0x101827,1.45));
const keyLight=new THREE.DirectionalLight(0xc8e7ff,2.1);keyLight.position.set(-500,1200,700);scene.add(keyLight);
const ambient=new THREE.AmbientLight(0x47617e,.65);scene.add(ambient);
const worldRoot=new THREE.Group();scene.add(worldRoot),dynamicRoot=new THREE.Group();scene.add(dynamicRoot),fxRoot=new THREE.Group();scene.add(fxRoot);
const plane=new THREE.Mesh(new THREE.PlaneGeometry(30000,30000),new THREE.MeshBasicMaterial({color:0x020711}));plane.rotation.x=-Math.PI/2;plane.position.y=-20;scene.add(plane);
const grid=new THREE.GridHelper(30000,120,0x16344b,0x0b1c2b);grid.position.y=-18;grid.material.transparent=true;grid.material.opacity=.28;scene.add(grid);
const starGeo=new THREE.BufferGeometry(),starMat=new THREE.PointsMaterial({color:0xb8dcff,size:5,sizeAttenuation:true,transparent:true,opacity:.85});
let starPoints=new THREE.Points(starGeo,starMat);scene.add(starPoints);
const shipMeshes=new Map(),alienMeshes=new Map(),rockMeshes=new Map(),cargoMeshes=new Map(),shotMeshes=[];
let stationMesh=null,gateMeshes=[],planetMeshes=[],nebulaMeshes=[];
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0),hitPoint=new THREE.Vector3();
const factionColor=f=>f==="EA"?0x49baff:f==="MD"?0xff626e:0x70e59c;
function mat(color,metalness=.55,roughness=.38,emissive=0){return new THREE.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:emissive?1.1:0})}
function clearGroup(g){while(g.children.length){const o=g.children[0];g.remove(o);o.traverse?.(child=>{if(child.geometry)child.geometry.dispose();if(child.material){if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());else child.material.dispose();}});}}
function buildShip(color=0x49baff,scale=1){
 const g=new THREE.Group(),hull=mat(0x263b50,.82,.3),trim=mat(color,.7,.25,color),glass=new THREE.MeshPhysicalMaterial({color:0x8be4ff,metalness:.45,roughness:.12,transparent:true,opacity:.88,clearcoat:1});
 const body=new THREE.Mesh(new THREE.ConeGeometry(19,72,6),hull);body.rotation.x=Math.PI/2;body.rotation.z=Math.PI;body.scale.set(1,.72,1);g.add(body);
 const wingGeo=new THREE.BufferGeometry();wingGeo.setAttribute("position",new THREE.Float32BufferAttribute([-12,0,5,-58,0,-13,-34,0,20,12,0,5,34,0,20,58,0,-13],3));wingGeo.setIndex([0,1,2,3,4,5]);wingGeo.computeVertexNormals();
 const wings=new THREE.Mesh(wingGeo,new THREE.MeshStandardMaterial({color:0x526a7c,metalness:.85,roughness:.28,side:THREE.DoubleSide}));g.add(wings);
 const canopy=new THREE.Mesh(new THREE.SphereGeometry(9,12,8),glass);canopy.scale.set(.72,.42,1.5);canopy.position.set(0,7,5);g.add(canopy);
 for(const x of [-23,23]){const engine=new THREE.Mesh(new THREE.CylinderGeometry(4,7,17,10),mat(0x14283a,.8,.25));engine.rotation.x=Math.PI/2;engine.position.set(x,-2,-23);g.add(engine);const glow=new THREE.Mesh(new THREE.SphereGeometry(4,10,8),new THREE.MeshBasicMaterial({color:0x48cfff}));glow.position.set(x,-2,-33);g.add(glow);}
 const stripe=new THREE.Mesh(new THREE.BoxGeometry(3,1.8,31),trim);stripe.position.set(0,6,-2);g.add(stripe);
 g.scale.setScalar(scale);return g;
}
function buildAlien(color=0xd7a54a){
 const g=new THREE.Group(),shell=mat(color,.65,.38,color),dark=mat(0x1b2b30,.45,.5),eye=new THREE.MeshBasicMaterial({color:0xff557e});
 const core=new THREE.Mesh(new THREE.IcosahedronGeometry(17,1),shell);core.scale.set(1.25,.72,1);g.add(core);
 for(let i=0;i<4;i++){const a=i*Math.PI/2,leg=new THREE.Mesh(new THREE.ConeGeometry(5,30,6),dark);leg.position.set(Math.cos(a)*20,-2,Math.sin(a)*20);leg.rotation.z=Math.cos(a)*.8;leg.rotation.x=Math.sin(a)*.8;g.add(leg);}
 for(const x of [-6,6]){const e=new THREE.Mesh(new THREE.SphereGeometry(2.8,8,6),eye);e.position.set(x,7,13);g.add(e);}
 return g;
}
function buildStation(){
 const g=new THREE.Group(),steel=mat(0x506b80,.9,.28),light=new THREE.MeshBasicMaterial({color:0x62d7ff});
 const core=new THREE.Mesh(new THREE.CylinderGeometry(48,58,26,12),steel);core.position.y=8;g.add(core);
 for(let i=0;i<4;i++){const a=i*Math.PI/2,arm=new THREE.Mesh(new THREE.BoxGeometry(18,12,120),steel);arm.rotation.y=a;arm.position.set(Math.cos(a)*58,5,Math.sin(a)*58);g.add(arm);const pod=new THREE.Mesh(new THREE.BoxGeometry(32,18,38),steel);pod.position.set(Math.cos(a)*112,5,Math.sin(a)*112);g.add(pod);const lamp=new THREE.Mesh(new THREE.SphereGeometry(6,10,8),light);lamp.position.set(Math.cos(a)*112,17,Math.sin(a)*112);g.add(lamp);}
 const ring=new THREE.Mesh(new THREE.TorusGeometry(82,5,8,48),mat(0x8ac9e6,.8,.24));ring.rotation.x=Math.PI/2;ring.position.y=1;g.add(ring);return g;
}
function buildPlanet(p){const color=p.kind==="rust"?0x9b563c:0x315e80,planet=new THREE.Mesh(new THREE.SphereGeometry(p.r||150,48,32),new THREE.MeshStandardMaterial({color,roughness:.9,metalness:.05}));planet.position.set(p.x,0,p.y);planet.castShadow=false;const atmo=new THREE.Mesh(new THREE.SphereGeometry((p.r||150)*1.045,40,28),new THREE.MeshBasicMaterial({color:p.kind==="rust"?0xff9a62:0x5abaff,transparent:true,opacity:.12,side:THREE.BackSide}));planet.add(atmo);return planet;}
function rebuildStars(){const n=Math.min(9000,Math.max(1800,Math.floor(world.width*world.height/12000))),a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=(Math.random()-.5)*world.width*2;a[i*3+1]=80+Math.random()*1800;a[i*3+2]=(Math.random()-.5)*world.height*2;}starGeo.setAttribute("position",new THREE.BufferAttribute(a,3));starGeo.computeBoundingSphere();}
function buildWorld(){
 clearGroup(worldRoot);shipMeshes.clear();alienMeshes.clear();rockMeshes.clear();cargoMeshes.clear();planetMeshes=[];nebulaMeshes=[];gateMeshes=[];
 const w=world.width||3000,h=world.height||2000;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:0x061321,transparent:true,opacity:.24}));floor.rotation.x=-Math.PI/2;floor.position.set(w/2,-15,h/2);worldRoot.add(floor);
 const localGrid=new THREE.GridHelper(Math.max(w,h),Math.max(20,Math.floor(Math.max(w,h)/220)),0x20435c,0x10283b);localGrid.position.set(w/2,-12,h/2);localGrid.material.transparent=true;localGrid.material.opacity=.24;worldRoot.add(localGrid);
 for(const n of world.nebulae||[]){const m=new THREE.Mesh(new THREE.SphereGeometry(n.r||800,24,16),new THREE.MeshBasicMaterial({color:new THREE.Color(n.color||"#235070"),transparent:true,opacity:.055,depthWrite:false,side:THREE.DoubleSide}));m.scale.y=.035;m.position.set(n.x,90,n.y);worldRoot.add(m);nebulaMeshes.push(m);}
 for(const p of world.planets||[]){const m=buildPlanet(p);worldRoot.add(m);planetMeshes.push(m);}
 if(world.planet){const p={x:world.planet[0],y:world.planet[1],r:world.planet[2],kind:"blue"};const m=buildPlanet(p);worldRoot.add(m);planetMeshes.push(m);}
 stationMesh=buildStation();const st=world.station||[w/2,h/2];stationMesh.position.set(st[0],0,st[1]);worldRoot.add(stationMesh);
 for(const gate of world.gates||[{x:w-170,y:h/2,label:"PORTAL"}]){const g=new THREE.Group(),ring=new THREE.Mesh(new THREE.TorusGeometry(34,8,12,48),mat(0x58cfff,.7,.2,0x2a9dff));ring.rotation.x=Math.PI/2;g.add(ring);const inner=new THREE.Mesh(new THREE.TorusGeometry(23,2.5,8,48),new THREE.MeshBasicMaterial({color:0xc9f5ff}));inner.rotation.x=Math.PI/2;g.add(inner);g.position.set(gate.x,28,gate.y);g.userData={kind:"gate",label:gate.label};worldRoot.add(g);gateMeshes.push(g);}
 rebuildStars();camera.position.set(st[0],Math.max(w,h)*.18,st[1]+Math.max(w,h)*.11);camera.lookAt(st[0],0,st[1]);
}
function syncObjects(list,map,kind,cache,builder){const alive=new Set();for(const o of list){alive.add(o.id);let mesh=cache.get(o.id);if(!mesh){mesh=builder(o);mesh.userData={kind,id:o.id};cache.set(o.id,mesh);dynamicRoot.add(mesh);}mesh.position.set(o.x,kind==="ship"?12:kind==="alien"?14:kind==="rock"?-3:5,o.y);if(kind==="ship"){mesh.rotation.y=-(o.angle||0);mesh.children[0]?.material?.color?.setHex(factionColor(o.faction));}else if(kind==="alien"){mesh.rotation.y=(o.angle||0);const scale=o.name==="Sibelon"?1.5:o.name==="Lordakia"?1.15:1;mesh.scale.setScalar(scale);}else if(kind==="rock"){mesh.rotation.set(o.x*.001,o.y*.001,0);}}
 for(const [id,m] of cache){if(!alive.has(id)){dynamicRoot.remove(m);cache.delete(id);}}
}
function updateScene(){
 syncObjects(players,0,"ship",shipMeshes,p=>buildShip(factionColor(p.faction),p.id===myId?1.08:1));
 syncObjects(npcs,0,"alien",alienMeshes,n=>buildAlien(parseInt((n.color||"#d7a54a").replace("#",""),16)));
 syncObjects(asteroids,0,"rock",rockMeshes,o=>{const m=new THREE.Mesh(new THREE.DodecahedronGeometry(15,1),mat(o.ore==="Fe"?0x71899c:o.ore==="Ti"?0x87a9bb:0x967db4,.75,.55));return m;});
 syncObjects(cargo,0,"cargo",cargoMeshes,o=>{const m=new THREE.Mesh(new THREE.OctahedronGeometry(7),new THREE.MeshStandardMaterial({color:0xffc75e,emissive:0x9b5b13,emissiveIntensity:1.5}));return m;});
}
function screenToGround(e){const r=canvas.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(ground,hitPoint)?hitPoint.clone():null;}
function findTargetAt(point){const candidates=[...npcs.map(o=>({o,kind:"alien"})),...asteroids.map(o=>({o,kind:"rock"})),...players.filter(p=>p.id!==myId).map(o=>({o,kind:"ship"}))];let best=null,bd=95;for(const c of candidates){const d=Math.hypot(c.o.x-point.x,c.o.y-point.z);if(d<bd){bd=d;best=c.o;}}return best;}
canvas.addEventListener("pointerdown",e=>{const q=screenToGround(e);if(!q)return;const hit=findTargetAt(q);if(hit){setTarget(hit.id);dest=null;}else if(joined)dest={x:clamp(q.x,20,world.width-20),y:clamp(q.z,20,world.height-20)};});
function connect(){const proto=location.protocol==="https:"?"wss:":"ws:";socket=new WebSocket(proto+"//"+location.host);socket.onopen=()=>$("status").textContent="POŁĄCZONO Z GALAKTYKĄ";socket.onclose=()=>$("status").textContent="ROZŁĄCZONO";socket.onerror=()=>$("status").textContent="BŁĄD POŁĄCZENIA";socket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}
 if(m.type==="welcome"){myId=m.id;world=m.world||world;players=m.players||[];npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[];buildWorld();updateScene();}
 if(m.type==="identified"){joined=true;me.name=m.name;me.faction=m.faction;$("pilotName").textContent=m.name;$("feed").textContent="Witaj, "+m.name+". Sektor gotowy.";}
 if(m.type==="state"){players=m.players||[];npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[];updateScene();}
 if(m.type==="hit"&&m.target===myId){me.hp=m.hp;me.shield=m.shield??me.shield;}
 if(m.type==="target")selected=m.id;
 if(m.type==="chat"){$("chatLog").innerHTML+="<br><b>"+safe(m.name)+":</b> "+safe(m.text);$("chatLog").scrollTop=$("chatLog").scrollHeight;}
 if(m.type==="notice"||m.type==="kill")$("feed").textContent=m.text||("Zniszczono "+m.name+" · nagroda "+m.reward+" CR");
 if(m.type==="map"){world=m.world||world;players=[];npcs=m.npcs||[];cargo=m.cargo||[];asteroids=m.asteroids||[];buildWorld();updateScene();}
 if(m.type==="shot")makeShot(m);
 };}
function safe(v){return String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
connect();
const send=(type,extra={})=>{if(socket?.readyState===1)socket.send(JSON.stringify({type,...extra}));};
$("join").onclick=()=>{if(socket?.readyState!==1){$("feed").textContent="Serwer niedostępny";return;}socket.send(JSON.stringify({type:"identify",name:$("pilot").value,faction:$("faction").value}));};
$("mapSelect").onchange=e=>{if(joined)send("map",{map:e.target.value});};$("refill").onclick=()=>send("refill");
function getMe(){return players.find(p=>p.id===myId)||me;}
function target(){return npcs.find(n=>n.id===selected)||players.find(p=>p.id===selected)||asteroids.find(a=>a.id===selected);}
function setTarget(id){selected=id;send("target",{id});}
function nextTarget(){const list=[...npcs,...asteroids,...players.filter(p=>p.id!==myId&&p.faction!==me.faction)].sort((a,b)=>dist(a,me)-dist(b,me));if(list.length)setTarget(list[0].id);}
function makeShot(m){const g=new THREE.Group(),beam=new THREE.Mesh(new THREE.CylinderGeometry(m.weapon==="rocket"?2.8:1.4,m.weapon==="rocket"?2.8:1.4,1,8),new THREE.MeshBasicMaterial({color:m.weapon==="rocket"?0xff963e:0x20ff62}));g.add(beam);g.userData={from:new THREE.Vector3(m.x,18,m.y),to:new THREE.Vector3(m.tx,18,m.ty),life:1};fxRoot.add(g);shotMeshes.push(g);}
function fire(){if(!joined||!selected)return;const t=target();if(!t)return;if(t.ore){send("mine",{target:selected});return;}const weapon=$("weapon").value;send("shoot",{target:selected,weapon});}
$("attack").onclick=fire;$("touchFire")?.addEventListener("pointerdown",e=>{e.preventDefault();fire();});$("touchTarget")?.addEventListener("pointerdown",e=>{e.preventDefault();nextTarget();});
const keys={};window.addEventListener("keydown",e=>{if([" ","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.code==="Space")fire();if(e.key.toLowerCase()==="t")nextTarget();});window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
function drawRadar(){const w=radar.width,h=radar.height;rctx.fillStyle="#030d19";rctx.fillRect(0,0,w,h);rctx.strokeStyle="#183a53";for(let x=0;x<w;x+=35){rctx.beginPath();rctx.moveTo(x,0);rctx.lineTo(x,h);rctx.stroke();}for(let y=0;y<h;y+=30){rctx.beginPath();rctx.moveTo(0,y);rctx.lineTo(w,y);rctx.stroke();}const dot=(o,c)=>{rctx.fillStyle=c;rctx.beginPath();rctx.arc(o.x/world.width*w,o.y/world.height*h,2.7,0,7);rctx.fill();};npcs.forEach(n=>dot(n,"#ed5264"));asteroids.forEach(a=>dot(a,"#d8bd79"));players.forEach(p=>dot(p,p.id===myId?"#fff":("#"+factionColor(p.faction).toString(16).padStart(6,"0"))));dot(me,"#fff");}
function hud(){const t=target();$("hp").textContent=Math.round(me.hp);$("shield").textContent=Math.round(me.shield??100);$("hpBar").style.width=clamp(me.hp,0,100)+"%";$("shieldBar").style.width=clamp(me.shield??100,0,100)+"%";$("credits").textContent=me.credits||0;$("fuelValue").textContent=Math.round(me.fuel??100)+" / 100";$("oreValue").textContent=(me.ores?.Fe||0)+" Fe · "+(me.ores?.Ti||0)+" Ti · "+(me.ores?.Kr||0)+" Kr";$("repValue").textContent=me.reputation||0;$("zoneValue").textContent=Math.hypot(me.x-(world.station?.[0]||world.width/2),me.y-(world.station?.[1]||world.height/2))<(world.safeRadius||260)?"SAFE ZONE":"SPACE ZONE";$("pilotStatus").textContent=joined?"ONLINE":"OFFLINE";$("invFe").textContent=me.ores?.Fe||0;$("invTi").textContent=me.ores?.Ti||0;$("invKr").textContent=me.ores?.Kr||0;$("invAmmo").textContent="∞ / "+(me.ammo?.missile||0)+" / "+(me.ammo?.rocket||0);$("invModules").textContent=me.modules||0;$("invCargo").textContent=(me.cargoUsed||0)+" / 100";$("hullValue").textContent=Math.round(me.hp);$("shieldValue").textContent=Math.round(me.shield??100);$("exp").textContent=me.exp||0;$("level").textContent=me.level||1;$("coords").textContent="X: "+Math.round(me.x)+" Y: "+Math.round(me.y);$("targetName").textContent=t?t.name+" · HP "+Math.round(t.hp??100):"Brak celu";$("targetBar").style.width=t?.maxHp?clamp(t.hp/t.maxHp*100,0,100)+"%":"0%";$("objects").innerHTML=[...npcs].sort((a,b)=>dist(a,me)-dist(b,me)).slice(0,6).map(n=>'<div data-id="'+safe(n.id)+'">◈ '+safe(n.name)+' · '+Math.round(dist(n,me))+' m</div>').join("")||"Brak obcych w pobliżu";$("objects").querySelectorAll("[data-id]").forEach(el=>el.onclick=()=>setTarget(el.dataset.id));$("ammoCounter").textContent="PL: "+(me.ammo?.missile??30)+" · RL: "+(me.ammo?.rocket??12);}
function resize(){const w=canvas.clientWidth||1,h=canvas.clientHeight||1;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
new ResizeObserver(resize).observe(canvas);window.addEventListener("resize",resize);
function animate(now){requestAnimationFrame(animate);const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;const p=players.find(v=>v.id===myId);if(p)Object.assign(me,p);
 if(joined){let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);if(dest){const d=dist(dest,me);if(d>12){dx+=(dest.x-me.x)/d;dy+=(dest.y-me.y)/d;}else dest=null;}dx+=touchMove.x;dy+=touchMove.y;if(dx||dy){const l=Math.hypot(dx,dy);me.x=clamp(me.x+dx/l*300*dt,20,world.width-20);me.y=clamp(me.y+dy/l*300*dt,20,world.height-20);me.angle=Math.atan2(dy,dx);}const t=target();if(t)me.angle=Math.atan2(t.y-me.y,t.x-me.x);if(now-lastMove>55&&socket?.readyState===1){send("move",{x:me.x,y:me.y,angle:me.angle});lastMove=now;}}
 const focus=players.find(v=>v.id===myId)||me;const desired=new THREE.Vector3(focus.x,Math.max(world.width,world.height)*.18,focus.y+Math.max(world.width,world.height)*.11);camera.position.lerp(desired,Math.min(1,dt*3.2));camera.lookAt(focus.x,0,focus.y);
 const ship=shipMeshes.get(myId);if(ship){ship.position.set(focus.x,12,focus.y);ship.rotation.y=-(focus.angle||0);}
 if(stationMesh)stationMesh.rotation.y+=dt*.04;for(const g of gateMeshes)g.rotation.y+=dt*.18;for(const n of nebulaMeshes)n.rotation.y+=dt*.006;
 for(let i=shotMeshes.length-1;i>=0;i--){const s=shotMeshes[i],u=s.userData;u.life-=dt*2.7;const v=u.to.clone().sub(u.from),len=v.length();s.position.copy(u.from).add(u.to).multiplyScalar(.5);s.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());s.children[0].scale.y=len;s.children[0].material.opacity=Math.max(0,u.life);if(u.life<=0){fxRoot.remove(s);shotMeshes.splice(i,1);}}
 renderer.render(scene,camera);if(now-lastUi>180){hud();drawRadar();lastUi=now;}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)lastFrame=performance.now();});requestAnimationFrame(animate);
const joystick=$("touchJoystick"),stick=$("touchStick");if(joystick&&stick){let active=null;const move=e=>{const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.34,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len);touchMove={x:dx/len*k,y:dy/len*k};stick.style.transform="translate("+touchMove.x*max+"px,"+touchMove.y*max+"px)";};joystick.addEventListener("pointerdown",e=>{active=e.pointerId;joystick.setPointerCapture(active);move(e);});joystick.addEventListener("pointermove",e=>{if(e.pointerId===active)move(e);});const up=e=>{if(e.pointerId!==active)return;active=null;touchMove={x:0,y:0};stick.style.transform="translate(0,0)";};joystick.addEventListener("pointerup",up);joystick.addEventListener("pointercancel",up);}
document.querySelectorAll(".deck-tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".deck-tab").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".game-panel").forEach(x=>x.classList.toggle("active",x.id==="panel-"+b.dataset.panel));}));
$("repairShip").onclick=()=>send("repair");$("upgradeShip").onclick=()=>send("upgrade");$("researchDrive").onclick=()=>send("research",{kind:"drive"});$("researchLaser").onclick=()=>send("research",{kind:"laser"});$("sellOre").onclick=()=>send("sellOre");
$("sendChat").onclick=()=>{const v=$("chatInput").value.trim();if(v){send("chat",{text:v});$("chatInput").value="";}};$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("sendChat").click();});

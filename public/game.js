const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const playersEl = document.getElementById("players");
const statsEl = document.getElementById("stats");
const feedEl = document.getElementById("feed");
const keys = {};
let socket, myId = null, world = {width:2400,height:1600}, players = [];
let me = {x:1200,y:800,angle:0,hp:100,score:0,faction:"EA",name:"Pilot"};
let mouse = {x:canvas.width/2,y:canvas.height/2};
let shots = [], stars = Array.from({length:220},()=>({x:Math.random()*2400,y:Math.random()*1600,r:Math.random()*1.7+.3}));
let lastMove = 0, joined = false;


const mobile={moveX:0,moveY:0,aimX:1,aimY:0,aimActive:false,activeTarget:null};
function bindPad(id,kind){const pad=document.getElementById(id);if(!pad)return;const knob=pad.querySelector(".stick");let pointer=null;
function update(e){const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=e.clientX-cx,dy=e.clientY-cy,max=r.width*.34,len=Math.hypot(dx,dy)||1,n=Math.min(1,max/len),x=dx/len*n,y=dy/len*n;knob.style.transform=`translate(${x*max}px,${y*max}px)`;
if(kind==="move"){mobile.moveX=x;mobile.moveY=y}else{mobile.aimX=x;mobile.aimY=y;mobile.aimActive=Math.hypot(x,y)>.12}}
pad.addEventListener("pointerdown",e=>{e.preventDefault();pointer=e.pointerId;pad.setPointerCapture(pointer);update(e)});
pad.addEventListener("pointermove",e=>{if(e.pointerId===pointer){e.preventDefault();update(e)}});
function end(e){if(e.pointerId!==pointer)return;pointer=null;knob.style.transform="";if(kind==="move"){mobile.moveX=0;mobile.moveY=0}else mobile.aimActive=false}
pad.addEventListener("pointerup",end);pad.addEventListener("pointercancel",end)}
bindPad("movePad","move");bindPad("aimPad","aim");
document.getElementById("fireTouch")?.addEventListener("pointerdown",e=>{e.preventDefault();shoot()});
document.getElementById("nextTarget")?.addEventListener("click",()=>cycleTarget());
function cycleTarget(){const list=[...players.filter(p=>p.id!==myId&&p.faction!==me.faction),...bots].filter(p=>Math.hypot(p.x-me.x,p.y-me.y)<900).sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y));if(!list.length){feedEl.textContent="Brak przeciwników w pobliżu.";mobile.activeTarget=null;return}const i=list.findIndex(p=>p.id===mobile.activeTarget);mobile.activeTarget=list[(i+1)%list.length].id;const t=list[(i+1)%list.length];feedEl.textContent="Namierzono: "+(t.name||"Bojowy dron")}
\nfunction connect(){
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${proto}//${location.host}`);
  socket.onopen = ()=>{statusEl.textContent="Połączono z serwerem";};
  socket.onclose = ()=>{statusEl.textContent="Rozłączono – odśwież stronę, aby spróbować ponownie";};
  socket.onerror = ()=>{statusEl.textContent="Błąd połączenia";};
  socket.onmessage = e=>{
    const m=JSON.parse(e.data);
    if(m.type==="welcome"){myId=m.id;world=m.world;players=m.players;}
    if(m.type==="identified"){me.name=m.name;me.faction=m.faction;joined=true;}
    if(m.type==="state")players=m.players;
    if(m.type==="joined"&&!players.some(p=>p.id===m.player.id))players.push(m.player);
    if(m.type==="left")players=players.filter(p=>p.id!==m.id);
    if(m.type==="hit"){if(m.target===myId)me.hp=m.hp;}
    if(m.type==="notice"){feedEl.textContent=m.text;}
  };
}
connect();

document.getElementById("join").onclick=()=>{
  if(socket?.readyState!==1){statusEl.textContent="Serwer nie jest dostępny";return;}
  socket.send(JSON.stringify({type:"identify",name:document.getElementById("pilot").value,faction:document.getElementById("faction").value}));
};
window.addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true;if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(e.key.toLowerCase()))e.preventDefault();});
window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
canvas.addEventListener("mousemove",e=>{const r=canvas.getBoundingClientRect();mouse.x=(e.clientX-r.left)*canvas.width/r.width;mouse.y=(e.clientY-r.top)*canvas.height/r.height;});
canvas.addEventListener("click",()=>shoot(false));
window.addEventListener("keydown",e=>{if(e.code==="Space"&&!e.repeat)shoot(true);});

function shoot(rocket){
  if(!joined)return;
  const target=nearestEnemy();
  if(target&&socket.readyState===1){
    socket.send(JSON.stringify({type:"shoot",target:target.id}));
    shots.push({x:me.x,y:me.y,x2:target.x,y2:target.y,life:12,rocket});
  }
}
function nearestEnemy(){
  return players.filter(p=>p.id!==myId&&p.faction!==me.faction&&Math.hypot(p.x-me.x,p.y-me.y)<430)
    .sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0];
}
function color(f){return f==="EA"?"#42baff":f==="MD"?"#ff4b57":"#67f58a";}
function drawShip(x,y,angle,f,own=false){
  // Stylized stealth fighter inspired by modern twin-engine air-superiority jets.
  // Local nose points right; faction color remains visible for team identification.
  const team=color(f);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.shadowBlur=own?24:13;
  ctx.shadowColor=team;

  // Main blended wing / fuselage silhouette.
  ctx.fillStyle=team;
  ctx.strokeStyle=own?"#e9f8ff":"#c7e9ff";
  ctx.lineWidth=1.15;
  ctx.beginPath();
  ctx.moveTo(25,0);       // pointed nose
  ctx.lineTo(7,-4);
  ctx.lineTo(-7,-19);     // swept outer wing
  ctx.lineTo(-13,-18);
  ctx.lineTo(-10,-6);
  ctx.lineTo(-20,-8);     // twin tailplane
  ctx.lineTo(-17,-2);
  ctx.lineTo(-17,2);
  ctx.lineTo(-20,8);
  ctx.lineTo(-10,6);
  ctx.lineTo(-13,18);
  ctx.lineTo(-7,19);
  ctx.lineTo(7,4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark center fuselage and canopy.
  ctx.shadowBlur=0;
  ctx.fillStyle="#172b42";
  ctx.beginPath();
  ctx.moveTo(22,0);ctx.lineTo(5,-3.2);ctx.lineTo(-12,-4.2);
  ctx.lineTo(-15,0);ctx.lineTo(-12,4.2);ctx.lineTo(5,3.2);
  ctx.closePath();ctx.fill();
  ctx.fillStyle="#b9eaff";
  ctx.beginPath();
  ctx.moveTo(12,0);ctx.lineTo(3,-2.1);ctx.lineTo(-3,-1.7);
  ctx.lineTo(-5,0);ctx.lineTo(-3,1.7);ctx.lineTo(3,2.1);
  ctx.closePath();ctx.fill();

  // Engine nacelles and subtle afterburner glow.
  for(const side of [-1,1]){
    ctx.fillStyle="#263b52";
    ctx.beginPath();
    ctx.moveTo(-8,side*7);ctx.lineTo(-17,side*10);
    ctx.lineTo(-20,side*8);ctx.lineTo(-13,side*5);
    ctx.closePath();ctx.fill();
    ctx.fillStyle=own?"#a8f0ff":"#83cfff";
    ctx.fillRect(-20,side*7-1.2,3,2.4);
    ctx.strokeStyle="#eaf8ff";
    ctx.lineWidth=.8;
    ctx.beginPath();ctx.moveTo(4,side*5);ctx.lineTo(-8,side*15);ctx.stroke();
  }

  // Small national/faction marker.
  ctx.fillStyle="#ffffff";
  ctx.globalAlpha=.9;
  ctx.fillRect(-5,-1,5,2);
  ctx.restore();
}
function frame(){
  requestAnimationFrame(frame);
  const p=players.find(p=>p.id===myId);
  if(p){me.x=p.x;me.y=p.y;me.angle=p.angle;me.hp=p.hp;me.score=p.score;me.faction=p.faction;}
  const speed=joined?5:0;
  if(joined){
    let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
    let dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
    if(dx||dy){const l=Math.hypot(dx,dy);me.x+=dx/l*speed;me.y+=dy/l*speed;}
    const wx=mouse.x-canvas.width/2, wy=mouse.y-canvas.height/2;
    me.angle=Math.atan2(wy,wx);
    const now=Date.now();
    if(now-lastMove>45&&socket?.readyState===1){socket.send(JSON.stringify({type:"move",x:me.x,y:me.y,angle:me.angle}));lastMove=now;}
  }
  const camX=me.x-canvas.width/2,camY=me.y-canvas.height/2;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const bg=ctx.createRadialGradient(600,350,20,600,350,800);bg.addColorStop(0,"#10264a");bg.addColorStop(1,"#020611");ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle="#b6dfff";for(const s of stars){let x=s.x-camX,y=s.y-camY;if(x>=0&&x<canvas.width&&y>=0&&y<canvas.height){ctx.globalAlpha=.35+s.r/3;ctx.beginPath();ctx.arc(x,y,s.r,0,7);ctx.fill();}}ctx.globalAlpha=1;
  // Planet and asteroid field
  ctx.fillStyle="#173c65";ctx.beginPath();ctx.arc(1900-camX,260-camY,155,0,7);ctx.fill();
  ctx.strokeStyle="#4a8cc4";ctx.lineWidth=3;ctx.beginPath();ctx.arc(1900-camX,260-camY,155,0,7);ctx.stroke();
  for(let i=0;i<16;i++){const x=(250+i*131)%world.width-camX,y=(350+(i*197)%world.height)-camY;ctx.fillStyle="#38465c";ctx.beginPath();ctx.arc(x,y,5+(i%4)*3,0,7);ctx.fill();}
  for(const q of players){
    const x=q.x-camX,y=q.y-camY;
    if(x<-50||x>canvas.width+50||y<-50||y>canvas.height+50)continue;
    drawShip(x,y,q.angle,q.faction,q.id===myId);
    ctx.font="12px Arial";ctx.textAlign="center";ctx.fillStyle="#dcecff";ctx.fillText(q.name+(q.id===myId?" (TY)":"") ,x,y-24);
    ctx.fillStyle="#351c2b";ctx.fillRect(x-18,y+17,36,4);ctx.fillStyle="#62ee9b";ctx.fillRect(x-18,y+17,36*(q.hp/100),4);
  }
  for(const s of shots){ctx.strokeStyle=s.rocket?"#ffb84d":"#70eaff";ctx.lineWidth=s.rocket?4:2;ctx.shadowBlur=12;ctx.shadowColor=ctx.strokeStyle;ctx.beginPath();ctx.moveTo(s.x-camX,s.y-camY);ctx.lineTo(s.x2-camX,s.y2-camY);ctx.stroke();ctx.shadowBlur=0;s.life--;}
  shots=shots.filter(s=>s.life>0);
  ctx.fillStyle="#d9efff";ctx.font="14px Arial";ctx.textAlign="left";ctx.fillText(joined?`PILOT: ${me.name}  |  FRAKCJA: ${me.faction}`:"Wybierz pilota i frakcję, aby dołączyć",18,26);
  statsEl.innerHTML=`Kadłub: ${Math.max(0,me.hp)}%<br>Punkty: ${me.score}<br>Frakcja: ${me.faction}`;
  playersEl.innerHTML=players.map(p=>`<div style="color:${color(p.faction)}">● ${escapeHtml(p.name)} (${p.faction})</div>`).join("")||"Oczekiwanie na pilotów…";
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
frame();

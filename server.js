const express=require("express"),http=require("http"),WebSocket=require("ws"),path=require("path"),crypto=require("crypto");
const app=express();app.use(express.static(path.join(__dirname,"public"),{maxAge:"1d",etag:true,lastModified:true,setHeaders(res,file){if(file.endsWith(".html"))res.setHeader("Cache-Control","no-cache")}}));
const server=http.createServer(app),wss=new WebSocket.Server({server,perMessageDeflate:false,maxPayload:16*1024}),players=new Map();
const maps={x1:{name:"Strefa 1-1",width:3000,height:2000,planet:[2400,420,190]},x2:{name:"Strefa 2-3",width:3000,height:2000,planet:[600,1450,240]},x3:{name:"Strefa 3-4",width:3000,height:2000,planet:[1500,1000,130]}};
let activeMap="x1",npcs=[],npcSeq=0,cargo=[],cargoSeq=0,asteroids=[];
const factions=["EA","MD","VS"],weapons={laser:{damage:10,cooldown:260,range:520,ammo:-1},missile:{damage:32,cooldown:1100,range:700,ammo:30},rocket:{damage:58,cooldown:1700,range:600,ammo:12}};
const alienTypes=[{name:"Streuner",hp:55,speed:1.35,damage:3,reward:80,exp:40,color:"#d7a54a"},{name:"Lordakia",hp:110,speed:1.05,damage:5,reward:180,exp:90,color:"#a6db68"},{name:"Sibelon",hp:260,speed:.72,damage:9,reward:500,exp:260,color:"#d46cde"},{name:"Kristallon",hp:650,speed:.48,damage:14,reward:1400,exp:700,color:"#69dce5"}];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function send(ws,d){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(d))}
function snap(){return [...players.values()].map(p=>({id:p.id,name:p.name,faction:p.faction,x:p.x,y:p.y,angle:p.angle,hp:p.hp,shield:p.shield,credits:p.credits,exp:p.exp,level:p.level,ammo:p.ammo,fuel:p.fuel,ores:p.ores,reputation:p.reputation,modules:p.modules,cargoUsed:p.cargoUsed}))}
function broadcast(d){const s=JSON.stringify(d);for(const ws of wss.clients)if(ws.readyState===WebSocket.OPEN)ws.send(s)}
function spawnAlien(){const t=alienTypes[Math.min(alienTypes.length-1,Math.floor(Math.random()*3.5))];npcs.push({id:"alien-"+(++npcSeq),kind:"alien",name:t.name,x:100+Math.random()*2800,y:100+Math.random()*1800,hp:t.hp,maxHp:t.hp,speed:t.speed,damage:t.damage,reward:t.reward,exp:t.exp,color:t.color,angle:Math.random()*6.28,lastShot:0})}
function spawnAsteroid(){asteroids.push({id:"ore-"+(++npcSeq),x:180+Math.random()*2640,y:140+Math.random()*1720,ore:["Fe","Ti","Kr"][Math.floor(Math.random()*3)],hp:3})}
function reset(){npcs=[];cargo=[];asteroids=[];for(let i=0;i<14;i++)spawnAlien();for(let i=0;i<26;i++)spawnAsteroid()}
reset();
wss.on("connection",ws=>{const id=crypto.randomUUID(),p={id,name:"Pilot",faction:"EA",x:300+Math.random()*2400,y:250+Math.random()*1500,angle:0,hp:100,shield:100,credits:0,exp:0,level:1,lastShot:0,ammo:{missile:30,rocket:12},target:null,mission:0,fuel:100,ores:{Fe:0,Ti:0,Kr:0},reputation:0,modules:0,cargoUsed:0,driveLevel:1,laserLevel:1};players.set(id,p);
send(ws,{type:"welcome",id,world:maps[activeMap],players:snap(),npcs,cargo,asteroids,map:activeMap});
ws.on("message",raw=>{let m;try{m=JSON.parse(raw.toString())}catch{return}if(!m||typeof m.type!=="string")return;
if(m.type==="identify"){p.name=String(m.name||"Pilot").replace(/[<>]/g,"").slice(0,16)||"Pilot";p.faction=factions.includes(m.faction)?m.faction:"EA";send(ws,{type:"identified",id,name:p.name,faction:p.faction,ammo:p.ammo});}
if(m.type==="move"){const x=Number(m.x),y=Number(m.y),a=Number(m.angle);if([x,y,a].every(Number.isFinite)){const movement=dist({x,y},p);if(movement>0){p.fuel=Math.max(0,p.fuel-movement*.0018);if(p.fuel===0)return}p.x=clamp(x,20,2980);p.y=clamp(y,20,1980);p.angle=a}}
if(m.type==="target"){const t=npcs.find(n=>n.id===m.id)||asteroids.find(a=>a.id===m.id)||[...players.values()].find(q=>q.id===m.id&&q.id!==id&&q.faction!==p.faction);p.target=t?t.id:null;send(ws,{type:"target",id:p.target})}
if(m.type==="map"&&maps[m.map]){activeMap=m.map;for(const q of players.values()){q.x=1500;q.y=1000}reset();broadcast({type:"map",map:activeMap,world:maps[activeMap],asteroids,npcs,cargo})}
if(m.type==="mine"){const rock=asteroids.find(a=>a.id===m.target);if(rock&&dist(rock,p)<180&&p.cargoUsed<100&&p.fuel>0){const key=rock.ore;p.ores[key]=(p.ores[key]||0)+1;p.cargoUsed++;p.fuel=Math.max(0,p.fuel-1);asteroids=asteroids.filter(a=>a.id!==rock.id);spawnAsteroid();send(ws,{type:"notice",text:"Wydobyto rudę "+key});}else send(ws,{type:"notice",text:"Asteroida poza zasięgiem lub pełna ładownia"});}
if(m.type==="sellOre"){if(Math.hypot(p.x-1500,p.y-1000)<260){const value=p.ores.Fe*8+p.ores.Ti*18+p.ores.Kr*35;p.credits+=value;p.reputation+=Math.floor(value/100);p.ores={Fe:0,Ti:0,Kr:0};p.cargoUsed=0;send(ws,{type:"notice",text:"Sprzedano rudę za "+value+" CR"});}else send(ws,{type:"notice",text:"Sprzedaż możliwa tylko przy stacji orbitalnej"});}
if(m.type==="repair"){if(p.credits>=100){p.credits-=100;p.hp=100;p.shield=100;send(ws,{type:"notice",text:"Statek naprawiony"});}}
if(m.type==="upgrade"){if(p.credits>=250){p.credits-=250;p.driveLevel++;send(ws,{type:"notice",text:"Silniki ulepszone · poziom "+p.driveLevel});}}
if(m.type==="research"){if(m.kind==="drive"&&p.ores.Fe>=5&&p.ores.Ti>=2){p.ores.Fe-=5;p.ores.Ti-=2;p.driveLevel++;send(ws,{type:"notice",text:"Badania napędu zakończone"});}else if(m.kind==="laser"&&p.ores.Kr>=5&&p.credits>=100){p.ores.Kr-=5;p.credits-=100;p.laserLevel++;send(ws,{type:"notice",text:"Badania lasera zakończone"});}else send(ws,{type:"notice",text:"Brak wymaganych surowców"});}
if(m.type==="chat"){const text=String(m.text||"").replace(/[<>]/g,"").slice(0,120);if(text)broadcast({type:"chat",name:p.name,text});}
if(m.type==="shoot"){const w=weapons[m.weapon]||weapons.laser,now=Date.now();if(now-p.lastShot<w.cooldown)return;if(w.ammo>=0){if(p.ammo[m.weapon]<=0){send(ws,{type:"notice",text:"Brak amunicji"});return}p.ammo[m.weapon]--}p.lastShot=now;
const victim=npcs.find(n=>n.id===m.target)||players.get(String(m.target||""));if(!victim||victim===p||victim.faction===p.faction||dist(victim,p)>w.range)return;if(victim.kind!=="alien"&&Math.hypot(p.x-1500,p.y-1000)<260)return;
victim.hp-=w.damage;broadcast({type:"shot",from:p.id,to:victim.id,weapon:m.weapon,x:p.x,y:p.y,tx:victim.x,ty:victim.y});
if(victim.hp<=0){if(victim.kind==="alien"){p.credits+=victim.reward;p.exp+=victim.exp;if(p.exp>=p.level*500){p.exp=0;p.level++;send(ws,{type:"notice",text:"Awans! Osiągnięto poziom "+p.level})}npcs=npcs.filter(n=>n.id!==victim.id);cargo.push({id:"cargo-"+(++cargoSeq),x:victim.x,y:victim.y,value:Math.round(victim.reward*.25)});if(npcs.length<18)spawnAlien();broadcast({type:"kill",name:victim.name,by:p.name,reward:victim.reward})}else{victim.hp=100;victim.x=1500;victim.y=1000}}
}
if(m.type==="collect"){const i=cargo.findIndex(c=>c.id===m.id&&dist(c,p)<95);if(i>=0){p.credits+=cargo[i].value;cargo.splice(i,1)}}
if(m.type==="refill"){p.ammo={missile:30,rocket:12};send(ws,{type:"notice",text:"Amunicja uzupełniona"})}
});
ws.on("close",()=>{players.delete(id);broadcast({type:"left",id})})
});
let stateTick=0;setInterval(()=>{const now=Date.now(),targets=[...players.values()];for(const n of npcs){if(!targets.length)continue;let t=targets[0],best=dist(t,n);for(let i=1;i<targets.length;i++){const candidate=targets[i],d=dist(candidate,n);if(d<best){best=d;t=candidate}}const d=best;if(d>145){const a=Math.atan2(t.y-n.y,t.x-n.x);n.angle=a;n.x=clamp(n.x+Math.cos(a)*n.speed*2,30,2970);n.y=clamp(n.y+Math.sin(a)*n.speed*2,30,1970)}else if(now-n.lastShot>1250){n.lastShot=now;t.shield=Math.max(0,t.shield-4);if(t.shield===0)t.hp=Math.max(0,t.hp-n.damage);if(t.hp===0){t.hp=100;t.shield=100;t.x=1500;t.y=1000}broadcast({type:"hit",target:t.id,hp:t.hp,shield:t.shield})}}
for(const p of players.values()){const i=cargo.findIndex(c=>dist(c,p)<38);if(i>=0){p.credits+=cargo[i].value;cargo.splice(i,1)}}if(++stateTick%2===0)broadcast({type:"state",players:snap(),npcs,cargo,asteroids,map:activeMap})},100);
app.get("/health",(_q,r)=>r.json({ok:true,players:players.size,aliens:npcs.length}));server.listen(process.env.PORT||3000,()=>console.log("REALORBIT 3D orbital MMO running"));

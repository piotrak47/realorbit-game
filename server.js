const express=require("express"),http=require("http"),WebSocket=require("ws"),path=require("path"),crypto=require("crypto");
const app=express();app.use(express.static(path.join(__dirname,"public")));
const server=http.createServer(app),wss=new WebSocket.Server({server}),players=new Map();
const maps={nebula:{name:"Mgławica",width:2400,height:1600,planet:[1850,300,170]},lunar:{name:"Księżyc",width:2400,height:1600,planet:[500,1150,210]},deep:{name:"Głęboki kosmos",width:2400,height:1600,planet:[1200,800,95]}};
let activeMap="nebula",bots=[],botId=0;
const factions=["EA","MD","VS"],weapons={laser:{damage:12,cooldown:260,range:470,ammo:-1},missile:{damage:34,cooldown:900,range:620,ammo:8},rocket:{damage:55,cooldown:1500,range:520,ammo:4}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function send(ws,d){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(d))}
function snap(){return [...players.values()].map(p=>({id:p.id,name:p.name,faction:p.faction,x:p.x,y:p.y,angle:p.angle,hp:p.hp,score:p.score,ammo:p.ammo}))}
function state(){broadcast({type:"state",players:snap(),bots, map:activeMap})}
function broadcast(d){const s=JSON.stringify(d);for(const ws of wss.clients)if(ws.readyState===WebSocket.OPEN)ws.send(s)}
function resetBots(){bots=Array.from({length:7},()=>({id:"drone-"+(++botId),name:"Bojowy dron",x:150+Math.random()*2100,y:150+Math.random()*1300,hp:70,angle:Math.random()*6.28,score:0}))}
resetBots();
wss.on("connection",ws=>{
 const id=crypto.randomUUID(),p={id,name:"Pilot",faction:"EA",x:300+Math.random()*1800,y:250+Math.random()*1100,angle:0,hp:100,score:0,lastShot:0,ammo:{missile:8,rocket:4},mission:0};
 players.set(id,p);send(ws,{type:"welcome",id,world:maps[activeMap],players:snap(),bots,map:activeMap});
 ws.on("message",raw=>{let m;try{m=JSON.parse(raw.toString())}catch{return}if(!m||typeof m.type!=="string")return;
 if(m.type==="identify"){p.name=String(m.name||"Pilot").replace(/[<>]/g,"").slice(0,16)||"Pilot";p.faction=factions.includes(m.faction)?m.faction:"EA";send(ws,{type:"identified",id,name:p.name,faction:p.faction,ammo:p.ammo});state()}
 if(m.type==="move"){const x=Number(m.x),y=Number(m.y),a=Number(m.angle);if([x,y,a].every(Number.isFinite)){p.x=clamp(x,20,2380);p.y=clamp(y,20,1580);p.angle=a}}
 if(m.type==="map"&&maps[m.map]){activeMap=m.map;for(const q of players.values()){q.x=1200;q.y=800}resetBots();broadcast({type:"notice",text:"Zmieniono mapę: "+maps[activeMap].name});broadcast({type:"map",map:activeMap,world:maps[activeMap],bots})}
 if(m.type==="shoot"){const w=weapons[m.weapon]||weapons.laser,now=Date.now();if(now-p.lastShot<w.cooldown)return;if(w.ammo>=0){if(p.ammo[m.weapon]<=0){send(ws,{type:"notice",text:"Brak amunicji: "+m.weapon});return}p.ammo[m.weapon]--}p.lastShot=now;
 let target=players.get(String(m.target||""));let bot=bots.find(b=>b.id===m.target);let victim=target||bot;if(!victim||victim===p||target&&target.faction===p.faction)return;
 if(Math.hypot(victim.x-p.x,victim.y-p.y)>w.range)return;victim.hp-=w.damage;
 if(victim.hp<=0){p.score++;if(bot){bots=bots.filter(b=>b.id!==bot.id);p.mission++;if(p.mission>=5){p.mission=0;send(ws,{type:"mission",text:"Misja ukończona! +1 odznaka",complete:true})}else send(ws,{type:"mission",text:"Zniszcz drony: "+p.mission+"/5"})}else{victim.hp=100;victim.x=100+Math.random()*2200;victim.y=100+Math.random()*1400}}
 broadcast({type:"hit",shooter:p.id,target:victim.id,hp:victim.hp,ammo:p.ammo});if(bot&&bots.length<7)bots.push({id:"drone-"+(++botId),name:"Bojowy dron",x:100+Math.random()*2200,y:100+Math.random()*1400,hp:70,angle:0})}
 if(m.type==="refill"){p.ammo={missile:8,rocket:4};send(ws,{type:"notice",text:"Amunicja uzupełniona"})}
 });
 ws.on("close",()=>{players.delete(id);broadcast({type:"left",id})})
});
setInterval(()=>{for(const b of bots){const target=[...players.values()].sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y))[0];if(target){const a=Math.atan2(target.y-b.y,target.x-b.x);b.angle=a;b.x=clamp(b.x+Math.cos(a)*1.25,25,2375);b.y=clamp(b.y+Math.sin(a)*1.25,25,1575);if(Math.hypot(target.x-b.x,target.y-b.y)<95&&Math.random()<.018){target.hp=Math.max(0,target.hp-4);if(target.hp===0){target.hp=100;target.x=1200;target.y=800}broadcast({type:"hit",target:target.id,hp:target.hp})}}}state()},100);
app.get("/health",(_q,r)=>r.json({ok:true,players:players.size,bots:bots.length}));server.listen(process.env.PORT||3000,()=>console.log("RealOrbit running"));

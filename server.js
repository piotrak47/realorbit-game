const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.static(path.join(__dirname, "public")));
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const players = new Map();
const WORLD = { width: 2400, height: 1600 };
const factions = ["EA", "MD", "VS"];
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function snapshot() {
  return [...players.values()].map(p => ({
    id: p.id, name: p.name, faction: p.faction,
    x: p.x, y: p.y, angle: p.angle, hp: p.hp, score: p.score
  }));
}
function broadcast(data) {
  const msg = JSON.stringify(data);
  for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(msg);
}

wss.on("connection", ws => {
  const id = crypto.randomUUID();
  const player = {
    id, name: "Pilot", faction: "EA",
    x: 300 + Math.random() * 1800, y: 250 + Math.random() * 1100,
    angle: 0, hp: 100, score: 0, lastShot: 0
  };
  players.set(id, player);
  send(ws, { type: "welcome", id, world: WORLD, players: snapshot() });
  broadcast({ type: "joined", player: {
    id, name: player.name, faction: player.faction,
    x: player.x, y: player.y, angle: player.angle, hp: player.hp, score: 0
  }});

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    const p = players.get(id);
    if (!p || !msg || typeof msg.type !== "string") return;

    if (msg.type === "identify") {
      p.name = String(msg.name || "Pilot").replace(/[<>]/g, "").slice(0, 16) || "Pilot";
      p.faction = factions.includes(msg.faction) ? msg.faction : "EA";
      send(ws, { type: "identified", id, name: p.name, faction: p.faction });
      broadcast({ type: "state", players: snapshot() });
    }

    if (msg.type === "move") {
      const x = Number(msg.x), y = Number(msg.y), angle = Number(msg.angle);
      if ([x,y,angle].every(Number.isFinite)) {
        p.x = clamp(x, 20, WORLD.width - 20);
        p.y = clamp(y, 20, WORLD.height - 20);
        p.angle = angle;
      }
    }

    if (msg.type === "shoot") {
      const now = Date.now();
      if (now - p.lastShot < 350) return;
      p.lastShot = now;
      const target = players.get(String(msg.target || ""));
      if (target && target.id !== p.id && target.faction !== p.faction) {
        const d = Math.hypot(target.x - p.x, target.y - p.y);
        if (d < 430) {
          target.hp -= 12;
          if (target.hp <= 0) {
            p.score += 1;
            target.hp = 100;
            target.x = 100 + Math.random() * (WORLD.width - 200);
            target.y = 100 + Math.random() * (WORLD.height - 200);
            broadcast({ type: "notice", text: `${p.name} pokonał gracza ${target.name}!` });
          }
          broadcast({ type: "hit", shooter: p.id, target: target.id, hp: target.hp });
        }
      }
    }
  });

  ws.on("close", () => {
    players.delete(id);
    broadcast({ type: "left", id });
  });
});

setInterval(() => broadcast({ type: "state", players: snapshot() }), 50);

app.get("/health", (_req, res) => res.json({ ok: true, players: players.size }));
server.listen(PORT, () => console.log(`RealOrbit running on port ${PORT}`));

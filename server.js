const path = require("path");
const express = require("express");
const WebSocket = require("ws");

const HTTP_PORT = 3000;
const WS_PORT = 8080;

/* =========================
   HTTP SERVER (website)
========================= */
const app = express();
app.use(express.static(path.join(__dirname, "public")));

app.listen(HTTP_PORT, () => {
  console.log(`✅ Website: http://localhost:${HTTP_PORT}`);
});

/* =========================
   WEBSOCKET SERVER (game)
========================= */
const wss = new WebSocket.Server({ port: WS_PORT });

// id -> { id, x, y, name, color, lastSeen }
const players = new Map();

function broadcastPlayers() {
  const payload = JSON.stringify({
    type: "players",
    players: Array.from(players.values()).map(p => ({
      id: p.id,
      x: p.x,
      y: p.y,
      name: p.name,
      color: p.color
    }))
  });

  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }
}

function broadcastChat(name, text) {
  const payload = JSON.stringify({ type: "chat", name, text });

  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }
}

function randId() {
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

wss.on("connection", (ws) => {
  const id = randId();

  // default player state
  players.set(id, {
    id,
    x: 200,
    y: 200,
    name: "Player",
    color: "#3F00FF",
    lastSeen: Date.now()
  });

  ws.send(JSON.stringify({ type: "hello", id }));
  broadcastPlayers();

  ws.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }

    // Optional keepalive
    if (msg.type === "ping") return;

    // ✅ CHAT
    if (msg.type === "chat") {
      const name = String(msg.name || "Player").slice(0, 16);
      const text = String(msg.text || "").slice(0, 200);
      if (!text.trim()) return;

      broadcastChat(name, text);
      return;
    }

    // ✅ PLAYER UPDATE
    if (msg.type === "update" && msg.player) {
      const p = players.get(id);
      if (!p) return;

      const np = msg.player;

      // numbers
      const nx = Number(np.x);
      const ny = Number(np.y);
      if (Number.isFinite(nx)) p.x = nx;
      if (Number.isFinite(ny)) p.y = ny;

      // strings
      p.name = String(np.name || p.name).slice(0, 16);
      p.color = String(np.color || p.color);

      p.lastSeen = Date.now();

      broadcastPlayers();
      return;
    }
  });

  ws.on("close", () => {
    players.delete(id);
    broadcastPlayers();
  });
});

console.log(`✅ Multiplayer WS: ws://localhost:${WS_PORT}`);

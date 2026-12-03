import "dotenv/config";
import express from "express";
import http from "http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import { Server } from "socket.io";

const app = express();
app.use(cors());
app.use(express.json());

// Im Produktionsbetrieb liefert derselbe Server auch die gebaute Activity aus.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, "dist")));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/socket.io") || req.path.startsWith("/health")) return next();
  res.sendFile(path.join(__dirname, "dist", "index.html"), (err) => {
    if (err) next();
  });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

app.get("/health", (_req, res) => res.json({ ok: true, name: "GameZone" }));

io.on("connection", (socket) => {
  socket.on("join-room", ({ room, player }) => {
    if (typeof room !== "string" || room.length > 100) return;
    socket.join(room);
    socket.data.room = room;
    socket.data.player = String(player || "Spieler").slice(0, 24);
    socket.to(room).emit("player-joined", socket.data.player);
    socket.emit("room-ready", { room, player: socket.data.player });
  });

  // MVP-Synchronisierung: Spielzustand wird an alle im gleichen Discord-Kanal gesendet.
  socket.on("game-state", (state) => {
    const room = socket.data.room;
    if (!room || !state || typeof state !== "object") return;
    socket.to(room).emit("game-state", state);
  });

  socket.on("disconnect", () => {
    if (socket.data.room) {
      socket.to(socket.data.room).emit("player-left", socket.data.player || "Ein Spieler");
    }
  });
});

const port = Number(process.env.PORT || 3001);
httpServer.listen(port, "0.0.0.0", () => {
  console.log(`GameZone-Server läuft auf Port ${port}`);
});
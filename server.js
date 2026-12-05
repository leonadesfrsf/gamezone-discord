
import "dotenv/config";
import express from "express";
import http from "http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import { Server } from "socket.io";

import {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} from "discord.js";

const app = express();
app.use(cors());
app.use(express.json());

const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.static(path.join(__dirname, "dist")));

// Discord-Bot für Live-Statistiken
let botClient = null;

// Gesundheitscheck
app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "GameZone" });
});

// LIVE-STATISTIKEN
app.get("/api/stats", (_req, res) => {
  if (!botClient || !botClient.isReady()) {
    return res.status(503).json({
      ready: false,
      error: "GameZone-Bot ist noch nicht bereit."
    });
  }

  const guilds = botClient.guilds.cache;

  const serverCount = guilds.size;

  const memberCount = guilds.reduce(
    (total, guild) => total + (guild.memberCount || 0),
    0
  );

  res.json({
    ready: true,
    serverCount,
    memberCount,
    updatedAt: new Date().toISOString()
  });
});

// SPIELE-WEBSEITE
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/socket.io")) return next();

  res.sendFile(path.join(__dirname, "dist", "index.html"), err => {
    if (err) next();
  });
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: "*" }
});

// SPIELRÄUME
const rooms = new Map();

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;

  do {
    code = Array.from(
      { length: 6 },
      () => chars[Math.floor(Math.random() * chars.length)]
    ).join("");
  } while (rooms.has(code));

  return code;
}

function publicPlayers(room) {
  return room.players.map(p => p.name);
}

function removePlayer(socket) {
  const code = socket.data.room;
  if (!code) return;

  const room = rooms.get(code);
  if (!room) return;

  room.players = room.players.filter(p => p.id !== socket.id);

  socket.to(code).emit(
    "player-left",
    socket.data.player || "Spieler"
  );

  if (room.players.length === 0) {
    rooms.delete(code);
    return;
  }

  io.to(code).emit("room-players", publicPlayers(room));
}

io.on("connection", socket => {

  socket.on("create-room", ({ player } = {}, callback) => {
    removePlayer(socket);

    const code = makeCode();
    const name = String(player || "Spieler").slice(0, 24);

    const room = {
      host: socket.id,
      players: [{ id: socket.id, name, role: "host" }],
      state: null
    };

    rooms.set(code, room);
    socket.join(code);
    socket.data.room = code;
    socket.data.player = name;
    socket.data.role = "host";

    callback?.({
      ok: true,
      room: code,
      players: publicPlayers(room)
    });
  });

  socket.on("join-room", ({ room: code, player } = {}, callback) => {
    removePlayer(socket);

    code = String(code || "").toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      callback?.({
        ok: false,
        error: "Dieser Spielraum existiert nicht."
      });
      return;
    }

    if (room.players.length >= 2) {
      callback?.({
        ok: false,
        error: "Dieser Spielraum ist bereits voll."
      });
      return;
    }

    const name = String(player || "Spieler").slice(0, 24);

    room.players.push({
      id: socket.id,
      name,
      role: "guest"
    });

    socket.join(code);

    socket.data.room = code;
    socket.data.player = name;
    socket.data.role = "guest";

    callback?.({
      ok: true,
      room: code,
      players: publicPlayers(room),
      state: room.state
    });

    io.to(code).emit("room-players", publicPlayers(room));
    socket.to(code).emit("player-joined", name);
  });

  socket.on("get-players", callback => {
    const room = rooms.get(socket.data.room);
    callback?.({
      players: room ? publicPlayers(room) : []
    });
  });

  socket.on("game-state", state => {
    const code = socket.data.room;
    const room = rooms.get(code);

    if (!room || !state || typeof state !== "object") return;

    if (!["chess", "tic", "connect"].includes(state.type)) return;

    if (socket.data.role === "host") {
      room.state = state;
    } else {
      // Der zweite Spieler darf nur einen laufenden Spielstand aktualisieren.
      if (!room.state || room.state.type !== state.type) return;
      room.state = state;
    }

    socket.to(code).emit("game-state", state);
  });

  socket.on("disconnect", () => {
    removePlayer(socket);
  });
});

// SERVER START
const port = Number(process.env.PORT || 3001);

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`GameZone-Server läuft auf Port ${port}`);
});

// DISCORD BOT
const botToken = process.env.DISCORD_BOT_TOKEN;

if (botToken) {
  const bot = new Client({
    intents: [GatewayIntentBits.Guilds]
  });

  botClient = bot;

  bot.once(Events.ClientReady, async readyBot => {
    console.log(`Discord-Bot online: ${readyBot.user.tag}`);

    try {
      await readyBot.application.commands.set([
        new SlashCommandBuilder()
          .setName("play")
          .setDescription("Öffne die GameZone-Spiele")
          .toJSON()
      ]);

      console.log("GameZone /play wurde eingerichtet.");
      console.log(`GameZone ist auf ${readyBot.guilds.cache.size} Servern.`);
    } catch (error) {
      console.error("Slash-Befehl Fehler:", error);
    }
  });

  bot.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName !== "play") return;

    try {
      await interaction.deferReply();

      const embed = new EmbedBuilder()
        .setTitle("🎮 GameZone")
        .setDescription(
          "Erstelle ein Duell, lade Freunde ein und spielt zusammen!"
        )
        .setColor(0x5865F2);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel("GameZone öffnen")
          .setStyle(ButtonStyle.Link)
          .setURL("https://gamezone-discord-1.onrender.com")
      );

      await interaction.editReply({
        embeds: [embed],
        components: [row]
      });

    } catch (error) {
      console.error("Fehler bei /play:", error);

      if (interaction.deferred) {
        await interaction.editReply(
          "GameZone konnte gerade nicht geöffnet werden."
        ).catch(() => {});
      }
    }
  });

  bot.login(botToken).catch(error => {
    console.error("Discord-Bot konnte nicht starten:", error);
  });

} else {
  console.log("Kein DISCORD_BOT_TOKEN gefunden.");
}

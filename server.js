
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

// SERVER
const app = express();
app.use(cors());
app.use(express.json());

const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.static(path.join(__dirname, "dist")));

app.get("*", (req, res, next) => {
  if (
    req.path.startsWith("/socket.io") ||
    req.path.startsWith("/health")
  ) return next();

  res.sendFile(
    path.join(__dirname, "dist", "index.html"),
    (err) => {
      if (err) next();
    }
  );
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: "*" }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "GameZone" });
});

// SPIELE-SYNCHRONISATION
io.on("connection", (socket) => {

  socket.on("join-room", ({ room, player } = {}) => {
    if (
      typeof room !== "string" ||
      room.length < 1 ||
      room.length > 100
    ) return;

    socket.join(room);
    socket.data.room = room;
    socket.data.player = String(player || "Spieler").slice(0, 24);

    socket.to(room).emit("player-joined", socket.data.player);

    socket.emit("room-ready", {
      room,
      player: socket.data.player
    });
  });

  socket.on("game-state", (state) => {
    const room = socket.data.room;

    if (!room || !state || typeof state !== "object") return;

    socket.to(room).emit("game-state", state);
  });

  socket.on("disconnect", () => {
    if (socket.data.room) {
      socket.to(socket.data.room).emit(
        "player-left",
        socket.data.player || "Ein Spieler"
      );
    }
  });

});

// SERVER STARTEN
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

  bot.once(Events.ClientReady, async (readyBot) => {

    console.log(`Discord-Bot online: ${readyBot.user.tag}`);

    try {
      await readyBot.application.commands.set([
        new SlashCommandBuilder()
          .setName("play")
          .setDescription("Öffne die GameZone-Spiele")
          .toJSON()
      ]);

      console.log("GameZone /play wurde eingerichtet.");

    } catch (error) {
      console.error("Slash-Befehl konnte nicht eingerichtet werden:", error);
    }

  });

  bot.on(Events.InteractionCreate, async (interaction) => {

    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName !== "play") return;

    try {
      await interaction.deferReply();

      const embed = new EmbedBuilder()
        .setTitle("🎮 GameZone")
        .setDescription(
          "Spiele mit deinen Freunden Schach, Tic-Tac-Toe und mehr!"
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
      console.error("Fehler beim Ausführen von /play:", error);

      if (interaction.deferred) {
        await interaction.editReply(
          "❌ GameZone konnte gerade nicht geöffnet werden."
        ).catch(console.error);
      }
    }

  });

  bot.login(botToken).catch((error) => {
    console.error("Discord-Bot konnte nicht starten:", error);
  });

} else {
  console.log("Kein DISCORD_BOT_TOKEN gefunden.");
}

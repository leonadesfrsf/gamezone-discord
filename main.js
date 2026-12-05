import "./style.css";
import { io } from "socket.io-client";
import { Chess } from "chess.js";
import { DiscordSDK } from "@discord/embedded-app-sdk";

const CLIENT_ID = import.meta.env.VITE_DISCORD_CLIENT_ID || "";
const API_BASE = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const app = document.querySelector("#app");

let socket;
let discordContext = false;
let roomId = "";
let playerName = `Spieler-${Math.floor(Math.random() * 900 + 100)}`;
let role = "";
let players = [];
let activeGame = null;

let chess = new Chess();
let selectedSquare = null;
let ticBoard = Array(9).fill("");
let ticTurn = "X";
let connectBoard = Array.from({ length: 6 }, () => Array(7).fill(""));
let connectTurn = "🔴";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function shell(content) {
  app.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div class="brand">🎮 GAME<span>ZONE</span></div>
        <div class="top-actions">
          <span class="online"><i></i> Öffentlich</span>
          <button class="join-top" id="join-top">Beitreten</button>
        </div>
      </header>
      ${content}
      <footer>GAMEZONE · Spiele mit Freunden</footer>
    </main>`;

  document.querySelector("#join-top")?.addEventListener("click", showJoin);
}

function toast(message) {
  const el = document.querySelector(".toast");
  if (!el) return;

  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
}

function connectSocket() {
  socket = io(API_BASE, { transports: ["websocket", "polling"] });

  socket.on("connect", () => {
    console.log("GameZone verbunden.");
  });

  socket.on("player-joined", name => {
    toast(`${name} ist beigetreten!`);
    refreshPlayers();
  });

  socket.on("player-left", name => {
    toast(`${name} hat den Raum verlassen.`);
    refreshPlayers();
  });

  socket.on("room-players", list => {
    players = list || [];
    if (!activeGame) menu();
  });

  socket.on("game-state", state => {
    applyRemoteState(state);
  });

  socket.on("room-closed", () => {
    roomId = "";
    role = "";
    activeGame = null;
    toast("Der Spielraum wurde geschlossen.");
    menu();
  });
}

function refreshPlayers() {
  socket?.emit("get-players", result => {
    if (result?.players) players = result.players;
  });
}

function createRoom() {
  if (!socket?.connected) {
    alert("Die Verbindung zum Server wird noch hergestellt.");
    return;
  }

  socket.emit("create-room", { player: playerName }, result => {
    if (!result?.ok) {
      alert(result?.error || "Spielraum konnte nicht erstellt werden.");
      return;
    }

    roomId = result.room;
    role = "host";
    players = result.players || [];
    activeGame = null;
    menu();
    toast("Dein Spielraum wurde erstellt!");
  });
}

function showJoin() {
  shell(`
    <section class="join-panel">
      <div class="eyebrow">SPIELRAUM</div>
      <h1>Duell <em>beitreten</em></h1>
      <p>Gib den sechsstelligen Code deines Freundes ein.</p>
      <input id="room-code" maxlength="6" placeholder="ABC123" autocomplete="off">
      <input id="join-name" maxlength="24" placeholder="Dein Spielername" value="${escapeHtml(playerName)}">
      <button class="primary" id="join-submit">Spiel beitreten</button>
      <button class="secondary" id="join-back">Zurück</button>
    </section>
  `);

  document.querySelector("#join-submit").addEventListener("click", joinRoom);
  document.querySelector("#join-back").addEventListener("click", menu);
}

function joinRoom() {
  const code = document.querySelector("#room-code").value.trim().toUpperCase();
  const name = document.querySelector("#join-name").value.trim();

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    alert("Bitte gib einen gültigen sechsstelligen Code ein.");
    return;
  }

  if (name) playerName = name.slice(0, 24);

  socket.emit("join-room", { room: code, player: playerName }, result => {
    if (!result?.ok) {
      alert(result?.error || "Beitritt fehlgeschlagen.");
      return;
    }

    roomId = result.room;
    role = "guest";
    players = result.players || [];
    activeGame = null;

    if (result.state) applyRemoteState(result.state);
    else menu();

    toast("Du bist dem Duell beigetreten!");
  });
}

function menu() {
  activeGame = null;

  shell(`
    <section class="hero">
      <p class="eyebrow">DEIN SPIELE-UNIVERSUM</p>
      <h1>Willkommen bei <em>GameZone</em></h1>
      <p>Erstelle ein Duell oder tritt dem Spiel eines Freundes bei.</p>
    </section>

    <section class="room-panel">
      <div>
        <small>DEIN SPIELRAUM</small>
        <strong>${roomId ? escapeHtml(roomId) : "Noch kein Spielraum"}</strong>
      </div>
      <div>
        <small>SPIELER</small>
        <strong>${players.length}/2</strong>
      </div>
      <button class="primary" id="create-room">${roomId ? "Neuen Raum erstellen" : "Spielraum erstellen"}</button>
    </section>

    <section class="game-grid">
      <button class="game-card chess-card" data-game="chess">
        <div class="game-icon">♟️</div>
        <h2>Schach</h2>
        <p>Das klassische Strategiespiel</p>
        <span>2 Spieler · Strategie</span>
      </button>
      <button class="game-card tic-card" data-game="tic">
        <div class="game-icon">❌⭕</div>
        <h2>Tic-Tac-Toe</h2>
        <p>Drei in eine Reihe</p>
        <span>2 Spieler · Schnellrunde</span>
      </button>
      <button class="game-card connect-card" data-game="connect">
        <div class="game-icon">🔴🟡</div>
        <h2>Vier gewinnt</h2>
        <p>Verbinde vier Spielsteine</p>
        <span>2 Spieler · Taktik</span>
      </button>
    </section>

    <div class="room-info">
      <span>Dein Name: <strong>${escapeHtml(playerName)}</strong></span>
      <button class="secondary" id="rename">Name ändern</button>
    </div>
    <div class="toast"></div>
  `);

  document.querySelector("#create-room").addEventListener("click", createRoom);

  document.querySelectorAll("[data-game]").forEach(button => {
    button.addEventListener("click", () => startGame(button.dataset.game));
  });

  document.querySelector("#rename").addEventListener("click", () => {
    const name = prompt("Dein Spielername:", playerName);

    if (name?.trim()) {
      playerName = name.trim().slice(0, 24);
      menu();
    }
  });
}

function gameHeader(title, subtitle) {
  return `
    <div class="game-head">
      <button class="back" id="back">← Menü</button>
      <div><h1>${title}</h1><p>${subtitle}</p></div>
      <span class="room-pill">${escapeHtml(roomId)} · ${role === "host" ? "Weiß / Spieler 1" : "Schwarz / Spieler 2"}</span>
    </div>
    <div class="toast"></div>
  `;
}

function addBack() {
  document.querySelector("#back")?.addEventListener("click", menu);
}

function startGame(type) {
  if (!roomId || role !== "host") {
    alert("Erstelle zuerst einen Spielraum. Nur der Ersteller kann ein Spiel starten.");
    return;
  }

  if (players.length < 2) {
    alert("Warte, bis ein zweiter Spieler beigetreten ist.");
    return;
  }

  activeGame = type;
  selectedSquare = null;

  if (type === "chess") {
    chess = new Chess();
    renderChess();
    broadcast({ type: "chess", fen: chess.fen() });
  }

  if (type === "tic") {
    ticBoard = Array(9).fill("");
    ticTurn = "X";
    renderTic();
    broadcast({ type: "tic", board: ticBoard, turn: ticTurn });
  }

  if (type === "connect") {
    connectBoard = Array.from({ length: 6 }, () => Array(7).fill(""));
    connectTurn = "🔴";
    renderConnect();
    broadcast({ type: "connect", board: connectBoard, turn: connectTurn });
  }
}

function broadcast(state) {
  socket?.emit("game-state", state);
}

function pieceSymbol(piece) {
  return ({
    wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
    bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
  })[piece.color + piece.type];
}

/* SCHACHBRETT MIT SPIELER-PERSPEKTIVE UND ZUGHINWEISEN */
function renderChess() {
  const board = chess.board();
  let cells = "";

  // Der Gast spielt Schwarz und sieht das Brett deshalb gedreht.
  const flipped = role === "guest";

  // Alle legalen Ziele der aktuell ausgewählten Figur ermitteln.
  const legalMoves = selectedSquare
    ? chess.moves({ square: selectedSquare, verbose: true })
    : [];

  const legalTargets = new Set(legalMoves.map(move => move.to));

  // Die angezeigten Reihen und Spalten werden für Schwarz umgedreht.
  for (let displayRow = 0; displayRow < 8; displayRow++) {
    for (let displayCol = 0; displayCol < 8; displayCol++) {
      const r = flipped ? 7 - displayRow : displayRow;
      const c = flipped ? 7 - displayCol : displayCol;

      const piece = board[r][c];
      const sq = `${"abcdefgh"[c]}${8 - r}`;
      const dark = (r + c) % 2 === 1;
      const isLegalTarget = legalTargets.has(sq);

      cells += `
        <button
          class="square ${dark ? "dark" : "light"} ${selectedSquare === sq ? "chosen" : ""} ${isLegalTarget ? "legal-move" : ""}"
          data-square="${sq}"
          aria-label="${sq}"
        >
          ${piece
            ? `<span class="piece ${piece.color === "w" ? "white-piece" : "black-piece"}">${pieceSymbol(piece)}</span>`
            : ""}
          ${isLegalTarget
            ? `<span class="legal-indicator ${piece ? "capture" : ""}"></span>`
            : ""}
          ${displayCol === 0 ? `<small class="coordinate rank">${8 - r}</small>` : ""}
          ${displayRow === 7 ? `<small class="coordinate file">${"abcdefgh"[c]}</small>` : ""}
        </button>
      `;
    }
  }

  const turnText = chess.isGameOver()
    ? (chess.isDraw() ? "Unentschieden!" : `${chess.turn() === "w" ? "Schwarz" : "Weiß"} gewinnt!`)
    : `${chess.turn() === "w" ? "⚪ Weiß" : "⚫ Schwarz"} ist am Zug`;

  shell(`
    ${gameHeader("♟️ Schach", "Spielt abwechselnd eure Züge.")}
    <section class="board-wrap">
      <div class="turn">${turnText}</div>
      <div class="chessboard">${cells}</div>
      <div class="game-actions">
        <button class="secondary" id="chess-reset">Neues Spiel</button>
      </div>
    </section>
  `);

  addBack();

  document.querySelectorAll("[data-square]").forEach(button => {
    button.addEventListener("click", () => chessClick(button.dataset.square));
  });

  document.querySelector("#chess-reset").addEventListener("click", () => {
    if (role !== "host") return;

    chess = new Chess();
    selectedSquare = null;
    renderChess();
    broadcast({ type: "chess", fen: chess.fen() });
  });
}

function chessClick(square) {
  const myColor = role === "host" ? "w" : "b";

  if (chess.turn() !== myColor || chess.isGameOver()) return;

  if (!selectedSquare) {
    if (chess.get(square)?.color === myColor) {
      selectedSquare = square;
      renderChess();
    }

    return;
  }

  try {
    const move = chess.move({
      from: selectedSquare,
      to: square,
      promotion: "q"
    });

    selectedSquare = null;

    if (move) {
      renderChess();
      broadcast({ type: "chess", fen: chess.fen() });
    } else {
      selectedSquare = chess.get(square)?.color === myColor ? square : null;
      renderChess();
    }
  } catch {
    selectedSquare = null;
    renderChess();
  }
}

function ticWinner(board) {
  for (const [a, b, c] of [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ]) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }

  return board.every(Boolean) ? "draw" : null;
}

function renderTic() {
  const winner = ticWinner(ticBoard);

  shell(`
    ${gameHeader("❌⭕ Tic-Tac-Toe", "Setzt abwechselnd euer Zeichen.")}
    <section class="simple-game">
      <div class="turn">${winner ? (winner === "draw" ? "Unentschieden!" : `${winner} hat gewonnen!`) : `Am Zug: ${ticTurn}`}</div>
      <div class="tic-board">
        ${ticBoard.map((v, i) => `<button data-cell="${i}" class="tic-cell">${v}</button>`).join("")}
      </div>
      ${role === "host" ? '<button class="secondary" id="tic-reset">Neues Spiel</button>' : ""}
    </section>
  `);

  addBack();

  document.querySelectorAll("[data-cell]").forEach(button => {
    button.addEventListener("click", () => {
      const myMark = role === "host" ? "X" : "O";
      const i = Number(button.dataset.cell);

      if (ticTurn !== myMark || ticBoard[i] || winner) return;

      ticBoard[i] = myMark;
      ticTurn = myMark === "X" ? "O" : "X";

      renderTic();
      broadcast({ type: "tic", board: ticBoard, turn: ticTurn });
    });
  });

  document.querySelector("#tic-reset")?.addEventListener("click", () => {
    ticBoard = Array(9).fill("");
    ticTurn = "X";
    renderTic();
    broadcast({ type: "tic", board: ticBoard, turn: ticTurn });
  });
}

function connectWinner(board) {
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      const p = board[r][c];
      if (!p) continue;

      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        let ok = true;

        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;

          if (rr < 0 || rr >= 6 || cc < 0 || cc >= 7 || board[rr][cc] !== p) {
            ok = false;
            break;
          }
        }

        if (ok) return p;
      }
    }
  }

  return null;
}

function renderConnect() {
  const winner = connectWinner(connectBoard);
  const mark = role === "host" ? "🔴" : "🟡";

  shell(`
    ${gameHeader("🔴 Vier gewinnt", "Verbinde vier Spielsteine.")}
    <section class="simple-game">
      <div class="turn">${winner ? `${winner} hat gewonnen!` : `Am Zug: ${connectTurn}`}</div>
      <div class="connect-board">
        ${connectBoard.map((row, r) => row.map((v, c) => `
          <button class="connect-cell" data-col="${c}">${v || ""}</button>
        `).join("")).join("")}
      </div>
      ${role === "host" ? '<button class="secondary" id="connect-reset">Neues Spiel</button>' : ""}
    </section>
  `);

  addBack();

  document.querySelectorAll("[data-col]").forEach(button => {
    button.addEventListener("click", () => {
      if (winner || connectTurn !== mark) return;

      const col = Number(button.dataset.col);

      for (let r = 5; r >= 0; r--) {
        if (!connectBoard[r][col]) {
          connectBoard[r][col] = mark;
          connectTurn = mark === "🔴" ? "🟡" : "🔴";
          renderConnect();
          broadcast({ type: "connect", board: connectBoard, turn: connectTurn });
          break;
        }
      }
    });
  });

  document.querySelector("#connect-reset")?.addEventListener("click", () => {
    connectBoard = Array.from({ length: 6 }, () => Array(7).fill(""));
    connectTurn = "🔴";
    renderConnect();
    broadcast({ type: "connect", board: connectBoard, turn: connectTurn });
  });
}

function applyRemoteState(state) {
  if (!state || !["chess", "tic", "connect"].includes(state.type)) return;

  activeGame = state.type;

  if (state.type === "chess" && state.fen) {
    try {
      chess.load(state.fen);
      selectedSquare = null;
      renderChess();
    } catch {}
  }

  if (state.type === "tic" && Array.isArray(state.board)) {
    ticBoard = state.board;
    ticTurn = state.turn;
    renderTic();
  }

  if (state.type === "connect" && Array.isArray(state.board)) {
    connectBoard = state.board;
    connectTurn = state.turn;
    renderConnect();
  }
}

async function boot() {
  try {
    if (window.location.hostname !== "localhost" && CLIENT_ID) {
      const sdk = new DiscordSDK(CLIENT_ID);
      await sdk.ready();
      discordContext = true;
    }
  } catch (error) {
    console.warn("Discord Activity nicht verbunden:", error);
  }

  connectSocket();
  menu();
}

boot();

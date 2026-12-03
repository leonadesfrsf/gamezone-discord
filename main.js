import "./style.css";
import { io } from "socket.io-client";
import { Chess } from "chess.js";
import { DiscordSDK } from "@discord/embedded-app-sdk";

const CLIENT_ID = import.meta.env.VITE_DISCORD_CLIENT_ID || "";
const app = document.querySelector("#app");
const API_BASE = import.meta.env.VITE_SOCKET_URL || (
  window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin
);

let discordContext = false;
let roomId = "gamezone-test-room";
let playerName = `Spieler-${Math.floor(Math.random() * 900 + 100)}`;
let socket;
let activeGame = null;
let chess = new Chess();
let selectedSquare = null;
let ticBoard = Array(9).fill("");
let ticTurn = "X";
let connectBoard = Array.from({ length: 6 }, () => Array(7).fill(""));
let connectTurn = "🔴";

function shell(content) {
  app.innerHTML = `
    <main class="shell">
      <header class="topbar"><div class="brand">🎮 GAME<span>ZONE</span></div>
        <div class="online"><i></i> ${discordContext ? "Discord Activity" : "Testmodus"}</div>
      </header>
      ${content}
      <footer>GameZone · Spiele zusammen direkt in Discord</footer>
    </main>`;
}
function menu() {
  activeGame = null;
  shell(`
    <section class="hero"><p class="eyebrow">DEIN SPIELE-UNIVERSUM</p>
      <h1>Was spielen wir <em>heute?</em></h1>
      <p>Such dir ein Spiel aus und fordere deine Freunde heraus.</p>
    </section>
    <section class="game-grid">
      <button class="game-card chess-card" data-game="chess"><div class="game-icon">♟️</div><h2>Schach</h2><p>Das klassische Strategiespiel</p><span>2 Spieler · Zug für Zug</span></button>
      <button class="game-card tic-card" data-game="tic"><div class="game-icon">❌⭕</div><h2>Tic-Tac-Toe</h2><p>Drei in eine Reihe</p><span>2 Spieler · Schnellrunde</span></button>
      <button class="game-card connect-card" data-game="connect"><div class="game-icon">🔴🟡</div><h2>Vier gewinnt</h2><p>Verbinde vier Spielsteine</p><span>2 Spieler · Taktik</span></button>
    </section>
    <div class="room-bar"><div><small>SPIELRAUM</small><strong>${escapeHtml(roomId)}</strong></div><div><small>DU SPIELST ALS</small><strong>${escapeHtml(playerName)}</strong></div><button id="rename">Name ändern</button></div>
    <p class="hint">Tipp: Starte GameZone im selben Discord-Kanal, damit ihr denselben Spielraum teilt.</p>
  `);
  app.querySelectorAll("[data-game]").forEach(b => b.addEventListener("click", () => startGame(b.dataset.game)));
  app.querySelector("#rename").addEventListener("click", () => {
    const name = prompt("Wie sollen dich andere nennen?", playerName);
    if (name?.trim()) { playerName = name.trim().slice(0, 24); menu(); }
  });
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function connectSocket() {
  socket = io(API_BASE, { transports: ["websocket", "polling"] });
  socket.on("connect", () => socket.emit("join-room", { room: roomId, player: playerName }));
  socket.on("game-state", state => applyRemoteState(state));
  socket.on("player-joined", name => toast(`${name} ist im Raum!`));
  socket.on("player-left", name => toast(`${name} hat den Raum verlassen.`));
}
function toast(message) {
  const el = document.querySelector(".toast");
  if (el) { el.textContent = message; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 2300); }
}
function broadcast(state) {
  socket?.emit("game-state", state);
}
function startGame(type) {
  activeGame = type;
  selectedSquare = null;
  if (type === "chess") { chess = new Chess(); renderChess(); broadcast({type:"chess",fen:chess.fen()}); }
  if (type === "tic") { ticBoard = Array(9).fill(""); ticTurn = "X"; renderTic(); broadcast({type:"tic",board:ticBoard,turn:ticTurn}); }
  if (type === "connect") { connectBoard = Array.from({length:6},()=>Array(7).fill("")); connectTurn = "🔴"; renderConnect(); broadcast({type:"connect",board:connectBoard,turn:connectTurn}); }
}
function gameHeader(title, subtitle) {
  return `<div class="game-head"><button class="back" id="back">← Menü</button><div><h1>${title}</h1><p>${subtitle}</p></div><span class="room-pill">● ${escapeHtml(playerName)}</span></div><div class="toast"></div>`;
}
function addBack() { document.querySelector("#back").addEventListener("click", menu); }

function renderChess() {
  const board = chess.board();
  const letters = "abcdefgh";
  let cells = "";
  board.forEach((row, r) => row.forEach((piece, c) => {
    const sq = `${letters[c]}${8-r}`;
    const isDark = (r+c)%2===1;
    const chosen = selectedSquare === sq;
    cells += `<button class="square ${isDark?"dark":"light"} ${chosen?"chosen":""}" data-square="${sq}" aria-label="${sq}">${piece ? `<span class="piece ${piece.color==="w"?"white-piece":"black-piece"}">${pieceSymbol(piece.type)}</span>` : ""}</button>`;
  }));
  shell(`${gameHeader("♟️ Schach","Wählt abwechselnd einen Zug. Grün markiert mögliche Felder.")}<section class="board-wrap"><div class="turn">${chess.isGameOver() ? (chess.isDraw() ? "Unentschieden!" : `${chess.turn()==="w"?"Schwarz":"Weiß"} gewinnt!`) : `${chess.turn()==="w"?"⚪ Weiß":"⚫ Schwarz"} ist am Zug`}</div><div class="chessboard">${cells}</div><div class="game-actions"><button class="secondary" id="chess-reset">Neues Spiel</button></div></section>`);
  addBack();
  document.querySelectorAll("[data-square]").forEach(btn => btn.addEventListener("click", () => chessClick(btn.dataset.square)));
  document.querySelector("#chess-reset").addEventListener("click", () => { chess = new Chess(); selectedSquare=null; renderChess(); broadcast({type:"chess",fen:chess.fen()}); });
}
function pieceSymbol(type) { return ({k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"})[type]; }
function chessClick(sq) {
  if (!selectedSquare) {
    if (chess.get(sq)?.color === chess.turn()) { selectedSquare = sq; renderChess(); }
    return;
  }
  try {
    const move = chess.move({from:selectedSquare,to:sq,promotion:"q"});
    selectedSquare = null;
    if (move) { renderChess(); broadcast({type:"chess",fen:chess.fen()}); }
    else { selectedSquare = chess.get(sq)?.color === chess.turn() ? sq : null; renderChess(); }
  } catch { selectedSquare = null; renderChess(); }
}
function renderTic() {
  const winner = ticWinner(ticBoard);
  shell(`${gameHeader("❌⭕ Tic-Tac-Toe","Setzt abwechselnd euer Zeichen.")}<section class="simple-game"><div class="turn">${winner ? (winner==="draw"?"Unentschieden!":`${winner} hat gewonnen!`) : `Am Zug: ${ticTurn}`}</div><div class="tic-board">${ticBoard.map((v,i)=>`<button data-cell="${i}" class="tic-cell">${v}</button>`).join("")}</div><button class="secondary" id="tic-reset">Neues Spiel</button></section>`);
  addBack();
  document.querySelectorAll("[data-cell]").forEach(b=>b.addEventListener("click",()=> {
    const i=Number(b.dataset.cell); if(ticBoard[i] || ticWinner(ticBoard)) return;
    ticBoard[i]=ticTurn; ticTurn=ticTurn==="X"?"O":"X"; renderTic(); broadcast({type:"tic",board:ticBoard,turn:ticTurn});
  }));
  document.querySelector("#tic-reset").addEventListener("click",()=>{ticBoard=Array(9).fill("");ticTurn="X";renderTic();broadcast({type:"tic",board:ticBoard,turn:ticTurn});});
}
function ticWinner(b) {
  for(const [a,c,d] of [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]) if(b[a]&&b[a]===b[c]&&b[a]===b[d]) return b[a];
  return b.every(Boolean)?"draw":null;
}
function renderConnect() {
  const win = connectWinner(connectBoard);
  shell(`${gameHeader("🔴 Vier gewinnt","Klickt auf eine Spalte, um einen Stein fallen zu lassen.")}<section class="simple-game"><div class="turn">${win ? `${win} hat gewonnen!` : `Am Zug: ${connectTurn}`}</div><div class="connect-board">${connectBoard.map((row,r)=>row.map((v,c)=>`<button class="connect-cell" data-col="${c}">${v||""}</button>`).join("")).join("")}</div><button class="secondary" id="connect-reset">Neues Spiel</button></section>`);
  addBack();
  document.querySelectorAll("[data-col]").forEach(b=>b.addEventListener("click",()=> {
    if(win) return; const c=Number(b.dataset.col);
    for(let r=5;r>=0;r--) if(!connectBoard[r][c]) {connectBoard[r][c]=connectTurn;connectTurn=connectTurn==="🔴"?"🟡":"🔴";renderConnect();broadcast({type:"connect",board:connectBoard,turn:connectTurn});break;}
  }));
  document.querySelector("#connect-reset").addEventListener("click",()=>{connectBoard=Array.from({length:6},()=>Array(7).fill(""));connectTurn="🔴";renderConnect();broadcast({type:"connect",board:connectBoard,turn:connectTurn});});
}
function connectWinner(b) {
  for(let r=0;r<6;r++) for(let c=0;c<7;c++) if(b[r][c]) {
    const p=b[r][c];
    for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      let ok=true; for(let k=1;k<4;k++){const rr=r+dr*k,cc=c+dc*k;if(rr<0||rr>=6||cc<0||cc>=7||b[rr][cc]!==p){ok=false;break;}}
      if(ok)return p;
    }
  }
  return null;
}
function applyRemoteState(s) {
  if (!s || !["chess","tic","connect"].includes(s.type)) return;
  if (s.type !== activeGame) {
    activeGame = s.type;
    if (s.type === "chess") renderChess();
    if (s.type === "tic") renderTic();
    if (s.type === "connect") renderConnect();
  }
  if(s.type==="chess" && s.fen) { try { chess.load(s.fen); selectedSquare=null; renderChess(); } catch {} }
  if(s.type==="tic" && Array.isArray(s.board)) {ticBoard=s.board;ticTurn=s.turn;renderTic();}
  if(s.type==="connect" && Array.isArray(s.board)) {connectBoard=s.board;connectTurn=s.turn;renderConnect();}
}

async function boot() {
  try {
    if (window.location.hostname !== "localhost" && CLIENT_ID) {
      const sdk = new DiscordSDK(CLIENT_ID);
      await sdk.ready();
      discordContext = true;
      roomId = sdk.channelId || sdk.instanceId || "discord-activity";
    }
  } catch (err) {
    console.warn("Discord SDK nicht verbunden; starte Testmodus.", err);
  }
  connectSocket();
  menu();
}
boot();
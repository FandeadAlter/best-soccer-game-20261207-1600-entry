// Canvas rendering: a floodlit night stadium, striped pitch with full
// markings, two netted goals, animated players, a ball that rises on a
// shot, reacting crowd, scoreboard and clock, and every overlay screen.

import { VIEW, PITCH, GOAL, TEAMS, DIFFICULTY, clamp, formatClock } from "./config.js";

export function titleButtons() {
  return [
    { id: "start", x: 490, y: 452, w: 300, h: 58, label: "KICK OFF" },
    { id: "diff:casual", x: 370, y: 528, w: 160, h: 42, label: "Casual" },
    { id: "diff:pro", x: 560, y: 528, w: 160, h: 42, label: "Pro" },
    { id: "diff:legend", x: 750, y: 528, w: 160, h: 42, label: "Legend" },
  ];
}
export function pauseButtons() {
  return [
    { id: "resume", x: 490, y: 380, w: 300, h: 54, label: "RESUME" },
    { id: "restart", x: 490, y: 450, w: 300, h: 54, label: "RESTART MATCH" },
  ];
}
export function endButtons() {
  return [{ id: "again", x: 490, y: 520, w: 300, h: 56, label: "PLAY AGAIN" }];
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const CROWD_COLOURS = ["#f4d35e", "#ee964b", "#90e0c8", "#f7ede2", "#ff8fa3", "#8ecae6"];
function drawCrowd(ctx, match, y0, rows) {
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < 118; i++) {
      const n = row * 131 + i * 7 + y0;
      const x = 14 + i * 10.7 + hash(n) * 5;
      const bounce = Math.abs(Math.sin(match.animT * (2 + match.crowdExcite * 7) + hash(n + 9) * 6.28))
        * (1.5 + match.crowdExcite * 7);
      const y = y0 + row * 13 - bounce;
      ctx.fillStyle = CROWD_COLOURS[Math.floor(hash(n + 3) * CROWD_COLOURS.length)];
      ctx.globalAlpha = 0.55 + hash(n + 5) * 0.45;
      ctx.beginPath();
      ctx.arc(x, y, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? "#177245" : "#1b7f4d";
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Floodlight sheen.
  const sheen = ctx.createRadialGradient(640, 386, 120, 640, 386, 760);
  sheen.addColorStop(0, "rgba(255,255,220,0.14)");
  sheen.addColorStop(1, "rgba(0,20,10,0.22)");
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(640, PITCH.y);
  ctx.lineTo(640, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(640, 386, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(640, 386, 5, 0, Math.PI * 2); ctx.fill();

  for (const side of [0, 1]) {
    const edge = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    // Penalty box and six-yard box.
    ctx.strokeRect(Math.min(edge, edge + dir * 168), 386 - 150, 168, 300);
    ctx.strokeRect(Math.min(edge, edge + dir * 66), 386 - 84, 66, 168);
    ctx.beginPath();
    ctx.arc(edge + dir * 118, 386, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(edge + dir * 118, 386, 62,
      dir > 0 ? -0.93 : Math.PI - 0.93, dir > 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    drawGoal(ctx, side);
  }
  // Corner arcs and flags.
  for (const [cx, cy] of [[PITCH.x, PITCH.y], [PITCH.x + PITCH.w, PITCH.y],
    [PITCH.x, PITCH.y + PITCH.h], [PITCH.x + PITCH.w, PITCH.y + PITCH.h]]) {
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + (cy < 386 ? -16 : 16));
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.moveTo(cx, cy + (cy < 386 ? -16 : 16));
    ctx.lineTo(cx + (cx < 640 ? 13 : -13), cy + (cy < 386 ? -11 : 11));
    ctx.lineTo(cx, cy + (cy < 386 ? -6 : 6));
    ctx.fill();
  }
  // Glowing rebound boards just outside the lines.
  ctx.strokeStyle = "rgba(64,224,255,0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(PITCH.x - 7, PITCH.y - 7, PITCH.w + 14, PITCH.h + 14);
}

function drawGoal(ctx, side) {
  const edge = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const dir = side === 0 ? -1 : 1;
  const gx = Math.min(edge, edge + dir * GOAL.depth);
  ctx.fillStyle = "rgba(240,250,255,0.20)";
  ctx.fillRect(gx, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + (GOAL.depth / 4) * i, GOAL.mouthTop);
    ctx.lineTo(gx + (GOAL.depth / 4) * i, GOAL.mouthBottom);
    ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const y = GOAL.mouthTop + ((GOAL.mouthBottom - GOAL.mouthTop) / 7) * i;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + GOAL.depth, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.strokeRect(gx, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
}

function drawPlayer(ctx, match, p) {
  const team = TEAMS[p.team];
  const kit = p.role === "GK" ? team.keeper : team.kit;
  const kitDark = p.role === "GK" ? team.kitDark : team.kitDark;
  const speed = Math.hypot(p.vx, p.vy);
  const stride = Math.sin(p.runPhase) * clamp(speed / 220, 0, 1.2) * 9;
  const lean = p.dive > 0 ? (p.y < 386 ? -0.7 : 0.7) : 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath();
  ctx.ellipse(3, 15, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (match.active === p && match.state === "play") {
    ctx.strokeStyle = "#ffe95e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 13, 21, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffe95e";
    ctx.beginPath();
    ctx.moveTo(-7, -34); ctx.lineTo(7, -34); ctx.lineTo(0, -24);
    ctx.fill();
  }
  ctx.rotate(lean);
  // Legs and boots, swinging with the run cycle.
  ctx.strokeStyle = "#20242c";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-5, 8); ctx.lineTo(-6 + stride, 18);
  ctx.moveTo(5, 8); ctx.lineTo(6 - stride, 18);
  ctx.stroke();
  // Shorts and shirt.
  ctx.fillStyle = kitDark;
  roundRect(ctx, -11, 2, 22, 11, 4); ctx.fill();
  ctx.fillStyle = kit;
  ctx.beginPath(); ctx.arc(0, -4, 14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-13, -8); ctx.lineTo(13, -8);
  ctx.stroke();
  // Arms.
  ctx.strokeStyle = kit;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-12, -6); ctx.lineTo(-17, 3 - stride * 0.5);
  ctx.moveTo(12, -6); ctx.lineTo(17, 3 + stride * 0.5);
  ctx.stroke();
  // Head, shaded toward the facing direction.
  ctx.fillStyle = "#f2c49b";
  ctx.beginPath();
  ctx.arc(p.faceX * 3, -17 + p.faceY * 2, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2118";
  ctx.beginPath();
  ctx.arc(p.faceX * 3, -19.5 + p.faceY * 2, 7, Math.PI, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = team.trim;
  ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(p.index + 1), 0, 1);
  ctx.restore();

  if (match.active === p && match.state === "play") {
    // Stamina bar under your player.
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(p.x - 20, p.y + 24, 40, 5);
    ctx.fillStyle = p.stamina > 0.3 ? "#7CFC9A" : "#ffb347";
    ctx.fillRect(p.x - 20, p.y + 24, 40 * p.stamina, 5);
  }
}

function drawBall(ctx, match) {
  const b = match.ball;
  const lift = b.z;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(b.x + lift * 0.22, b.y + 9, 10 + lift * 0.03, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 9.5 + lift * 0.045;
  const cy = b.y - lift * 0.55;
  const grad = ctx.createRadialGradient(b.x - 3, cy - 4, 2, b.x, cy, r + 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#c9d4dc");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(b.x, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(30,40,50,0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#22303c";
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58, r * 0.20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, cy, r * 0.24, 0, Math.PI * 2); ctx.fill();
}

function drawHud(ctx, match) {
  // Scoreboard pill, centred and big enough to read at a glance.
  ctx.fillStyle = "rgba(5,18,30,0.88)";
  roundRect(ctx, 418, 12, 444, 58, 14); ctx.fill();
  ctx.strokeStyle = "rgba(124,252,154,0.65)";
  ctx.lineWidth = 2;
  roundRect(ctx, 418, 12, 444, 58, 14); ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText("LANTERNS", 502, 34);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText("COMETS", 778, 34);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px 'Trebuchet MS', sans-serif";
  ctx.fillText(match.score[0] + "  –  " + match.score[1], 640, 60);
  ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#bfe9ff";
  ctx.fillText("LAN", 502, 58);
  ctx.fillText("COM", 778, 58);

  // Match clock pill.
  ctx.fillStyle = "rgba(5,18,30,0.88)";
  roundRect(ctx, 884, 12, 168, 58, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,63,0.7)";
  roundRect(ctx, 884, 12, 168, 58, 14); ctx.stroke();
  ctx.fillStyle = "#ffd23f";
  ctx.font = "bold 30px 'Trebuchet MS', monospace";
  ctx.fillText(formatClock(match.clock), 968, 50);
  ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#bfe9ff";
  ctx.fillText("OF " + formatClock(match.matchSeconds), 968, 65);

  // Title and difficulty, top left.
  ctx.textAlign = "left";
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 24px 'Trebuchet MS', sans-serif";
  ctx.fillText("LANTERN LEAGUE", 26, 42);
  ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#9fd8c9";
  ctx.fillText(DIFFICULTY[match.difficulty].label + "  ·  5 v 5  ·  boards keep it live", 26, 63);

  // Controls strip along the bottom stand.
  ctx.textAlign = "center";
  ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "rgba(234,246,255,0.92)";
  ctx.fillText(
    "WASD / arrows move   ·   Shift sprint   ·   Space pass / tackle   ·   hold mouse or K to shoot   ·   Q switch   ·   P pause",
    640, 706);
}

function drawButton(ctx, b, highlighted) {
  ctx.fillStyle = highlighted ? "#12c2a0" : "rgba(10,40,56,0.92)";
  roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
  ctx.strokeStyle = highlighted ? "#eafff8" : "rgba(159,216,201,0.8)";
  ctx.lineWidth = 2;
  roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
  ctx.fillStyle = highlighted ? "#04382c" : "#eaf6ff";
  ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 7);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(4,20,32,0.82)";
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = "rgba(124,252,154,0.55)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 20); ctx.stroke();
}

function drawOverlays(ctx, match, mouse) {
  ctx.textAlign = "center";
  if (match.state === "title") {
    panel(ctx, 300, 168, 680, 424);
    ctx.fillStyle = "#ffe95e";
    ctx.font = "bold 56px 'Trebuchet MS', sans-serif";
    ctx.fillText("LANTERN LEAGUE", 640, 238);
    ctx.fillStyle = "#eaf6ff";
    ctx.font = "20px 'Trebuchet MS', sans-serif";
    ctx.fillText("One 90-second match. Your teal Lanterns attack the right goal.", 640, 276);
    ctx.font = "17px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#bfe9ff";
    ctx.fillText("Pass to shape the move, sprint on stamina, charge a rising shot,", 640, 310);
    ctx.fillText("press the Comets when they have it — the boards keep the ball live.", 640, 334);
    ctx.fillText("Space passes or tackles · hold mouse / K to shoot · Q switches player", 640, 372);
    ctx.fillText("Right-click plays a through ball toward the mouse.", 640, 398);
    for (const b of titleButtons()) {
      const hot = b.id === "start" ||
        b.id === "diff:" + match.difficulty ||
        (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
      drawButton(ctx, b, hot);
    }
  }
  if (match.state === "goal") {
    ctx.save();
    ctx.translate(640, 330);
    ctx.rotate(-0.03);
    ctx.font = "bold 104px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 14;
    ctx.strokeStyle = "rgba(4,32,24,0.85)";
    ctx.strokeText(match.banner, 0, 0);
    ctx.fillStyle = match.bannerTeam === 0 ? "#7CFC9A" : "#ff9d9d";
    ctx.fillText(match.banner, 0, 0);
    ctx.font = "bold 30px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(match.bannerSub, 0, 48);
    ctx.restore();
  }
  if (match.state === "paused") {
    panel(ctx, 420, 238, 440, 300);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px 'Trebuchet MS', sans-serif";
    ctx.fillText("PAUSED", 640, 318);
    ctx.font = "17px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#bfe9ff";
    ctx.fillText("Lanterns " + match.score[0] + " – " + match.score[1] +
      " Comets · " + formatClock(match.clock), 640, 350);
    for (const b of pauseButtons()) drawButton(ctx, b, b.id === "resume");
  }
  if (match.state === "fulltime") {
    panel(ctx, 340, 176, 600, 424);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "bold 30px 'Trebuchet MS', sans-serif";
    ctx.fillText("FULL TIME", 640, 230);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 58px 'Trebuchet MS', sans-serif";
    const verdict = match.score[0] > match.score[1] ? "LANTERNS WIN!"
      : match.score[0] < match.score[1] ? "COMETS WIN" : "A DRAW";
    ctx.fillText(verdict, 640, 292);
    ctx.font = "bold 44px 'Trebuchet MS', sans-serif";
    ctx.fillText("LAN " + match.score[0] + " – " + match.score[1] + " COM", 640, 350);
    const poss = match.stats.possession;
    const total = Math.max(1, poss[0] + poss[1]);
    ctx.font = "19px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#bfe9ff";
    ctx.fillText("Shots  " + match.stats.shots[0] + " – " + match.stats.shots[1] +
      "      Passes  " + match.stats.passes[0] + " – " + match.stats.passes[1], 640, 402);
    ctx.fillText("Possession  " + Math.round((poss[0] / total) * 100) + "% – " +
      Math.round((poss[1] / total) * 100) + "%", 640, 434);
    ctx.fillText("Press Enter or click to play the return match.", 640, 472);
    for (const b of endButtons()) drawButton(ctx, b, true);
  }
}

export function draw(ctx, match, mouse) {
  ctx.fillStyle = "#07131f";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawCrowd(ctx, match, 84, 3);
  drawCrowd(ctx, match, 664, 2);
  // Floodlight glows in the corners.
  for (const [fx, fy] of [[40, 96], [1240, 96], [40, 676], [1240, 676]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
    glow.addColorStop(0, "rgba(255,246,200,0.35)");
    glow.addColorStop(1, "rgba(255,246,200,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 190, fy - 190, 380, 380);
  }
  drawPitch(ctx);

  // Aim guide while you carry the ball.
  const ball = match.ball;
  if (match.state === "play" && ball.owner && ball.owner.team === 0) {
    ctx.strokeStyle = match.charging ? "rgba(255,233,94,0.95)" : "rgba(255,255,255,0.35)";
    ctx.lineWidth = match.charging ? 4 : 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(mouse.x, mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,233,94,0.9)";
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2); ctx.stroke();
  }

  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, match, p);
  drawBall(ctx, match);

  // Confetti and dust.
  for (const pt of match.particles) {
    ctx.globalAlpha = clamp(1 - pt.age / pt.life, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.7);
  }
  ctx.globalAlpha = 1;

  // Shot power meter above your player.
  if (match.charging && match.active) {
    const p = match.active;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    roundRect(ctx, p.x - 34, p.y - 52, 68, 10, 5); ctx.fill();
    ctx.fillStyle = match.charge < 0.7 ? "#7CFC9A" : "#ff5d5d";
    roundRect(ctx, p.x - 32, p.y - 50, 64 * match.charge, 6, 3); ctx.fill();
  }

  drawHud(ctx, match);

  if (match.messageTimer > 0 && match.state === "play") {
    ctx.font = "bold 19px 'Trebuchet MS', sans-serif";
    const w = ctx.measureText(match.message).width + 36;
    ctx.fillStyle = "rgba(5,18,30,0.82)";
    roundRect(ctx, 640 - w / 2, 612, w, 36, 10); ctx.fill();
    ctx.fillStyle = "#eaf6ff";
    ctx.textAlign = "center";
    ctx.fillText(match.message, 640, 636);
  }
  drawOverlays(ctx, match, mouse);
}

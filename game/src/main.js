// Lantern League match loop: your controls (move, sprint on stamina, pass,
// charged rising shot, through ball, tackle, switch), the state machine
// from title to full time, and fixed scenes for the entry screenshots.

import { PITCH, clamp, dist } from "./config.js";
import { createMatch, resetKickoff, startMatch, say, burst, stepParticles, reseed } from "./world.js";
import { integrate, kickBall, attemptTackle, stepBall, separatePlayers, stepTimers } from "./physics.js";
import { opponentControl, teammateControl, passTo } from "./ai.js";
import { draw, titleButtons, pauseButtons, endButtons } from "./render.js";
import { installInput, moveVector, sprintHeld, drainPresses, presses, mouse } from "./input.js";
import * as input from "./input.js";
import { ensureAudio, whistle, kickSound, postSound, saveSound, crowdRoar, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("pitch");
const ctx = canvas.getContext("2d");
const match = createMatch("pro");
match.animT = 0;
match.bannerTeam = 0;
resetKickoff(match, 0);
match.state = "title";

let suppressCharge = false;

function hitButton(buttons) {
  for (const b of buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w &&
        mouse.y >= b.y && mouse.y <= b.y + b.h) return b.id;
  }
  return null;
}

function beginMatch() {
  ensureAudio();
  startMatch(match);
  suppressCharge = true;
  whistle(1);
}

installInput(canvas, (kind, button) => {
  ensureAudio();
  if (kind !== "down") return;
  if (button === 2) { presses.push("ThroughBall"); return; }
  if (button !== 0) return;
  if (match.state === "title") {
    const id = hitButton(titleButtons());
    if (id === "start") beginMatch();
    else if (id && id.startsWith("diff:")) match.difficulty = id.slice(5);
  } else if (match.state === "paused") {
    const id = hitButton(pauseButtons());
    if (id === "resume") match.state = "play";
    else if (id === "restart") beginMatch();
  } else if (match.state === "fulltime") {
    if (hitButton(endButtons()) === "again") beginMatch();
  }
});

function switchPlayer() {
  const ball = match.ball;
  const mates = match.players
    .filter((p) => p.team === 0 && p.role !== "GK" && p !== match.active)
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (mates[0]) match.active = mates[0];
}

function bestPassTarget(carrier) {
  const move = moveVector();
  const dir = (move.x || move.y) ? move
    : (() => {
        const d = dist(carrier.x, carrier.y, mouse.x, mouse.y) || 1;
        return { x: (mouse.x - carrier.x) / d, y: (mouse.y - carrier.y) / d };
      })();
  let best = null, bestScore = -1e9;
  for (const mate of match.players) {
    if (mate.team !== 0 || mate === carrier || mate.role === "GK") continue;
    const d = dist(carrier.x, carrier.y, mate.x, mate.y);
    const align = ((mate.x - carrier.x) * dir.x + (mate.y - carrier.y) * dir.y) / (d || 1);
    const score = align * 320 - d * 0.35 + (mate.x - carrier.x) * 0.22;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function handlePresses() {
  for (const code of drainPresses()) {
    ensureAudio();
    if (code === "KeyM") { setMuted(!isMuted()); continue; }
    if (match.state === "title") {
      if (code === "Enter" || code === "Space") beginMatch();
      continue;
    }
    if (match.state === "fulltime") {
      if (code === "Enter" || code === "KeyR") beginMatch();
      continue;
    }
    if (match.state === "paused") {
      if (code === "KeyP" || code === "Escape" || code === "Enter") match.state = "play";
      else if (code === "KeyR") beginMatch();
      continue;
    }
    if (match.state !== "play") continue;
    if (code === "KeyP" || code === "Escape") { match.state = "paused"; continue; }
    if (code === "KeyR") { beginMatch(); continue; }
    if (code === "KeyQ" || code === "Tab") { switchPlayer(); continue; }
    const ball = match.ball;
    if (code === "Space" || code === "KeyJ") {
      if (ball.owner && ball.owner.team === 0 && ball.owner.role !== "GK") {
        const target = bestPassTarget(ball.owner);
        if (target) { passTo(match, ball.owner, target); kickSound(0.35); }
      } else if (ball.owner && ball.owner.team === 1) {
        if (attemptTackle(match, match.active)) kickSound(0.5);
      } else if (!ball.owner) {
        switchPlayer();
      }
    }
    if ((code === "KeyL" || code === "ThroughBall") &&
        ball.owner && ball.owner.team === 0 && ball.owner.role !== "GK") {
      const carrier = ball.owner;
      const d = dist(carrier.x, carrier.y, mouse.x, mouse.y);
      const angle = Math.atan2(mouse.y - carrier.y, mouse.x - carrier.x);
      kickBall(match, carrier, angle, clamp(d * 1.7, 300, 720), d > 300 ? 110 : 0);
      match.stats.passes[0]++;
      kickSound(0.45);
    }
  }
}

function controlActive(dt) {
  const p = match.active;
  const ball = match.ball;
  const move = moveVector();
  const carrier = ball.owner === p;
  const wantSprint = sprintHeld() && p.stamina > 0.02 && (move.x || move.y);
  p.sprinting = wantSprint;
  const speed = 236 * p.pace * (wantSprint ? 1.34 : 1) * (carrier ? 0.97 : 1);
  p.vx = move.x * speed;
  p.vy = move.y * speed;
  if (move.x || move.y) { p.faceX = move.x; p.faceY = move.y; }
  if (match.charging && carrier) {
    const d = dist(p.x, p.y, mouse.x, mouse.y) || 1;
    p.faceX = (mouse.x - p.x) / d;
    p.faceY = (mouse.y - p.y) / d;
  }
  integrate(p, dt);
}

function updateCharge(dt) {
  const ball = match.ball;
  if (!input.chargeHeld) suppressCharge = false;
  const canShoot = match.state === "play" && ball.owner &&
    ball.owner.team === 0 && ball.owner.role !== "GK" && !suppressCharge;
  if (input.chargeHeld && canShoot) {
    match.charging = true;
    match.charge = clamp(match.charge + dt / 0.85, 0, 1);
    match.active = ball.owner;
  } else if (match.charging) {
    if (canShoot || (ball.owner && ball.owner.team === 0)) {
      const shooter = ball.owner;
      const angle = Math.atan2(mouse.y - shooter.y, mouse.x - shooter.x);
      const power = 440 + match.charge * 440;
      kickBall(match, shooter, angle, power, 36 + match.charge * 200);
      match.stats.shots[0]++;
      kickSound(0.4 + match.charge * 0.6);
      say(match, match.charge > 0.75 ? "A rising drive!" : "Shot away!");
    }
    match.charging = false;
    match.charge = 0;
  }
}

function onGoal(team) {
  match.score[team]++;
  match.state = "goal";
  match.stateTimer = 2.4;
  match.banner = "GOAL!";
  match.bannerTeam = team;
  match.bannerSub = (team === 0 ? "Lanterns" : "Comets") + "  " +
    match.score[0] + " – " + match.score[1] + "  " +
    (team === 0 ? "Comets" : "Lanterns");
  match.crowdExcite = 1;
  match.charging = false;
  match.charge = 0;
  const gx = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  burst(match, gx, match.ball.y,
    team === 0 ? ["#12c2a0", "#ffe95e", "#ffffff", "#7CFC9A"]
               : ["#ff5d5d", "#ffd23f", "#ffffff", "#ff9d9d"], 90, 320);
  crowdRoar(team === 0);
  whistle(1);
}

function finishMatch() {
  match.state = "fulltime";
  match.clock = match.matchSeconds;
  match.crowdExcite = 0.8;
  whistle(3);
  crowdRoar(match.score[0] >= match.score[1]);
}

function updatePlay(dt) {
  match.clock += dt;
  controlActive(dt);
  for (const p of match.players) {
    if (p.team === 1) opponentControl(match, p, dt);
    else if (p !== match.active) teammateControl(match, p, dt);
  }
  separatePlayers(match);
  const events = [];
  stepBall(match, dt, events);
  stepTimers(match, dt);
  updateCharge(dt);
  for (const ev of events) {
    if (ev.type === "goal") onGoal(ev.team);
    else if (ev.type === "post") { postSound(); say(match, "Off the post!"); crowdRoar(false); }
    else if (ev.type === "save") {
      saveSound();
      say(match, ev.team === 1 ? "Saved by the Comets keeper!" : "Your keeper keeps it out!");
      crowdRoar(false);
    } else if (ev.type === "block") say(match, "Blocked!");
  }
  if (match.state === "play" && match.clock >= match.matchSeconds) finishMatch();
}

function update(dt) {
  handlePresses();
  if (match.shotFreeze) return;
  match.animT += dt;
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.35);
  match.messageTimer = Math.max(0, match.messageTimer - dt);
  stepParticles(match, dt);
  if (match.state === "play") updatePlay(dt);
  else if (match.state === "goal") {
    const events = [];
    stepBall(match, dt, events);
    stepTimers(match, dt);
    match.stateTimer -= dt;
    if (match.stateTimer <= 0) {
      if (match.clock >= match.matchSeconds) finishMatch();
      else {
        resetKickoff(match, match.bannerTeam === 0 ? 1 : 0);
        match.state = "play";
        say(match, "Kickoff again — " +
          (match.bannerTeam === 0 ? "Comets" : "Lanterns") + " ball.");
        whistle(1);
      }
    }
  }
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.033);
  last = now;
  update(dt);
  draw(ctx, match, mouse);
  requestAnimationFrame(frame);
}

// Fixed, honest scenes of the game's own code for the entry screenshots:
// the same renderer and state the player sees, posed mid-match.
function place(team, index, x, y, faceX, faceY) {
  const p = match.players[team * 5 + index];
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  p.faceX = faceX; p.faceY = faceY;
  return p;
}

function shotScene(n) {
  reseed(20261208);
  match.shotFreeze = true;
  match.animT = 2.35;
  match.score = [2, 1];
  match.stats = { shots: [6, 4], passes: [17, 13], possession: [27, 20] };
  match.crowdExcite = 0.25;
  // A shared spread of both teams, adjusted per scene below.
  place(0, 0, 112, 386, 1, 0);
  place(0, 1, 470, 238, 1, 0.2);
  place(0, 2, 500, 548, 1, -0.2);
  place(0, 3, 742, 402, 1, -0.15);
  place(0, 4, 938, 292, 1, 0.25);
  place(1, 0, 1168, 362, -1, 0.1);
  place(1, 1, 986, 478, -1, -0.2);
  place(1, 2, 896, 238, -1, 0.3);
  place(1, 3, 836, 528, -1, -0.3);
  place(1, 4, 428, 338, -1, 0.15);
  const ball = match.ball;
  ball.owner = null; ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;

  if (n === 1) {
    match.state = "play";
    match.clock = 47;
    const carrier = match.players[3];
    ball.owner = carrier;
    ball.x = carrier.x + 21; ball.y = carrier.y - 3;
    match.active = carrier;
    match.charging = true;
    match.charge = 0.55;
    mouse.x = 1186; mouse.y = 356;
    say(match, "Shape the move — pass, then shoot!");
  } else if (n === 2) {
    match.state = "play";
    match.clock = 65;
    place(0, 4, 918, 392, 1, -0.35);
    match.active = match.players[4];
    match.players[5].dive = 0.5;
    ball.x = 1024; ball.y = 332; ball.z = 58; ball.spin = 2.2;
    mouse.x = 1186; mouse.y = 350;
    say(match, "The shot rises toward the far corner!");
  } else if (n === 3) {
    match.state = "goal";
    match.clock = 72;
    match.score = [3, 1];
    match.banner = "GOAL!";
    match.bannerTeam = 0;
    match.bannerSub = "Lanterns  3 – 1  Comets";
    match.crowdExcite = 1;
    ball.x = 1224; ball.y = 392; ball.z = 12;
    burst(match, 1204, 386, ["#12c2a0", "#ffe95e", "#ffffff", "#7CFC9A"], 110, 340);
    for (const pt of match.particles) { pt.age = 0.35; pt.x += pt.vx * 0.35; pt.y += pt.vy * 0.35; }
  } else if (n === 4) {
    match.state = "fulltime";
    match.clock = 90;
    match.score = [3, 1];
    match.stats = { shots: [7, 5], passes: [19, 14], possession: [47, 43] };
    ball.x = 640; ball.y = 386;
    place(0, 3, 612, 386, 1, 0);
    place(1, 3, 700, 420, -1, 0);
  }
}

const shotParam = new URLSearchParams(location.search).get("shot");
if (shotParam) shotScene(Number(shotParam));

// Small hook so headless play-tests can read the match without guessing.
window.__lantern = {
  match,
  start: beginMatch,
  summary() {
    return {
      state: match.state, score: [...match.score],
      clock: Math.round(match.clock * 10) / 10,
      ballOwner: match.ball.owner
        ? match.ball.owner.team + ":" + match.ball.owner.role : null,
      shots: [...match.stats.shots], passes: [...match.stats.passes],
    };
  },
};

requestAnimationFrame(frame);

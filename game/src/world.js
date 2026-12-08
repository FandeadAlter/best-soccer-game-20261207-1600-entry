// Match state: players, ball, score, clock, particles and kickoff resets.
// States: "title", "play", "goal" (celebration), "paused", "fulltime".

import { PITCH, MATCH_SECONDS, TEAMS, homeSpot } from "./config.js";

let seed = 1234567;
export function reseed(value) { seed = value >>> 0 || 1; }
export function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

export function makePlayer(teamId, index) {
  const home = homeSpot(teamId, index);
  return {
    team: teamId, index, role: home.role, pace: home.pace,
    homeX: home.x, homeY: home.y,
    x: home.x, y: home.y, vx: 0, vy: 0,
    faceX: TEAMS[teamId].attackDir, faceY: 0,
    stamina: 1, tackleCd: 0, kickCd: 0, decideCd: rand() * 0.4,
    runPhase: rand() * Math.PI * 2, dive: 0,
  };
}

export function createMatch(difficulty) {
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 5; i++) players.push(makePlayer(team, i));
  }
  return {
    state: "title",
    difficulty,
    players,
    ball: { x: 640, y: 386, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null, spin: 0 },
    score: [0, 0],
    clock: 0,
    matchSeconds: MATCH_SECONDS,
    active: players[3], // your midfielder starts under your control
    charge: 0,
    charging: false,
    banner: "",
    bannerSub: "",
    stateTimer: 0,
    kickoffTeam: 0,
    message: "",
    messageTimer: 0,
    stats: { shots: [0, 0], passes: [0, 0], possession: [0, 0] },
    particles: [],
    crowdExcite: 0,
    possessionShield: 0,
    shotFreeze: false,
  };
}

export function resetKickoff(match, concedingTeam) {
  for (const p of match.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
    p.faceX = TEAMS[p.team].attackDir; p.faceY = 0;
    p.tackleCd = 0; p.kickCd = 0.25; p.dive = 0;
  }
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  // The team that conceded restarts with the ball at the centre spot.
  const taker = match.players[concedingTeam * 5 + 3];
  taker.x = ball.x - TEAMS[concedingTeam].attackDir * 26;
  taker.y = ball.y;
  ball.owner = taker;
  ball.lastTouch = taker;
  match.active = match.players[3];
  match.charge = 0;
  match.charging = false;
}

export function startMatch(match) {
  match.score = [0, 0];
  match.clock = 0;
  match.stats = { shots: [0, 0], passes: [0, 0], possession: [0, 0] };
  match.particles = [];
  resetKickoff(match, 0);
  match.state = "play";
  match.banner = "";
  say(match, "Kickoff — Lanterns ball. Attack the right goal!");
}

export function say(match, text) {
  match.message = text;
  match.messageTimer = 3.2;
}

export function burst(match, x, y, colours, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const v = speed * (0.35 + rand() * 0.85);
    match.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.55,
      life: 0.9 + rand() * 1.1, age: 0,
      size: 2.5 + rand() * 4,
      colour: colours[Math.floor(rand() * colours.length)],
      gravity: 260,
    });
  }
}

export function dust(match, x, y, count) {
  for (let i = 0; i < count; i++) {
    match.particles.push({
      x: x + (rand() - 0.5) * 14, y: y + (rand() - 0.5) * 8,
      vx: (rand() - 0.5) * 60, vy: -18 - rand() * 30,
      life: 0.45 + rand() * 0.4, age: 0,
      size: 3 + rand() * 5, colour: "rgba(220,240,220,0.5)", gravity: -40,
    });
  }
}

export function stepParticles(match, dt) {
  for (const pt of match.particles) {
    pt.age += dt;
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  match.particles = match.particles.filter((pt) => pt.age < pt.life);
}

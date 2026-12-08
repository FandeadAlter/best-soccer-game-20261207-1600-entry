// Ball and body physics: dribbling, passes and shots that rise, rebound
// boards that keep the ball live, posts, keeper saves and goal detection.

import { PITCH, GOAL, PLAYER_RADIUS, BALL_RADIUS, clamp, dist } from "./config.js";
import { dust } from "./world.js";

export function steer(player, targetX, targetY, speed, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx *= 0.8; player.vy *= 0.8;
  } else {
    const arrive = clamp(d / 60, 0.25, 1);
    player.vx = (dx / d) * speed * arrive;
    player.vy = (dy / d) * speed * arrive;
    player.faceX = dx / d;
    player.faceY = dy / d;
  }
  integrate(player, dt);
}

export function integrate(player, dt) {
  player.x = clamp(player.x + player.vx * dt,
    PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
  player.y = clamp(player.y + player.vy * dt,
    PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
  const moving = Math.hypot(player.vx, player.vy);
  if (moving > 12) player.runPhase += dt * moving * 0.055;
}

export function kickBall(match, player, angle, power, lift) {
  const ball = match.ball;
  ball.owner = null;
  ball.lastTouch = player;
  ball.x = player.x + Math.cos(angle) * 20;
  ball.y = player.y + Math.sin(angle) * 20;
  ball.vx = Math.cos(angle) * power;
  ball.vy = Math.sin(angle) * power;
  ball.z = 0;
  ball.vz = lift;
  ball.spin = power * 0.02;
  player.kickCd = 0.35;
  dust(match, ball.x, ball.y + 6, 5);
}

export function attemptTackle(match, tackler) {
  const ball = match.ball;
  if (tackler.tackleCd > 0 || !ball.owner || ball.owner.team === tackler.team) {
    return false;
  }
  // A fresh receiver gets a beat to control the ball before a tackle lands.
  if (match.possessionShield > 0) return false;
  tackler.tackleCd = 1.3;
  const owner = ball.owner;
  const d = dist(tackler.x, tackler.y, owner.x, owner.y);
  tackler.faceX = (owner.x - tackler.x) / (d || 1);
  tackler.faceY = (owner.y - tackler.y) / (d || 1);
  if (d > 40) return false;
  // A lunge either pokes the ball loose or, cleanly timed, wins it outright.
  if (d < 27) {
    ball.owner = tackler;
    ball.lastTouch = tackler;
    owner.kickCd = 0.5;
    return true;
  }
  const a = Math.atan2(ball.y - tackler.y, ball.x - tackler.x);
  ball.owner = null;
  ball.vx = Math.cos(a) * 300;
  ball.vy = Math.sin(a) * 300;
  ball.lastTouch = tackler;
  owner.kickCd = 0.45;
  dust(match, ball.x, ball.y + 6, 7);
  return true;
}

function gainPossession(match, events) {
  const ball = match.ball;
  if (ball.owner || ball.z > 30) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let nearest = null;
  let nearestD = 1e9;
  for (const p of match.players) {
    if (p.kickCd > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < nearestD) { nearestD = d; nearest = p; }
  }
  if (!nearest || nearestD > PLAYER_RADIUS + BALL_RADIUS + 7) return;

  if (nearest.role === "GK" && speed > 240) {
    // Keeper parry: strong hands turn the shot wide and loose.
    const dir = nearest.team === 0 ? 1 : -1;
    ball.vx = dir * (190 + speed * 0.22);
    ball.vy = (ball.y < 386 ? -1 : 1) * (150 + speed * 0.18);
    ball.vz = 130;
    ball.lastTouch = nearest;
    nearest.kickCd = 0.6;
    nearest.dive = 0.55;
    events.push({ type: "save", team: nearest.team });
    return;
  }
  if (speed > 430) {
    // A driven ball ricochets off an outfield body instead of sticking.
    const a = Math.atan2(ball.y - nearest.y, ball.x - nearest.x);
    ball.vx = Math.cos(a) * speed * 0.42;
    ball.vy = Math.sin(a) * speed * 0.42;
    ball.lastTouch = nearest;
    nearest.kickCd = 0.4;
    events.push({ type: "block", team: nearest.team });
    return;
  }
  ball.owner = nearest;
  ball.lastTouch = nearest;
  match.possessionShield = 0.4;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  if (nearest.team === 0 && nearest.role !== "GK") match.active = nearest;
  events.push({ type: "gain", player: nearest });
}

export function stepBall(match, dt, events) {
  const ball = match.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.faceX * 21;
    ball.y = o.y + o.faceY * 21;
    ball.z = 0; ball.vz = 0;
    ball.spin += Math.hypot(o.vx, o.vy) * dt * 0.05;
    match.stats.possession[o.team] += dt;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= 620 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -140) { ball.vz = -ball.vz * 0.42; dust(match, ball.x, ball.y + 6, 4); }
    else ball.vz = 0;
  }
  const friction = ball.z > 2 ? 0.12 : 0.85;
  const damp = Math.max(0, 1 - friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.04;

  const inMouth = ball.y > GOAL.mouthTop + 4 && ball.y < GOAL.mouthBottom - 4;
  // Top and bottom boards rebound; the ball only leaves through a goal.
  if (ball.y < PITCH.y + BALL_RADIUS) {
    ball.y = PITCH.y + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.72;
    events.push({ type: "board" });
  }
  if (ball.y > PITCH.y + PITCH.h - BALL_RADIUS) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.72;
    events.push({ type: "board" });
  }
  const nearPost = Math.abs(ball.y - GOAL.mouthTop) < 15 ||
    Math.abs(ball.y - GOAL.mouthBottom) < 15;
  if (ball.x < PITCH.x + BALL_RADIUS && !inMouth) {
    ball.x = PITCH.x + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.72;
    events.push({ type: nearPost ? "post" : "board" });
  }
  if (ball.x > PITCH.x + PITCH.w - BALL_RADIUS && !inMouth) {
    ball.x = PITCH.x + PITCH.w - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.72;
    events.push({ type: nearPost ? "post" : "board" });
  }
  if (inMouth && ball.x < PITCH.x - 14) events.push({ type: "goal", team: 1 });
  if (inMouth && ball.x > PITCH.x + PITCH.w + 14) events.push({ type: "goal", team: 0 });
  // Netting catches a scored ball so it settles inside the goal.
  ball.x = clamp(ball.x, PITCH.x - GOAL.depth + 8, PITCH.x + PITCH.w + GOAL.depth - 8);
  gainPossession(match, events);
}

export function separatePlayers(match) {
  const ps = match.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
}

export function stepTimers(match, dt) {
  match.possessionShield = Math.max(0, (match.possessionShield || 0) - dt);
  for (const p of match.players) {
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.dive = Math.max(0, p.dive - dt);
    if (p.sprinting) p.stamina = clamp(p.stamina - dt * 0.30, 0, 1);
    else p.stamina = clamp(p.stamina + dt * 0.16, 0, 1);
    p.sprinting = false;
  }
}

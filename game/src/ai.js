// Team-mate support runs and the Comets' brain: pressing in pairs, holding
// a shape that shifts with the ball, dribbling, passing and shooting, plus
// goalkeepers who track the ball and distribute after a catch.

import { PITCH, GOAL, TEAMS, DIFFICULTY, clamp, dist } from "./config.js";
import { steer, kickBall, attemptTackle } from "./physics.js";
import { rand } from "./world.js";

const BASE_SPEED = 218;

function shiftedHome(match, p) {
  const ball = match.ball;
  const pull = p.role === "GK" ? 0.05 : 0.30;
  return {
    x: p.homeX + (ball.x - 640) * pull,
    y: p.homeY + (ball.y - 386) * pull * 0.7,
  };
}

export function passTo(match, passer, target) {
  const lead = 0.32;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const angle = Math.atan2(ty - passer.y, tx - passer.x);
  kickBall(match, passer, angle, clamp(d * 1.6, 280, 660), d > 330 ? 120 : 0);
  match.stats.passes[passer.team]++;
}

export function shootAt(match, shooter, powerScale) {
  const dir = TEAMS[shooter.team].attackDir;
  const goalX = dir > 0 ? PITCH.x + PITCH.w + 10 : PITCH.x - 10;
  const keeper = match.players[(1 - shooter.team) * 5];
  // Pick the corner away from the keeper, with a little human error.
  const corner = keeper.y < 386 ? GOAL.mouthBottom - 16 : GOAL.mouthTop + 16;
  const aimY = corner + (rand() - 0.5) * 34;
  const angle = Math.atan2(aimY - shooter.y, goalX - shooter.x);
  kickBall(match, shooter, angle, 640 * powerScale + rand() * 110, 80 + rand() * 120);
  match.stats.shots[shooter.team]++;
}

function nearestOpponent(match, p) {
  let best = null, bestD = 1e9;
  for (const q of match.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return { player: best, d: bestD };
}

export function keeperControl(match, p, dt) {
  const ball = match.ball;
  const diff = DIFFICULTY[match.difficulty];
  const lineX = p.team === 0 ? PITCH.x + 34 : PITCH.x + PITCH.w - 34;
  if (ball.owner === p) {
    p.decideCd -= dt;
    p.vx = 0; p.vy = 0;
    if (p.decideCd <= 0) {
      const mates = match.players.filter((q) => q.team === p.team && q.role !== "GK");
      passTo(match, p, mates[Math.floor(rand() * mates.length)]);
      p.decideCd = 0.9;
    }
    return;
  }
  p.decideCd = 0.9;
  // Come off the line a little when the ball is close, shade to its height.
  const closeness = clamp(1 - Math.abs(ball.x - lineX) / 520, 0, 1);
  const out = (p.team === 0 ? 1 : -1) * closeness * 46;
  const reach = p.team === 1 ? diff.keeperReach : 1;
  const targetY = clamp(386 + (ball.y - 386) * 0.72 * reach,
    GOAL.mouthTop - 26, GOAL.mouthBottom + 26);
  steer(p, lineX + out, targetY, BASE_SPEED * 1.12 * p.pace, dt);
}

function carrierBrain(match, p, dt) {
  const diff = DIFFICULTY[match.difficulty];
  const dir = TEAMS[p.team].attackDir;
  const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const threat = nearestOpponent(match, p);
  p.decideCd -= dt;

  const rangeToGoal = Math.abs(goalX - p.x);
  if (p.decideCd <= 0) {
    p.decideCd = 0.45 + rand() * 0.4;
    if (rangeToGoal < 330 && rand() < diff.aiShoot) {
      shootAt(match, p, 0.92 + rand() * 0.18);
      return;
    }
    if (threat.d < 92 && rand() < 0.72) {
      const mates = match.players.filter(
        (q) => q.team === p.team && q !== p && q.role !== "GK");
      mates.sort((a, b) =>
        (b.x * dir) - (a.x * dir));
      passTo(match, p, mates[Math.floor(rand() * Math.min(2, mates.length))]);
      return;
    }
  }
  // Dribble at goal, veering away from the nearest tackler.
  let tx = goalX;
  let ty = 386 + (p.y < 386 ? -46 : 46);
  if (threat.d < 130) {
    ty += (p.y < threat.player.y ? -120 : 120);
  }
  p.sprinting = rangeToGoal > 260 && p.stamina > 0.25;
  const speed = BASE_SPEED * p.pace * diff.aiPace * (p.sprinting ? 1.24 : 0.94);
  steer(p, tx, clamp(ty, PITCH.y + 40, PITCH.y + PITCH.h - 40), speed, dt);
}

export function opponentControl(match, p, dt) {
  const ball = match.ball;
  const diff = DIFFICULTY[match.difficulty];
  if (p.role === "GK") { keeperControl(match, p, dt); return; }
  if (ball.owner === p) { carrierBrain(match, p, dt); return; }

  const ours = ball.owner && ball.owner.team === 1;
  if (ours) {
    // Support the carrier: push up into passing lanes.
    const home = shiftedHome(match, p);
    steer(p, home.x - 90, home.y, BASE_SPEED * p.pace * diff.aiPace, dt);
    return;
  }
  // Defending or loose ball: the nearest pressers hunt, the rest hold shape.
  const mates = match.players
    .filter((q) => q.team === 1 && q.role !== "GK")
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const rank = mates.indexOf(p);
  if (rank < diff.aiPress) {
    const target = ball.owner || ball;
    p.sprinting = p.stamina > 0.2 && dist(p.x, p.y, ball.x, ball.y) > 120;
    const speed = BASE_SPEED * p.pace * diff.aiPace * (p.sprinting ? 1.17 : 1.02);
    steer(p, target.x, target.y, speed, dt);
    if (ball.owner && ball.owner.team === 0) attemptTackle(match, p);
  } else {
    const home = shiftedHome(match, p);
    steer(p, home.x + 40, home.y, BASE_SPEED * p.pace * diff.aiPace * 0.92, dt);
  }
}

export function teammateControl(match, p, dt) {
  const ball = match.ball;
  if (p.role === "GK") { keeperControl(match, p, dt); return; }
  if (ball.owner === p) {
    // You normally take over on reception; if not, lay it off safely.
    p.decideCd -= dt;
    steer(p, p.x + 120, p.y, BASE_SPEED * 0.8, dt);
    if (p.decideCd <= 0) {
      const mates = match.players.filter(
        (q) => q.team === 0 && q !== p && q.role !== "GK");
      passTo(match, p, mates[0]);
      p.decideCd = 0.8;
    }
    return;
  }
  const ours = ball.owner && ball.owner.team === 0;
  const home = shiftedHome(match, p);
  if (ours) {
    // Make a run ahead of the ball so a pass always has somewhere to go.
    const runX = clamp(home.x + 130, PITCH.x + 60, PITCH.x + PITCH.w - 60);
    steer(p, runX, home.y, BASE_SPEED * p.pace * 0.98, dt);
    return;
  }
  // One team-mate helps you press; the others drop goal-side.
  const helpers = match.players
    .filter((q) => q.team === 0 && q.role !== "GK" && q !== match.active)
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (helpers[0] === p && ball.owner && ball.owner.team === 1) {
    steer(p, ball.x, ball.y, BASE_SPEED * p.pace, dt);
    attemptTackle(match, p);
  } else if (!ball.owner && helpers[0] === p) {
    steer(p, ball.x, ball.y, BASE_SPEED * p.pace, dt);
  } else {
    steer(p, home.x - 30, home.y, BASE_SPEED * p.pace * 0.92, dt);
  }
}

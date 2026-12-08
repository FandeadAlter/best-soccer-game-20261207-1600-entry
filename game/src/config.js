// Lantern League tuning: pitch geometry, kits, formations and match length.
// The two invented clubs: the teal Lanterns (you, attacking right) and the
// coral Comets (the AI, attacking left).

export const VIEW = { w: 1280, h: 720 };
export const PITCH = { x: 76, y: 118, w: 1128, h: 536 };
export const GOAL = { mouthTop: 336, mouthBottom: 436, depth: 34 };
export const MATCH_SECONDS = 90;
export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 9;

export const TEAMS = [
  {
    id: 0, name: "Lanterns", short: "LAN", attackDir: 1,
    kit: "#12c2a0", kitDark: "#0a7d68", trim: "#eafff8", keeper: "#ffd23f",
  },
  {
    id: 1, name: "Comets", short: "COM", attackDir: -1,
    kit: "#ff5d5d", kitDark: "#c93a3a", trim: "#fff1e6", keeper: "#7c5cff",
  },
];

// Home spots as fractions of the pitch, written for a team defending the
// left goal; the right-hand team mirrors x. Role order: keeper, two backs,
// a midfielder, a striker.
export const FORMATION = [
  { role: "GK", fx: 0.035, fy: 0.50, pace: 0.92 },
  { role: "DF", fx: 0.20, fy: 0.24, pace: 0.98 },
  { role: "DF", fx: 0.20, fy: 0.76, pace: 0.98 },
  { role: "MF", fx: 0.38, fy: 0.50, pace: 1.04 },
  { role: "FW", fx: 0.46, fy: 0.38, pace: 1.10 },
];

export const DIFFICULTY = {
  casual: { label: "Casual", aiPace: 0.88, aiPress: 1, aiShoot: 0.55, keeperReach: 0.8 },
  pro: { label: "Pro", aiPace: 0.99, aiPress: 2, aiShoot: 0.8, keeperReach: 1.0 },
  legend: { label: "Legend", aiPace: 1.09, aiPress: 2, aiShoot: 1.0, keeperReach: 1.18 },
};

export function homeSpot(teamId, index) {
  const spot = FORMATION[index];
  const fx = teamId === 0 ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + spot.fy * PITCH.h,
    role: spot.role,
    pace: spot.pace,
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return mm + ":" + ss;
}

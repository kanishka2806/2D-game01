const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const levelEl = document.getElementById("level");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const speedEl = document.getElementById("speed");
const bridgeTimerEl = document.getElementById("bridgeTimer");
const levelTimerEl = document.getElementById("levelTimer");
const overlay = document.getElementById("overlay");
const overlayBadge = document.getElementById("overlayBadge");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const menuBtn = document.getElementById("menuBtn");
const overlayStats = document.getElementById("overlayStats");
const summaryLevel = document.getElementById("summaryLevel");
const summaryScore = document.getElementById("summaryScore");
const summaryBest = document.getElementById("summaryBest");

function updateMenuButtons() {
  overlay.classList.remove("overlay-win", "overlay-lose");

  if (state.mode === "menu") {
    overlayStats.classList.add("hidden");
    startBtn.textContent = "Start Race";
    startBtn.classList.remove("hidden");
    restartBtn.classList.add("hidden");
    nextLevelBtn.classList.add("hidden");
    menuBtn.classList.add("hidden");
  } else if (state.mode === "paused") {
    overlayStats.classList.add("hidden");
    startBtn.textContent = "Resume Race";
    startBtn.classList.remove("hidden");
    restartBtn.textContent = "Restart";
    restartBtn.classList.remove("hidden");
    nextLevelBtn.classList.add("hidden");
    menuBtn.classList.toggle("hidden", state.level === 1);
  } else if (state.mode === "won") {
    overlay.classList.add("overlay-win");
    overlayStats.classList.remove("hidden");
    startBtn.classList.add("hidden");
    restartBtn.textContent = state.level === 1 ? "Replay Level 1" : "Replay Level 2";
    restartBtn.classList.remove("hidden");
    if (state.level === 1) {
      nextLevelBtn.textContent = "Next Level (Level 2)";
      nextLevelBtn.classList.remove("hidden");
      menuBtn.classList.add("hidden");
    } else {
      nextLevelBtn.classList.add("hidden");
      menuBtn.textContent = "Back to Level 1";
      menuBtn.classList.remove("hidden");
    }
  } else if (state.mode === "lost") {
    overlay.classList.add("overlay-lose");
    overlayStats.classList.remove("hidden");
    startBtn.classList.add("hidden");
    restartBtn.textContent = state.level === 1 ? "Try Level 1 Again" : "Try Level 2 Again";
    restartBtn.classList.remove("hidden");
    nextLevelBtn.classList.add("hidden");
    menuBtn.textContent = "Back to Level 1";
    menuBtn.classList.toggle("hidden", state.level === 1);
  }
}

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const BRIDGE_WIDTH = 460;
const BRIDGE_X = (WIDTH - BRIDGE_WIDTH) / 2;
const LANE_COUNT = 3;
const LANE_WIDTH = BRIDGE_WIDTH / LANE_COUNT;

const BEST_KEY = "g0069_bridge_racer_best";
let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
bestEl.textContent = bestScore;

const keys = new Set();

const state = {
  level: 1,
  mode: "menu", // "menu" | "playing" | "paused" | "won" | "lost"
  running: false,
  gameOver: false,
  victory: false,
  score: 0,
  speed: 280,
  minSpeed: 180,
  maxSpeed: 620,
  distance: 0,
  trackLength: 0,
  spawnTimer: 0,
  waveOffset: 0,
  time: 0,
  levelTimeLeft: null,
  lastTime: 0,
  player: {
    x: WIDTH / 2 - 22,
    y: HEIGHT - 130,
    w: 44,
    h: 76,
    vx: 0,
    steerAccel: 1850,
    steerFriction: 9.5,
    maxSteerSpeed: 380,
    steerAngle: 0,
    airborne: false,
    jumpTimer: 0,
    jumpDuration: 0.72,
  },
  platforms: [],
  gaps: [],
  obstacles: [],
  coins: [],
  feedback: null, // { text, color, timer, duration }
};

function getPlatformOffset(plat) {
  if (!plat || !plat.shiftAmp) return 0;
  return Math.sin(state.time * plat.shiftSpeed + plat.shiftPhase) * plat.shiftAmp;
}

function getPlatformX(plat) {
  return BRIDGE_X + getPlatformOffset(plat);
}

function getGapBounds(gap) {
  const fromPlat = state.platforms[gap.number - 1];
  const toPlat = state.platforms[gap.number];
  const offset = ((fromPlat ? getPlatformOffset(fromPlat) : 0) + (toPlat ? getPlatformOffset(toPlat) : 0)) / 2;
  const baseX = BRIDGE_X + offset;
  const eased = 1 - Math.pow(1 - gap.extend, 3);
  const drawW = BRIDGE_WIDTH * eased;
  const drawX = baseX + (BRIDGE_WIDTH - drawW) / 2;
  return { baseX, x: drawX, w: drawW, left: drawX, right: drawX + drawW };
}

function buildTrack() {
  const platforms = [];
  const gaps = [];
  let cursor = 0;

  const isLevel2 = state.level === 2;
  const bridgeDuration = isLevel2 ? 3.2 : 4.5;

  // Level 1 (Beginner): 7 platforms, 6 easy gaps
  // Level 2 (Challenge): 9 platforms, 8 wider gaps + shifting stage geometry
  const segments = isLevel2
    ? [
        [780, 155],
        [540, 175],
        [520, 190],
        [500, 180],
        [560, 195],
        [500, 185],
        [520, 190],
        [500, 175],
        [680, 0],
      ]
    : [
        [940, 115],   // Platform 1 -> Bridge 1
        [640, 120],   // Platform 2 -> Bridge 2
        [680, 125],   // Platform 3 -> Bridge 3
        [620, 120],   // Platform 4 -> Bridge 4
        [700, 130],   // Platform 5 -> Bridge 5
        [640, 125],   // Platform 6 -> Bridge 6
        [760, 0],     // Finish platform
      ];

  segments.forEach(([length, gap], index) => {
    const canShift = isLevel2 && index > 0 && index < segments.length - 1;
    platforms.push({
      index,
      start: cursor,
      end: cursor + length,
      length,
      isStart: index === 0,
      isFinish: index === segments.length - 1,
      shiftAmp: canShift ? 34 + (index % 3) * 14 : 0,
      shiftSpeed: canShift ? 1.15 + (index % 2) * 0.35 : 0,
      shiftPhase: index * 1.4,
    });
    if (gap > 0) {
      gaps.push({
        number: index + 1,
        start: cursor + length,
        end: cursor + length + gap,
        bridgeActive: false,
        bridgeTimer: 0,
        bridgeDuration,
        extend: 0,      // 0 = retracted, 1 = fully extended
        flash: 0,       // 0..1 trigger pulse glow
        closingWarned: false,
      });
    }
    cursor += length + gap;
  });

  state.platforms = platforms;
  state.gaps = gaps;
  state.trackLength = cursor - 260; // Finish line sits inside the last platform

  // Hazards & coins tailored to each level
  state.obstacles = [];
  state.coins = [];
  const colors = ["#ef4444", "#3b82f6", "#a855f7", "#14b8a6"];

  platforms.forEach((plat) => {
    if (plat.isStart) {
      state.coins.push({ platIndex: plat.index, localX: BRIDGE_WIDTH * 0.5, dist: plat.start + 340, r: 13 });
      state.coins.push({ platIndex: plat.index, localX: BRIDGE_WIDTH * 0.5, dist: plat.start + 540, r: 13 });
      if (!isLevel2) {
        state.coins.push({ platIndex: plat.index, localX: BRIDGE_WIDTH * 0.5, dist: plat.start + 740, r: 13 });
      }
      return;
    }

    if (plat.isFinish) {
      state.coins.push({ platIndex: plat.index, localX: LANE_WIDTH * 0.5, dist: plat.start + 200, r: 13 });
      state.coins.push({ platIndex: plat.index, localX: LANE_WIDTH * 1.5, dist: plat.start + 200, r: 13 });
      state.coins.push({ platIndex: plat.index, localX: LANE_WIDTH * 2.5, dist: plat.start + 200, r: 13 });
      return;
    }

    const obstacleSpots = isLevel2
      ? [plat.start + plat.length * 0.32, plat.start + plat.length * 0.68]
      : [plat.start + plat.length * 0.45];

    obstacleSpots.forEach((d, spotIdx) => {
      const lane = (plat.index + spotIdx * 2) % LANE_COUNT;
      const isBarrier = (plat.index + spotIdx) % 2 === 1;
      const w = isBarrier ? LANE_WIDTH - 46 : 46;
      const h = isBarrier ? 26 : 74;
      const localX = lane * LANE_WIDTH + (LANE_WIDTH - w) / 2;

      state.obstacles.push({
        platIndex: plat.index,
        localX,
        dist: d,
        w,
        h,
        type: isBarrier ? "barrier" : "car",
        color: isBarrier ? "#f97316" : colors[(plat.index + spotIdx) % colors.length],
      });

      const coinLane = (lane + 1) % LANE_COUNT;
      state.coins.push({
        platIndex: plat.index,
        localX: coinLane * LANE_WIDTH + LANE_WIDTH / 2,
        dist: d,
        r: 13,
      });
    });
  });

  if (overlayBadge) {
    overlayBadge.textContent = isLevel2
      ? "LEVEL 2 • SHIFTING CANYON"
      : "LEVEL 1 • SUNSET CANYON";
  }
}

function resetGame(nextLevel) {
  if (typeof nextLevel === "number") {
    state.level = nextLevel;
  }
  state.mode = "playing";
  state.running = true;
  state.gameOver = false;
  state.victory = false;
  state.score = 0;
  state.speed = state.level === 2 ? 320 : 280;
  state.time = 0;
  state.levelTimeLeft = state.level === 2 ? 32 : null;
  state.distance = 120; // Position vehicle right at the starting line
  state.player.x = WIDTH / 2 - state.player.w / 2;
  state.player.y = HEIGHT - 130;
  state.player.vx = 0;
  state.player.steerAngle = 0;
  state.player.airborne = false;
  state.player.jumpTimer = 0;
  state.feedback = null;

  buildTrack();

  overlay.classList.add("hidden");
  updateHud();
  state.lastTime = performance.now();
  requestAnimationFrame(loop);
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    state.running = false;
    overlayTitle.textContent = "Game Paused";
    overlayMessage.textContent = "Press P, Escape, or click Resume to continue racing.";
    updateMenuButtons();
    overlay.classList.remove("hidden");
  } else if (state.mode === "paused") {
    state.mode = "playing";
    state.running = true;
    overlay.classList.add("hidden");
    state.lastTime = performance.now();
    requestAnimationFrame(loop);
  }
}

function triggerJump() {
  if (!state.running || state.player.airborne) return;
  state.player.airborne = true;
  state.player.jumpTimer = state.player.jumpDuration;
}

function showFeedback(text, color = "#22d3ee", duration = 1.1) {
  state.feedback = { text, color, timer: duration, duration };
}

function activateTempBridge() {
  if (!state.running) return;
  // Find the nearest upcoming or current gap within range
  const target = state.gaps.find(
    (g) => g.end >= state.distance - 40 && g.start <= state.distance + 520
  );
  if (!target) {
    showFeedback("NO GAP IN RANGE", "#fdba74", 0.8);
    return;
  }
  target.bridgeActive = true;
  target.bridgeTimer = target.bridgeDuration;
  target.flash = 1;
  target.closingWarned = false;
  showFeedback("BRIDGE ACTIVATED!", "#22d3ee", 1.1);
}

function finishGame(reason, isVictory = false) {
  state.mode = isVictory ? "won" : "lost";
  state.running = false;
  state.gameOver = !isVictory;
  state.victory = isVictory;

  const finalScore = Math.floor(state.score + (isVictory ? 500 : 0));
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(BEST_KEY, String(bestScore));
  }

  overlayBadge.textContent = isVictory
    ? `LEVEL ${state.level} • VICTORY`
    : `LEVEL ${state.level} • GAME OVER`;
  summaryLevel.textContent = String(state.level);
  summaryScore.textContent = String(finalScore);
  summaryBest.textContent = String(bestScore);

  const hasNextLevel = isVictory && state.level === 1;
  if (isVictory && state.level === 1) {
    overlayTitle.textContent = "Level 1 Complete!";
    overlayMessage.textContent = `${reason} Bonus: +500! Ready for the shifting platforms and countdown timer in Level 2?`;
  } else if (isVictory && state.level === 2) {
    overlayTitle.textContent = "Champion! Level 2 Complete!";
    overlayMessage.textContent = `You conquered all shifting platforms and beat the clock! Bonus: +500!`;
  } else if (!isVictory && state.level === 1) {
    overlayTitle.textContent = "Level 1 Failed";
    overlayMessage.textContent = `${reason} Use B / E to deploy temporary bridges across gaps and try again.`;
  } else {
    overlayTitle.textContent = "Level 2 Failed";
    overlayMessage.textContent = `${reason} Stay centered on the shifting platforms and watch the countdown clock.`;
  }
  updateMenuButtons();
  overlay.classList.remove("hidden");
  updateHud();
}

function updateHud() {
  levelEl.textContent = String(state.level);
  scoreEl.textContent = Math.floor(state.score);
  bestEl.textContent = bestScore;
  speedEl.textContent = `${Math.round(state.speed * 0.35)} km/h`;

  const activeGap = state.gaps.find((g) => g.bridgeActive);
  if (activeGap) {
    bridgeTimerEl.textContent = `${activeGap.bridgeTimer.toFixed(1)}s`;
    bridgeTimerEl.style.color = activeGap.bridgeTimer <= 1.0 ? "#fb923c" : "#22d3ee";
  } else {
    bridgeTimerEl.textContent = "READY";
    bridgeTimerEl.style.color = "";
  }

  if (state.levelTimeLeft !== null) {
    levelTimerEl.textContent = `${Math.max(0, state.levelTimeLeft).toFixed(1)}s`;
    if (state.levelTimeLeft <= 5) {
      levelTimerEl.style.color = "#ef4444";
    } else if (state.levelTimeLeft <= 10) {
      levelTimerEl.style.color = "#fb923c";
    } else {
      levelTimerEl.style.color = "#fde68a";
    }
  } else {
    levelTimerEl.textContent = "--";
    levelTimerEl.style.color = "";
  }
}

function spawnObstacle() {
  const lane = Math.floor(Math.random() * LANE_COUNT);
  const isBarrier = Math.random() < 0.35;
  const w = isBarrier ? LANE_WIDTH - 34 : 46;
  const h = isBarrier ? 26 : 78;
  const x = BRIDGE_X + lane * LANE_WIDTH + (LANE_WIDTH - w) / 2;

  const colors = ["#ef4444", "#3b82f6", "#a855f7", "#14b8a6"];
  state.obstacles.push({
    x,
    y: -h - 20,
    w,
    h,
    type: isBarrier ? "barrier" : "car",
    speedFactor: isBarrier ? 1 : 0.65 + Math.random() * 0.25,
    color: isBarrier ? "#f97316" : colors[Math.floor(Math.random() * colors.length)],
  });
}

function spawnCoin() {
  const lane = Math.floor(Math.random() * LANE_COUNT);
  const x = BRIDGE_X + lane * LANE_WIDTH + LANE_WIDTH / 2;
  state.coins.push({
    x,
    y: -24,
    r: 13,
  });
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function distToScreenY(dist) {
  return state.player.y + state.player.h * 0.5 - (dist - state.distance);
}

function isPointSupported(dist, playerLeft, playerRight) {
  // Supported by a solid (possibly shifting) road platform
  const onRoad = state.platforms.some((p) => {
    if (dist < p.start || dist > p.end) return false;
    const px = getPlatformX(p);
    return playerLeft >= px && playerRight <= px + BRIDGE_WIDTH;
  });
  if (onRoad) return true;

  // Supported by an active temporary bridge (only once sufficiently extended)
  return state.gaps.some((g) => {
    if (!g.bridgeActive || g.extend < 0.35) return false;
    if (dist < g.start || dist > g.end) return false;
    const bounds = getGapBounds(g);
    return playerLeft >= bounds.left && playerRight <= bounds.right;
  });
}

function isVehicleSupported() {
  const p = state.player;
  const halfLen = p.h * 0.3;
  const left = p.x + 6;
  const right = p.x + p.w - 6;
  return (
    isPointSupported(state.distance - halfLen, left, right) ||
    isPointSupported(state.distance + halfLen, left, right)
  );
}

function update(dt) {
  const p = state.player;

  // Acceleration, braking, and gentle coasting drag
  if (keys.has("ArrowUp") || keys.has("KeyW")) {
    state.speed = Math.min(state.maxSpeed, state.speed + 340 * dt);
  } else if (keys.has("ArrowDown") || keys.has("KeyS")) {
    state.speed = Math.max(state.minSpeed, state.speed - 440 * dt);
  } else {
    // Coast smoothly toward cruising speed
    const cruiseSpeed = 280;
    state.speed += (cruiseSpeed - state.speed) * Math.min(1, dt * 0.8);
  }

  // Smooth horizontal steering with acceleration & friction
  let moveX = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) moveX -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) moveX += 1;

  if (moveX !== 0) {
    p.vx += moveX * p.steerAccel * dt;
    p.vx = Math.max(-p.maxSteerSpeed, Math.min(p.maxSteerSpeed, p.vx));
  } else {
    p.vx *= Math.max(0, 1 - p.steerFriction * dt);
    if (Math.abs(p.vx) < 4) p.vx = 0;
  }

  p.x += p.vx * dt;

  // Smooth steering tilt for responsive movement feel
  const targetAngle = (p.vx / p.maxSteerSpeed) * 0.16;
  p.steerAngle += (targetAngle - p.steerAngle) * Math.min(1, dt * 12);

  // Allow steering across the shifting canyon geometry in Level 2
  const minX = state.level === 2 ? 28 : BRIDGE_X + 12;
  const maxX = state.level === 2 ? WIDTH - p.w - 28 : BRIDGE_X + BRIDGE_WIDTH - p.w - 12;
  if (p.x < minX) {
    p.x = minX;
    p.vx = 0;
  } else if (p.x > maxX) {
    p.x = maxX;
    p.vx = 0;
  }

  // Jump timer
  if (p.airborne) {
    p.jumpTimer -= dt;
    if (p.jumpTimer <= 0) {
      p.airborne = false;
      p.jumpTimer = 0;
    }
  }

  const prevTime = state.time;
  state.time += dt;
  state.distance += state.speed * dt;

  // Level 2 countdown constraint
  if (state.levelTimeLeft !== null) {
    state.levelTimeLeft -= dt;
    if (state.levelTimeLeft <= 0) {
      state.levelTimeLeft = 0;
      finishGame("Time expired! Race faster across the shifting platforms.", false);
      return;
    }
  }

  // Carry the vehicle horizontally along with any shifting platform it is riding
  if (!p.airborne) {
    const currentPlat = state.platforms.find(
      (pl) => state.distance >= pl.start && state.distance <= pl.end
    );
    if (currentPlat && currentPlat.shiftAmp) {
      const prevOffset = Math.sin(prevTime * currentPlat.shiftSpeed + currentPlat.shiftPhase) * currentPlat.shiftAmp;
      const nextOffset = getPlatformOffset(currentPlat);
      p.x += nextOffset - prevOffset;

      // Gently keep the car inside the moving platform's guardrails while riding it
      const px = getPlatformX(currentPlat);
      p.x = Math.max(px + 8, Math.min(px + BRIDGE_WIDTH - p.w - 8, p.x));
    }
  }
  state.waveOffset = (state.waveOffset + state.speed * 0.25 * dt) % 80;
  state.score += state.speed * dt * 0.08;

  // Update active temporary bridges and smooth extend/retract animations
  for (const g of state.gaps) {
    if (g.bridgeActive) {
      g.bridgeTimer -= dt;
      g.extend = Math.min(1, g.extend + dt * 4.5);
      if (!g.closingWarned && g.bridgeTimer <= 1.0 && g.bridgeTimer > 0) {
        g.closingWarned = true;
        showFeedback("BRIDGE CLOSING!", "#fb923c", 0.9);
      }
      if (g.bridgeTimer <= 0) {
        g.bridgeActive = false;
        g.bridgeTimer = 0;
      }
    } else {
      g.extend = Math.max(0, g.extend - dt * 3.8);
    }

    if (g.flash > 0) {
      g.flash = Math.max(0, g.flash - dt * 2.6);
    }
  }

  // Update floating feedback banner
  if (state.feedback) {
    state.feedback.timer -= dt;
    if (state.feedback.timer <= 0) {
      state.feedback = null;
    }
  }

  // Check collision with roads, platforms, and active temporary bridges
  if (!p.airborne && !isVehicleSupported()) {
    finishGame("No active bridge beneath you! Press B/E to deploy the bridge or Space to jump.", false);
    return;
  }

  // Check finish line detection
  if (state.distance >= state.trackLength) {
    finishGame(`Congratulations! You cleared all ${state.gaps.length} bridges and crossed the finish line!`, true);
    return;
  }

  // Check obstacle collisions (only when on the ground)
  if (!p.airborne) {
    for (const o of state.obstacles) {
      const oy = distToScreenY(o.dist) - o.h / 2;
      if (oy > HEIGHT || oy + o.h < 0) continue;
      const ox = getPlatformX(state.platforms[o.platIndex]) + o.localX;
      if (rectsOverlap(p, { x: ox, y: oy, w: o.w, h: o.h })) {
        finishGame(o.type === "barrier" ? "You hit a bridge barrier!" : "You crashed into traffic!", false);
        return;
      }
    }
  }

  // Collect coins
  for (let i = state.coins.length - 1; i >= 0; i--) {
    const c = state.coins[i];
    const cy = distToScreenY(c.dist);
    if (cy > HEIGHT + 30 || cy < -30) continue;
    const cx = getPlatformX(state.platforms[c.platIndex]) + c.localX;

    const coinBox = { x: cx - c.r, y: cy - c.r, w: c.r * 2, h: c.r * 2 };
    if (rectsOverlap(p, coinBox)) {
      state.score += 50;
      state.coins.splice(i, 1);
    }
  }

  updateHud();
}

function drawWater() {
  // Sunset canyon backdrop
  const grad = ctx.createLinearGradient(0, 0, WIDTH, 0);
  grad.addColorStop(0, "#2c1320");
  grad.addColorStop(0.22, "#7c2d12");
  grad.addColorStop(0.5, "#c2410c");
  grad.addColorStop(0.78, "#7c2d12");
  grad.addColorStop(1, "#2c1320");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle canyon ridges scrolling alongside the bridge
  ctx.fillStyle = "rgba(28, 16, 26, 0.45)";
  for (let y = -80; y < HEIGHT + 80; y += 80) {
    const ry = y + state.waveOffset;
    ctx.fillRect(28, ry, 54, 42);
    ctx.fillRect(104, ry + 20, 36, 30);
    ctx.fillRect(WIDTH - 82, ry + 10, 54, 42);
    ctx.fillRect(WIDTH - 140, ry + 28, 36, 30);
  }

  // Dust / wind speed lines
  ctx.strokeStyle = "rgba(254, 215, 170, 0.2)";
  ctx.lineWidth = 2;
  for (let y = -80; y < HEIGHT + 80; y += 40) {
    const wy = y + state.waveOffset;
    ctx.beginPath();
    ctx.moveTo(16, wy);
    ctx.lineTo(BRIDGE_X - 28, wy + 6);
    ctx.moveTo(BRIDGE_X + BRIDGE_WIDTH + 28, wy + 6);
    ctx.lineTo(WIDTH - 16, wy);
    ctx.stroke();
  }
}

function drawCheckeredLine(x, y, label, accentColor) {
  const rows = 2;
  const cellW = 23;
  const cellH = 14;
  const cols = Math.ceil(BRIDGE_WIDTH / cellW);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
      ctx.fillRect(x + c * cellW, y + r * cellH, cellW, cellH);
    }
  }

  ctx.fillStyle = accentColor;
  ctx.font = "800 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(label, x + BRIDGE_WIDTH / 2, y - 6);
}

function drawBridge() {
  for (const plat of state.platforms) {
    const yBottom = distToScreenY(plat.start);
    const yTop = distToScreenY(plat.end);

    if (yBottom < -40 || yTop > HEIGHT + 40) continue;

    const px = getPlatformX(plat);
    const h = yBottom - yTop;

    // Platform drop shadow over the canyon gap
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(px + 14, yTop + 14, BRIDGE_WIDTH, h);

    // Asphalt deck
    ctx.fillStyle = "#1f1d2b";
    ctx.fillRect(px, yTop, BRIDGE_WIDTH, h);

    // Shoulders
    ctx.fillStyle = "#3f384d";
    ctx.fillRect(px, yTop, 12, h);
    ctx.fillRect(px + BRIDGE_WIDTH - 12, yTop, 12, h);

    // Glowing sunset guardrails (cyan tint on shifting Level 2 platforms)
    ctx.fillStyle = plat.shiftAmp ? "#a78bfa" : "#fb923c";
    ctx.fillRect(px - 7, yTop, 7, h);
    ctx.fillRect(px + BRIDGE_WIDTH, yTop, 7, h);

    // Front & back concrete edge strips (highlights gaps clearly)
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(px, yTop, BRIDGE_WIDTH, 8);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(px, yBottom - 8, BRIDGE_WIDTH, 8);

    // Lane markings clipped to this platform
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, yTop + 8, BRIDGE_WIDTH, Math.max(0, h - 16));
    ctx.clip();
    ctx.strokeStyle = "rgba(253, 186, 116, 0.7)";
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 22]);
    ctx.lineDashOffset = state.distance;
    for (let i = 1; i < LANE_COUNT; i++) {
      const lx = px + i * LANE_WIDTH;
      ctx.beginPath();
      ctx.moveTo(lx, yTop);
      ctx.lineTo(lx, yBottom);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Starting line & on-road tutorial instructions on first platform
    if (plat.isStart) {
      drawCheckeredLine(px, distToScreenY(plat.start + 120), "START", "#22d3ee");

      const tips = state.level === 2
        ? [{ dist: plat.start + 300, text: "LEVEL 2: PLATFORMS SHIFT! STAY CENTERED" }]
        : [
            { dist: plat.start + 260, text: "STEER: ← / → OR A / D" },
            { dist: plat.start + 460, text: "SPEED: ↑ / W   •   BRAKE: ↓ / S" },
            { dist: plat.start + 680, text: "GAP AHEAD! PRESS [B] OR [E] FOR BRIDGE" },
          ];
      ctx.save();
      ctx.font = "800 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const tip of tips) {
        const ty = distToScreenY(tip.dist);
        if (ty < yTop + 16 || ty > yBottom - 16) continue;
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        const tw = ctx.measureText(tip.text).width;
        ctx.beginPath();
        ctx.roundRect(px + BRIDGE_WIDTH / 2 - tw / 2 - 12, ty - 13, tw + 24, 26, 6);
        ctx.fill();
        ctx.fillStyle = "#fde68a";
        ctx.fillText(tip.text, px + BRIDGE_WIDTH / 2, ty + 1);
      }
      ctx.restore();
    }

    // Finishing line on final platform
    if (plat.isFinish) {
      drawCheckeredLine(px, distToScreenY(state.trackLength), "FINISH", "#facc15");
    }
  }

  // Draw temporary bridges (active or prompt outline)
  for (const g of state.gaps) {
    const yBottom = distToScreenY(g.start);
    const yTop = distToScreenY(g.end);
    if (yBottom < -40 || yTop > HEIGHT + 40) continue;
    const h = yBottom - yTop;
    const bounds = getGapBounds(g);

    if (g.extend > 0.01) {
      const ratio = g.bridgeActive ? g.bridgeTimer / g.bridgeDuration : 0;
      const drawW = bounds.w;
      const drawX = bounds.x;

      ctx.save();
      const warnFlicker =
        g.bridgeActive && ratio < 0.28
          ? 0.58 + Math.sin(performance.now() * 0.035) * 0.32
          : 0.94;
      ctx.globalAlpha = warnFlicker * Math.min(1, g.extend * 1.4);

      // Glowing temporary bridge deck expanding/retracting from center
      ctx.fillStyle = "rgba(14, 116, 144, 0.88)";
      ctx.fillRect(drawX, yTop, drawW, h);

      // Trigger activation flash pulse
      if (g.flash > 0) {
        ctx.fillStyle = `rgba(165, 243, 252, ${g.flash * 0.55})`;
        ctx.fillRect(drawX, yTop, drawW, h);
      }

      // Cyan side rails
      ctx.fillStyle = "#22d3ee";
      ctx.fillRect(drawX - 3, yTop, 6, h);
      ctx.fillRect(drawX + drawW - 3, yTop, 6, h);

      // Cross-beam energy ribs clipped to animated bridge width
      ctx.save();
      ctx.beginPath();
      ctx.rect(drawX, yTop, drawW, h);
      ctx.clip();
      ctx.strokeStyle = "rgba(165, 243, 252, 0.58)";
      ctx.lineWidth = 3;
      for (let ry = yTop + 18; ry < yBottom - 10; ry += 26) {
        ctx.beginPath();
        ctx.moveTo(bounds.baseX + 8, ry);
        ctx.lineTo(bounds.baseX + BRIDGE_WIDTH - 8, ry);
        ctx.stroke();
      }
      ctx.restore();

      // Remaining time bar & numeric countdown across the bridge (when active)
      if (g.bridgeActive) {
        const barW = Math.max(0, drawW - 60);
        if (barW > 10) {
          const barX = bounds.baseX + BRIDGE_WIDTH / 2 - barW / 2;
          ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
          ctx.fillRect(barX, yTop + h / 2 - 5, barW, 10);
          ctx.fillStyle = ratio < 0.3 ? "#f97316" : "#22d3ee";
          ctx.fillRect(barX, yTop + h / 2 - 5, barW * ratio, 10);

          ctx.fillStyle = "#f8fafc";
          ctx.font = "800 13px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(`${g.bridgeTimer.toFixed(1)}s`, bounds.baseX + BRIDGE_WIDTH / 2, yTop + h / 2 - 9);
        }
      }

      ctx.restore();
    } else if (g.start <= state.distance + 520 && g.end >= state.distance - 40) {
      // Subtle prompt inside the gap when approaching
      ctx.save();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = 2;
      ctx.strokeRect(bounds.baseX + 6, yTop + 4, BRIDGE_WIDTH - 12, h - 8);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(165, 243, 252, 0.9)";
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `BRIDGE ${g.number}/${state.gaps.length} • PRESS [B] / [E]`,
        bounds.baseX + BRIDGE_WIDTH / 2,
        yTop + h / 2
      );
      ctx.restore();
    }
  }
}

function drawCar(x, y, w, h, color, isPlayer = false) {
  // Body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();

  // Windshield
  ctx.fillStyle = "#0f172a";
  if (isPlayer) {
    ctx.fillRect(x + 6, y + 16, w - 12, 16);
    ctx.fillRect(x + 8, y + h - 22, w - 16, 10);
  } else {
    ctx.fillRect(x + 6, y + h - 32, w - 12, 16);
    ctx.fillRect(x + 8, y + 12, w - 16, 10);
  }

  // Lights
  ctx.fillStyle = isPlayer ? "#fef08a" : "#fca5a5";
  const lightY = isPlayer ? y + 3 : y + h - 7;
  ctx.fillRect(x + 6, lightY, 9, 4);
  ctx.fillRect(x + w - 15, lightY, 9, 4);
}

function drawObstacles() {
  for (const o of state.obstacles) {
    const oy = distToScreenY(o.dist) - o.h / 2;
    if (oy > HEIGHT + 40 || oy + o.h < -40) continue;
    const ox = getPlatformX(state.platforms[o.platIndex]) + o.localX;

    if (o.type === "barrier") {
      ctx.fillStyle = o.color;
      ctx.fillRect(ox, oy, o.w, o.h);
      ctx.fillStyle = "#f8fafc";
      for (let sx = ox + 8; sx < ox + o.w - 8; sx += 24) {
        ctx.fillRect(sx, oy + 4, 10, o.h - 8);
      }
    } else {
      drawCar(ox, oy, o.w, o.h, o.color, false);
    }
  }
}

function drawCoins() {
  for (const c of state.coins) {
    const cy = distToScreenY(c.dist);
    if (cy > HEIGHT + 30 || cy < -30) continue;
    const cx = getPlatformX(state.platforms[c.platIndex]) + c.localX;

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(cx, cy, c.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#92400e";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", cx, cy + 1);
  }
}

function drawPlayerVehicle(p) {
  const { w, h } = p;

  ctx.save();
  ctx.translate(-w / 2, -h / 2);

  // Tires / wheels
  ctx.fillStyle = "#0b0f19";
  ctx.beginPath();
  ctx.roundRect(-4, 10, 7, 16, 2);
  ctx.roundRect(w - 3, 10, 7, 16, 2);
  ctx.roundRect(-4, h - 26, 7, 16, 2);
  ctx.roundRect(w - 3, h - 26, 7, 16, 2);
  ctx.fill();

  // Rear spoiler
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(-2, h - 10, w + 4, 8, 2);
  ctx.fill();

  // Main aerodynamic body
  const bodyGrad = ctx.createLinearGradient(0, 0, w, 0);
  bodyGrad.addColorStop(0, "#15803d");
  bodyGrad.addColorStop(0.5, "#22c55e");
  bodyGrad.addColorStop(1, "#15803d");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 10);
  ctx.fill();

  // Center racing stripes
  ctx.fillStyle = "rgba(254, 249, 195, 0.9)";
  ctx.fillRect(w / 2 - 5, 2, 3.5, h - 12);
  ctx.fillRect(w / 2 + 1.5, 2, 3.5, h - 12);

  // Cockpit / windshield with highlight
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(6, 17, w - 12, 20, 5);
  ctx.fill();
  ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
  ctx.fillRect(9, 19, w - 18, 5);

  // Rear window
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(9, h - 25, w - 18, 10, 3);
  ctx.fill();

  // Headlights
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(6, 2, 10, 4);
  ctx.fillRect(w - 16, 2, 10, 4);

  // Brake / exhaust glow when braking
  if (keys.has("ArrowDown") || keys.has("KeyS")) {
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(5, h - 3, 10, 4);
    ctx.fillRect(w - 15, h - 3, 10, 4);
  }

  ctx.restore();
}

function draw() {
  drawWater();
  drawBridge();
  drawCoins();
  drawObstacles();

  const p = state.player;
  if (p.airborne) {
    const progress = 1 - p.jumpTimer / p.jumpDuration;
    const lift = Math.sin(progress * Math.PI);
    const scale = 1 + lift * 0.24;

    // Shadow on the road/gap below
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(p.x + 6, p.y + 10 + lift * 14, p.w, p.h, 8);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2 - lift * 18);
    ctx.rotate(p.steerAngle);
    ctx.scale(scale, scale);
    drawPlayerVehicle(p);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
    ctx.rotate(p.steerAngle);
    drawPlayerVehicle(p);
    ctx.restore();
  }

  // Draw floating bridge trigger feedback banner
  if (state.feedback) {
    const f = state.feedback;
    const progress = 1 - f.timer / f.duration;
    const alpha = Math.min(1, f.timer * 3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fy = HEIGHT * 0.22 - progress * 16;
    const textW = ctx.measureText(f.text).width;
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - textW / 2 - 16, fy - 17, textW + 32, 34, 999);
    ctx.fill();
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, WIDTH / 2, fy + 1);
    ctx.restore();
  }
}

function loop(now) {
  if (!state.running) return;
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;

  update(dt);
  draw();

  if (state.running) {
    requestAnimationFrame(loop);
  }
}

window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === "KeyP" || e.code === "Escape") {
    if (state.mode === "playing" || state.mode === "paused") {
      togglePause();
    }
    return;
  }
  if (state.mode === "playing" && e.code === "Space") {
    triggerJump();
  } else if (state.mode === "playing" && (e.code === "KeyB" || e.code === "KeyE")) {
    activateTempBridge();
  } else if (state.mode !== "playing" && state.mode !== "paused" && (e.code === "Enter" || e.code === "Space")) {
    resetGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

startBtn.addEventListener("click", () => {
  if (state.mode === "paused") {
    togglePause();
  } else {
    resetGame(state.level);
  }
});

restartBtn.addEventListener("click", () => {
  resetGame(state.level);
});

nextLevelBtn.addEventListener("click", () => {
  resetGame(2);
});

menuBtn.addEventListener("click", () => {
  resetGame(1);
});

// Build initial track preview with player at the starting line
state.distance = 120;
buildTrack();
updateMenuButtons();
draw();

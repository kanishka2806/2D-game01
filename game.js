const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const speedEl = document.getElementById("speed");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startBtn = document.getElementById("startBtn");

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
  running: false,
  gameOver: false,
  score: 0,
  speed: 280,
  minSpeed: 200,
  maxSpeed: 640,
  scrollY: 0,
  spawnTimer: 0,
  coinTimer: 0,
  waveOffset: 0,
  lastTime: 0,
  player: {
    x: WIDTH / 2 - 22,
    y: HEIGHT - 120,
    w: 44,
    h: 76,
    steerSpeed: 340,
  },
  obstacles: [],
  coins: [],
};

function resetGame() {
  state.running = true;
  state.gameOver = false;
  state.score = 0;
  state.speed = 280;
  state.scrollY = 0;
  state.spawnTimer = 0.8;
  state.coinTimer = 1.1;
  state.player.x = WIDTH / 2 - state.player.w / 2;
  state.player.y = HEIGHT - 120;
  state.obstacles = [];
  state.coins = [];

  overlay.classList.add("hidden");
  updateHud();
  state.lastTime = performance.now();
  requestAnimationFrame(loop);
}

function endGame(reason) {
  state.running = false;
  state.gameOver = true;

  const finalScore = Math.floor(state.score);
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(BEST_KEY, String(bestScore));
  }

  overlayTitle.textContent = "Race Over";
  overlayMessage.textContent = `${reason} Final score: ${finalScore}. Press Enter, Space, or click Restart to race again.`;
  startBtn.textContent = "Restart Race";
  overlay.classList.remove("hidden");
  updateHud();
}

function updateHud() {
  scoreEl.textContent = Math.floor(state.score);
  bestEl.textContent = bestScore;
  speedEl.textContent = `${Math.round(state.speed * 0.35)} km/h`;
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

function update(dt) {
  const p = state.player;

  if (keys.has("ArrowUp") || keys.has("KeyW")) {
    state.speed = Math.min(state.maxSpeed, state.speed + 260 * dt);
  } else if (keys.has("ArrowDown") || keys.has("KeyS")) {
    state.speed = Math.max(state.minSpeed, state.speed - 320 * dt);
  } else {
    state.speed = Math.min(state.maxSpeed, state.speed + 8 * dt);
  }

  let moveX = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) moveX -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) moveX += 1;
  p.x += moveX * p.steerSpeed * dt;

  // Keep player on the bridge deck
  const minX = BRIDGE_X + 6;
  const maxX = BRIDGE_X + BRIDGE_WIDTH - p.w - 6;
  if (p.x < minX) p.x = minX;
  if (p.x > maxX) p.x = maxX;

  state.scrollY = (state.scrollY + state.speed * dt) % 100;
  state.waveOffset = (state.waveOffset + state.speed * 0.25 * dt) % 80;
  state.score += state.speed * dt * 0.08;

  // Spawn obstacles
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    const difficulty = Math.min(0.65, state.score / 1500);
    state.spawnTimer = Math.max(0.55, 1.35 - difficulty);
  }

  // Spawn coins
  state.coinTimer -= dt;
  if (state.coinTimer <= 0) {
    spawnCoin();
    state.coinTimer = 1.6 + Math.random() * 1.1;
  }

  // Update obstacles
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const o = state.obstacles[i];
    o.y += state.speed * o.speedFactor * dt;

    if (rectsOverlap(p, o)) {
      endGame(o.type === "barrier" ? "You hit a bridge barrier!" : "You crashed into traffic!");
      return;
    }

    if (o.y > HEIGHT + 40) {
      state.obstacles.splice(i, 1);
    }
  }

  // Update coins
  for (let i = state.coins.length - 1; i >= 0; i--) {
    const c = state.coins[i];
    c.y += state.speed * dt;

    const coinBox = { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 };
    if (rectsOverlap(p, coinBox)) {
      state.score += 50;
      state.coins.splice(i, 1);
      continue;
    }

    if (c.y > HEIGHT + 30) {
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

function drawBridge() {
  // Bridge shadow on canyon floor
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.fillRect(BRIDGE_X + 14, 0, BRIDGE_WIDTH, HEIGHT);

  // Dark asphalt deck
  ctx.fillStyle = "#1f1d2b";
  ctx.fillRect(BRIDGE_X, 0, BRIDGE_WIDTH, HEIGHT);

  // Shoulders
  ctx.fillStyle = "#3f384d";
  ctx.fillRect(BRIDGE_X, 0, 12, HEIGHT);
  ctx.fillRect(BRIDGE_X + BRIDGE_WIDTH - 12, 0, 12, HEIGHT);

  // Glowing sunset guardrails
  ctx.fillStyle = "#fb923c";
  ctx.fillRect(BRIDGE_X - 7, 0, 7, HEIGHT);
  ctx.fillRect(BRIDGE_X + BRIDGE_WIDTH, 0, 7, HEIGHT);

  // Railing posts
  ctx.fillStyle = "#7c2d12";
  for (let y = -100; y < HEIGHT + 100; y += 50) {
    const py = y + state.scrollY;
    ctx.fillRect(BRIDGE_X - 10, py, 12, 10);
    ctx.fillRect(BRIDGE_X + BRIDGE_WIDTH - 2, py, 12, 10);
  }

  // Amber lane markings
  ctx.strokeStyle = "rgba(253, 186, 116, 0.7)";
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 22]);
  ctx.lineDashOffset = -state.scrollY;
  for (let i = 1; i < LANE_COUNT; i++) {
    const lx = BRIDGE_X + i * LANE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, HEIGHT);
    ctx.stroke();
  }
  ctx.setLineDash([]);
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
    if (o.type === "barrier") {
      ctx.fillStyle = o.color;
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.fillStyle = "#f8fafc";
      for (let sx = o.x + 8; sx < o.x + o.w - 8; sx += 24) {
        ctx.fillRect(sx, o.y + 4, 10, o.h - 8);
      }
    } else {
      drawCar(o.x, o.y, o.w, o.h, o.color, false);
    }
  }
}

function drawCoins() {
  for (const c of state.coins) {
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#92400e";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", c.x, c.y + 1);
  }
}

function draw() {
  drawWater();
  drawBridge();
  drawCoins();
  drawObstacles();
  drawCar(state.player.x, state.player.y, state.player.w, state.player.h, "#22c55e", true);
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
  if (!state.running && (e.code === "Enter" || e.code === "Space")) {
    resetGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

startBtn.addEventListener("click", resetGame);

// Initial static frame
draw();

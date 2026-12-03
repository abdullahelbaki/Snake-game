(() => {
  "use strict";

  // ---------- Config ----------
  const GRID = 20;                       // 20 x 20 cells
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const CELL = canvas.width / GRID;

  const COLORS = {
    boardA: "#3a3672",
    boardB: "#342f68",
    snake: "#5ee6c8",
    head: "#b8fff0",
    food: "#ff6f91",
    eye: "#14123a",
  };

  // ---------- DOM ----------
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const startBtn = document.getElementById("start-btn");
  const pauseBtn = document.getElementById("pause-btn");

  // ---------- State ----------
  const DIRS = {
    up:    { x: 0,  y: -1 },
    down:  { x: 0,  y: 1 },
    left:  { x: -1, y: 0 },
    right: { x: 1,  y: 0 },
  };

  let snake, dir, queue, food, score, best;
  let tickMs, wrap, timerId;
  let running = false;
  let paused = false;

  best = loadBest();
  bestEl.textContent = best;

  function loadBest() {
    try { return Number(localStorage.getItem("snake-best")) || 0; }
    catch { return 0; }
  }

  function saveBest(v) {
    try { localStorage.setItem("snake-best", String(v)); } catch { /* ignore */ }
  }

  // ---------- Game setup ----------
  function reset() {
    const mid = Math.floor(GRID / 2);
    snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    dir = DIRS.right;
    queue = [];
    score = 0;
    scoreEl.textContent = score;
    placeFood();
  }

  function placeFood() {
    const free = [];
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!snake.some(s => s.x === x && s.y === y)) free.push({ x, y });
      }
    }
    if (free.length === 0) { food = null; return; }
    food = free[Math.floor(Math.random() * free.length)];
  }

  function startGame() {
    tickMs = Number(document.querySelector('input[name="speed"]:checked').value);
    wrap = document.querySelector('input[name="walls"]:checked').value === "wrap";
    reset();
    running = true;
    paused = false;
    overlay.classList.add("hidden");
    pauseBtn.hidden = false;
    pauseBtn.textContent = "Pause";
    restartTimer();
    draw();
  }

  function restartTimer() {
    clearInterval(timerId);
    timerId = setInterval(step, tickMs);
  }

  // ---------- Input ----------
  function turn(name) {
    if (!running || paused) return;
    const next = DIRS[name];
    // compare against the last queued direction so quick double-taps work
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (next.x === -last.x && next.y === -last.y) return; // no 180° turns
    if (next.x === last.x && next.y === last.y) return;
    if (queue.length < 2) queue.push(next);
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (paused) {
      clearInterval(timerId);
      showOverlay("Paused", "Press Space to continue.", "Resume", true);
    } else {
      overlay.classList.add("hidden");
      restartTimer();
    }
  }

  document.addEventListener("keydown", (e) => {
    const map = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right",
    };
    if (map[e.key]) {
      e.preventDefault();
      turn(map[e.key]);
    } else if (e.key === " " || e.key === "p" || e.key === "P") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
      e.preventDefault();
      if (running) togglePause();
      else startGame();
    }
  });

  document.querySelectorAll(".dpad button").forEach(btn => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      turn(btn.dataset.dir);
    });
  });

  // Swipe controls
  let touchStart = null;
  canvas.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });

  canvas.addEventListener("touchend", (e) => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? "right" : "left");
    else turn(dy > 0 ? "down" : "up");
  });

  startBtn.addEventListener("click", () => {
    if (running && paused) togglePause();
    else startGame();
  });
  pauseBtn.addEventListener("click", togglePause);

  // ---------- Game loop ----------
  function step() {
    if (queue.length) dir = queue.shift();

    const head = snake[0];
    let nx = head.x + dir.x;
    let ny = head.y + dir.y;

    if (wrap) {
      nx = (nx + GRID) % GRID;
      ny = (ny + GRID) % GRID;
    } else if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) {
      return gameOver();
    }

    const willEat = food && nx === food.x && ny === food.y;
    // the tail moves away this tick unless we are growing
    const body = willEat ? snake : snake.slice(0, -1);
    if (body.some(s => s.x === nx && s.y === ny)) return gameOver();

    snake.unshift({ x: nx, y: ny });

    if (willEat) {
      score += 10;
      scoreEl.textContent = score;
      if (score > best) {
        best = score;
        bestEl.textContent = best;
        saveBest(best);
      }
      placeFood();
      if (!food) return win();
      // speed up slightly every 5 foods
      if ((score / 10) % 5 === 0 && tickMs > 55) {
        tickMs -= 6;
        restartTimer();
      }
    } else {
      snake.pop();
    }

    draw();
  }

  function gameOver() {
    endRound("Game over", `You scored ${score}. Best: ${best}.`);
  }

  function win() {
    endRound("You win!", "The snake filled the whole board.");
  }

  function endRound(title, text) {
    running = false;
    clearInterval(timerId);
    pauseBtn.hidden = true;
    draw();
    showOverlay(title, text, "Play again", false);
  }

  function showOverlay(title, text, btnLabel) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    startBtn.textContent = btnLabel;
    overlay.classList.remove("hidden");
    startBtn.focus();
  }

  // ---------- Drawing ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    // checkerboard
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.boardA : COLORS.boardB;
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    // food
    if (food) {
      const cx = food.x * CELL + CELL / 2;
      const cy = food.y * CELL + CELL / 2;
      ctx.fillStyle = COLORS.food;
      ctx.beginPath();
      ctx.arc(cx, cy, CELL * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.arc(cx - CELL * 0.1, cy - CELL * 0.12, CELL * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // snake body
    const pad = 2;
    for (let i = snake.length - 1; i >= 0; i--) {
      const s = snake[i];
      ctx.fillStyle = i === 0 ? COLORS.head : COLORS.snake;
      roundRect(s.x * CELL + pad, s.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, 6);
      ctx.fill();
    }

    // eyes on the head
    const h = snake[0];
    const hx = h.x * CELL + CELL / 2;
    const hy = h.y * CELL + CELL / 2;
    const px = -dir.y, py = dir.x; // perpendicular to direction
    ctx.fillStyle = COLORS.eye;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        hx + dir.x * CELL * 0.18 + px * side * CELL * 0.18,
        hy + dir.y * CELL * 0.18 + py * side * CELL * 0.18,
        CELL * 0.07, 0, Math.PI * 2
      );
      ctx.fill();
    }
  }

  // ---------- Initial screen ----------
  reset();
  draw();
})();

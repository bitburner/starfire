// STARFIRE — classic vertical arcade space shooter.
// Xevious-style forward scroll with scripted enemy waves in patterns.

(() => {
  const W = 480, H = 720;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // ---------- responsive scale ----------
  function fit() {
    const s = Math.min(window.innerWidth / W, (window.innerHeight - 30) / H);
    canvas.style.width = Math.floor(W * s) + "px";
    canvas.style.height = Math.floor(H * s) + "px";
  }
  window.addEventListener("resize", fit);
  fit();

  // ---------- input ----------
  const keys = {};
  const pressed = {}; // edge-triggered
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
    AudioSys.unlock();
    if (e.code === "KeyM") AudioSys.toggleMute();
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });
  const axis = () => ({
    x: (keys["ArrowRight"] || keys["KeyD"] ? 1 : 0) - (keys["ArrowLeft"] || keys["KeyA"] ? 1 : 0),
    y: (keys["ArrowDown"] || keys["KeyS"] ? 1 : 0) - (keys["ArrowUp"] || keys["KeyW"] ? 1 : 0),
  });
  const firing = () => keys["Space"];
  const took = (code) => { const v = pressed[code]; pressed[code] = false; return v; };

  // ---------- sprite drawing ----------
  let sheet = null;
  function spr(rect, x, y, opt = {}) {
    const [sx, sy, sw, sh] = rect;
    const sc = opt.scale || 1;
    const w = sw * sc, h = sh * sc;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    ctx.translate(Math.round(x), Math.round(y));
    if (opt.rot) ctx.rotate(opt.rot);
    ctx.drawImage(sheet, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // ---------- starfield & background ----------
  const stars = [];
  for (let i = 0; i < 110; i++) {
    const layer = i % 3;
    stars.push({
      x: Math.random() * W, y: Math.random() * H,
      v: [26, 62, 130][layer],
      s: [1, 1.5, 2][layer],
      c: ["#3a4668", "#7f8fc0", "#e8eeff"][layer],
    });
  }
  const decals = [];
  let decalTimer = 0;
  function spawnDecal() {
    const roll = Math.random();
    let rect, sc, alpha, v;
    let glow = false;
    if (roll < 0.35) { rect = ATLAS.bg.nebulaPurple; sc = 2.6; alpha = 0.55; v = 20; glow = true; }
    else if (roll < 0.7) { rect = ATLAS.bg.nebulaBlue; sc = 2.4; alpha = 0.55; v = 20; glow = true; }
    else {
      rect = ATLAS.bg.asteroids[(Math.random() * ATLAS.bg.asteroids.length) | 0];
      sc = 0.8 + Math.random() * 0.7; alpha = 0.75; v = 46;
    }
    decals.push({
      rect, sc, alpha, v, glow,
      x: 40 + Math.random() * (W - 80),
      y: -rect[3] * sc,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.25,
    });
  }
  function updateBackground(dt, speedMult) {
    for (const s of stars) {
      s.y += s.v * speedMult * dt;
      if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
    }
    decalTimer -= dt;
    if (decalTimer <= 0) { spawnDecal(); decalTimer = 3.5 + Math.random() * 4; }
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i];
      d.y += d.v * speedMult * dt;
      d.rot += d.spin * dt;
      if (d.y > H + d.rect[3] * d.sc) decals.splice(i, 1);
    }
  }
  function drawBackground() {
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, W, H);
    for (const d of decals) {
      if (d.glow) ctx.globalCompositeOperation = "lighter";
      spr(d.rect, d.x, d.y, { scale: d.sc, alpha: d.alpha, rot: d.rot });
      ctx.globalCompositeOperation = "source-over";
    }
    for (const s of stars) {
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
  }

  // ---------- entities ----------
  const player = {
    x: W / 2, y: H - 90, r: 10,
    speed: 265,
    alive: true,
    invuln: 0,
    respawnTimer: 0,
    fireCd: 0,
    rapid: 0, sprd: 0, shield: false,
    bombs: 2,
    animT: 0,
  };
  let lives, score, hiScore, wave;
  let playerBullets = [], enemyBullets = [], enemies = [], explosions = [], powerups = [], floaters = [];
  let shake = 0;
  let state = "title"; // title | playing | gameover
  let waveEvents = [], waveT = 0, waveGap = 0, waveBanner = 0;
  let boss = null;
  let nextLifeAt = 20000;
  let scrollMult = 1;

  hiScore = +(localStorage.getItem("starfire-hiscore") || 0);

  const startWave = Math.max(0, (parseInt(new URLSearchParams(location.search).get("wave"), 10) || 1) - 1);

  function resetGame() {
    lives = 3; score = 0; wave = startWave;
    player.x = W / 2; player.y = H - 90;
    player.alive = true; player.invuln = 2; player.respawnTimer = 0;
    player.rapid = 0; player.sprd = 0; player.shield = false; player.bombs = 2;
    playerBullets = []; enemyBullets = []; enemies = []; explosions = []; powerups = []; floaters = [];
    boss = null; waveEvents = []; waveGap = 1.2; waveT = 0;
    nextLifeAt = 20000;
  }

  function addScore(n) {
    score += n;
    if (score >= nextLifeAt) {
      lives++;
      AudioSys.oneUp();
      floaters.push({ x: player.x, y: player.y - 40, txt: "1UP!", t: 1.4, c: "#5f5" });
      nextLifeAt += nextLifeAt < 50000 ? 30000 : 50000;
    }
    if (score > hiScore) { hiScore = score; localStorage.setItem("starfire-hiscore", hiScore); }
  }

  // ---------- explosions ----------
  function boom(x, y, scale = 1, deathRect = null) {
    explosions.push({ x, y, t: 0, scale, deathRect });
  }
  function updateExplosions(dt) {
    for (let i = explosions.length - 1; i >= 0; i--) {
      const e = explosions[i];
      e.t += dt;
      if (e.t > 0.55) explosions.splice(i, 1);
    }
  }
  function drawExplosions() {
    for (const e of explosions) {
      if (e.deathRect && e.t < 0.1) { spr(e.deathRect, e.x, e.y, { scale: e.scale }); continue; }
      const frames = ATLAS.explosion;
      const idx = Math.min(frames.length - 1, Math.floor((e.t / 0.55) * frames.length));
      spr(frames[idx], e.x, e.y, { scale: e.scale });
    }
  }

  // ---------- enemy firing helpers ----------
  function aimedShot(x, y, speed, rect = ATLAS.bullets.ball, r = 6) {
    const dx = player.x - x, dy = player.y - y;
    const d = Math.hypot(dx, dy) || 1;
    enemyBullets.push({ x, y, vx: (dx / d) * speed, vy: (dy / d) * speed, rect, r });
  }
  function straightShot(x, y, vy, rect = ATLAS.bullets.bolt, r = 5) {
    enemyBullets.push({ x, y, vx: 0, vy, rect, r });
  }
  function ringShot(x, y, count, speed, phase = 0) {
    for (let i = 0; i < count; i++) {
      const a = phase + (i / count) * Math.PI * 2;
      enemyBullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, rect: ATLAS.bullets.orb, r: 7 });
    }
  }
  function fanShot(x, y, count, spreadRad, speed) {
    const base = Math.atan2(player.y - y, player.x - x);
    for (let i = 0; i < count; i++) {
      const a = base + (i - (count - 1) / 2) * spreadRad;
      enemyBullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, rect: ATLAS.bullets.ball, r: 6 });
    }
  }

  // ---------- enemy types & movement patterns ----------
  const ENEMY_DEFS = {
    fighter: { frames: ATLAS.fighter, hp: 1, r: 20, score: 100, death: ATLAS.deaths.fighter },
    bomber:  { frames: ATLAS.bomber, hp: 5, r: 22, score: 300, death: ATLAS.deaths.bomber },
    drone:   { frames: ATLAS.drone, hp: 1, r: 14, score: 150, death: ATLAS.deaths.drone },
    turret:  { frames: ATLAS.turret, hp: 3, r: 18, score: 250, death: ATLAS.deaths.turret },
  };

  function makeEnemy(type, x, y, update, fire) {
    const d = ENEMY_DEFS[type];
    return {
      type, x, y, hp: d.hp, r: d.r, score: d.score,
      frames: d.frames, death: d.death,
      t: 0, animT: Math.random(), fireT: 0.6 + Math.random() * 1.2,
      update, fire, flash: 0,
    };
  }

  const diff = () => 1 + Math.min(1.6, (wave - 1) * 0.08); // speed/aggression multiplier

  // Movement patterns. Each returns an update(e, dt) mutating position.
  const patterns = {
    sine: (x0, amp, vy, freq) => (e, dt) => {
      e.y += vy * diff() * dt;
      e.x = x0 + Math.sin(e.t * freq + 1) * amp;
    },
    swoop: (dir, vy) => (e, dt) => {
      // enter at top corner, curve across the screen and out the bottom
      e.y += vy * diff() * dt;
      e.x += Math.cos(e.t * 1.7) * 170 * dir * dt;
    },
    dive: (vyStart) => (e, dt) => {
      e.vy = (e.vy ?? vyStart) + 240 * dt;
      const dx = player.x - e.x;
      if (e.y < player.y - 120) e.x += Math.sign(dx) * Math.min(Math.abs(dx), 120 * dt);
      e.y += e.vy * diff() * dt;
    },
    drift: (vy, sway) => (e, dt) => {
      e.y += vy * dt;
      e.x += Math.sin(e.t * 0.8) * sway * dt;
    },
    loop: (x0, vy) => (e, dt) => {
      // descend, do a full loop mid-screen, continue down
      e.y += vy * diff() * dt;
      if (e.y > 200 && !e.looped) {
        e.loopT = (e.loopT ?? 0) + dt * 2.4;
        e.x = x0 + Math.sin(e.loopT) * 90;
        e.y -= Math.sin(e.loopT) * vy * diff() * dt * 1.6;
        if (e.loopT > Math.PI * 2) e.looped = true;
      }
    },
  };

  function enemyTryFire(e, dt) {
    e.fireT -= dt;
    if (e.fireT > 0) return;
    if (e.y < 20 || e.y > H - 60) { e.fireT = 0.3; return; }
    const d = diff();
    switch (e.type) {
      case "fighter":
        straightShot(e.x, e.y + 20, 300 * d);
        e.fireT = 2.6 / d + Math.random() * 1.5;
        break;
      case "bomber":
        fanShot(e.x, e.y + 22, 3, 0.28, 180 * d);
        e.fireT = 3.2 / d + Math.random() * 1.2;
        break;
      case "drone":
        if (Math.random() < 0.5) aimedShot(e.x, e.y + 12, 220 * d, ATLAS.bullets.orb, 7);
        e.fireT = 2.8 / d + Math.random() * 2;
        break;
      case "turret":
        aimedShot(e.x, e.y + 16, 240 * d);
        e.fireT = 1.9 / d + Math.random() * 0.8;
        break;
    }
    AudioSys.enemyShoot();
  }

  // ---------- wave scripting ----------
  // A wave is a list of timed spawn events; wave ends when the list is
  // exhausted and no enemies remain.
  function buildWave(n) {
    const ev = [];
    let t = 0;
    const push = (dt, fn) => { t += dt; ev.push({ t, fn }); };

    const sineColumn = (side) => {
      const x0 = side < 0 ? 120 : W - 120;
      for (let i = 0; i < 5 + Math.min(3, n >> 1); i++) {
        push(i === 0 ? 0 : 0.35, () =>
          enemies.push(makeEnemy("fighter", x0, -40, patterns.sine(x0, 80, 120, 2.2))));
      }
    };
    const droneV = () => {
      push(0, () => {
        for (let i = 0; i < 7; i++) {
          const off = Math.abs(i - 3);
          const x = W / 2 + (i - 3) * 48;
          enemies.push(makeEnemy("drone", x, -30 - off * 34, patterns.drift(150, 30)));
        }
      });
    };
    const droneLoops = (side) => {
      const x0 = side < 0 ? 140 : W - 140;
      for (let i = 0; i < 6; i++) {
        push(i === 0 ? 0 : 0.28, () =>
          enemies.push(makeEnemy("drone", x0, -30, patterns.loop(x0, 160))));
      }
    };
    const bomberRow = () => {
      push(0, () => {
        const count = 2 + Math.min(2, n >> 2);
        for (let i = 0; i < count; i++) {
          const x = W * (i + 1) / (count + 1);
          enemies.push(makeEnemy("bomber", x, -40, patterns.drift(55, 14)));
        }
      });
    };
    const swoopers = (dir) => {
      const x0 = dir > 0 ? -30 : W + 30;
      for (let i = 0; i < 4 + Math.min(3, n >> 1); i++) {
        push(i === 0 ? 0 : 0.3, () => {
          const e = makeEnemy("fighter", x0, -20, patterns.swoop(dir, 150));
          enemies.push(e);
        });
      }
    };
    const divers = () => {
      for (let i = 0; i < 3 + Math.min(4, n >> 1); i++) {
        push(i === 0 ? 0 : 0.55, () =>
          enemies.push(makeEnemy("fighter", 60 + Math.random() * (W - 120), -30, patterns.dive(90))));
      }
    };
    const turretPair = () => {
      push(0, () => {
        enemies.push(makeEnemy("turret", 90, -40, patterns.drift(42, 0)));
        enemies.push(makeEnemy("turret", W - 90, -40, patterns.drift(42, 0)));
      });
    };

    const menu = [sineColumn, droneV, droneLoops, bomberRow, swoopers, divers, turretPair];
    if (n % 5 === 0) {
      push(1.0, spawnBoss);
      return ev;
    }
    const groups = 2 + Math.min(4, Math.floor(n / 2));
    let side = Math.random() < 0.5 ? -1 : 1;
    for (let gIdx = 0; gIdx < groups; gIdx++) {
      let pool;
      if (n === 1) pool = [sineColumn, droneV, swoopers];
      else if (n === 2) pool = [sineColumn, droneV, swoopers, droneLoops, divers];
      else pool = menu;
      const g = pool[(Math.random() * pool.length) | 0];
      g(side);
      side = -side;
      push(2.6 + Math.random() * 1.4, () => {});
    }
    return ev;
  }

  // ---------- boss ----------
  function spawnBoss() {
    boss = {
      x: W / 2, y: -140, r: 44,
      hp: 90 + wave * 14, maxHp: 90 + wave * 14,
      t: 0, animT: 0, phaseT: 0, entering: true,
      fireT: 1.5, ringPhase: 0, flash: 0, dying: 0,
    };
    AudioSys.bigExplode();
    shake = Math.max(shake, 6);
  }
  function updateBoss(dt) {
    const b = boss;
    b.t += dt; b.animT += dt; b.flash = Math.max(0, b.flash - dt);
    if (b.dying > 0) {
      b.dying -= dt;
      if (Math.random() < 0.3) {
        boom(b.x + (Math.random() - 0.5) * 90, b.y + (Math.random() - 0.5) * 100, 1 + Math.random());
        AudioSys.explode();
      }
      shake = Math.max(shake, 3);
      if (b.dying <= 0) {
        boom(b.x, b.y, 2.2);
        AudioSys.bigExplode();
        addScore(5000);
        floaters.push({ x: b.x, y: b.y, txt: "5000", t: 1.5, c: "#ffd75f" });
        dropPowerup(b.x, b.y, true);
        boss = null;
      }
      return;
    }
    if (b.entering) {
      b.y += 70 * dt;
      if (b.y >= 120) b.entering = false;
      return;
    }
    b.x = W / 2 + Math.sin(b.t * 0.55) * 150;
    b.y = 120 + Math.sin(b.t * 1.1) * 26;
    b.fireT -= dt;
    if (b.fireT <= 0) {
      const low = b.hp < b.maxHp * 0.45;
      b.phaseT++;
      if (b.phaseT % 3 === 0) {
        ringShot(b.x, b.y + 30, low ? 14 : 10, 150, b.ringPhase);
        b.ringPhase += 0.35;
      } else {
        fanShot(b.x - 30, b.y + 40, low ? 4 : 3, 0.22, 220);
        fanShot(b.x + 30, b.y + 40, low ? 4 : 3, 0.22, 220);
      }
      AudioSys.enemyShoot();
      b.fireT = (low ? 1.0 : 1.5) / diff();
    }
  }
  function drawBoss() {
    const b = boss;
    const frames = ATLAS.boss;
    const idx = Math.floor(b.animT * 6) % frames.length;
    if (b.dying > 0 && Math.floor(b.dying * 12) % 2 === 0) {
      spr(ATLAS.bossDeath, b.x, b.y, { scale: 1.3 });
    } else {
      spr(frames[idx], b.x, b.y, { scale: 1.3, alpha: b.flash > 0 ? 0.55 : 1 });
    }
    if (!b.entering && b.dying <= 0) {
      // health bar
      const bw = 300, bh = 10, bx = (W - bw) / 2, by = 34;
      ctx.fillStyle = "#200";
      ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.fillStyle = "#e33";
      ctx.fillRect(bx, by, bw * Math.max(0, b.hp / b.maxHp), bh);
      ctx.strokeStyle = "#822";
      ctx.strokeRect(bx - 2.5, by - 2.5, bw + 5, bh + 5);
    }
  }

  // ---------- powerups ----------
  function dropPowerup(x, y, guaranteed = false) {
    const roll = Math.random();
    if (!guaranteed && roll > 0.35) {
      if (roll > 0.8) powerups.push({ x, y, kind: "gem", rect: ATLAS.pickups.gem, vy: 90 });
      return;
    }
    const table = ["rapid", "spread", "shield", "bomb"];
    const kind = table[(Math.random() * table.length) | 0];
    powerups.push({ x, y, kind, rect: ATLAS.powerups[kind], vy: 70, t: 0 });
  }
  function updatePowerups(dt) {
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.t = (p.t || 0) + dt;
      p.y += p.vy * dt;
      p.x += Math.sin(p.t * 2.2) * 30 * dt;
      if (p.y > H + 30) { powerups.splice(i, 1); continue; }
      if (player.alive && Math.hypot(p.x - player.x, p.y - player.y) < 30) {
        powerups.splice(i, 1);
        applyPowerup(p.kind);
      }
    }
  }
  function applyPowerup(kind) {
    let txt = "", c = "#8cf";
    switch (kind) {
      case "rapid": player.rapid = Math.min(3, player.rapid + 1); txt = "RAPID FIRE"; c = "#f66"; break;
      case "spread": player.sprd = Math.min(2, player.sprd + 1); txt = "SPREAD SHOT"; c = "#fc6"; break;
      case "shield": player.shield = true; txt = "SHIELD"; c = "#6cf"; break;
      case "bomb": player.bombs = Math.min(5, player.bombs + 1); txt = "+BOMB"; c = "#c8f"; break;
      case "gem": addScore(500); txt = "500"; c = "#8cf"; break;
    }
    AudioSys.powerup();
    floaters.push({ x: player.x, y: player.y - 42, txt, t: 1.1, c });
  }
  function drawPowerups() {
    for (const p of powerups) {
      const pulse = 0.85 + Math.sin((p.t || 0) * 6) * 0.15;
      spr(p.rect, p.x, p.y, { scale: 0.62 * pulse });
    }
  }

  // ---------- player ----------
  function updatePlayer(dt) {
    if (!player.alive) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0 && lives >= 0) {
        player.alive = true;
        player.x = W / 2; player.y = H - 90;
        player.invuln = 2.5;
        player.rapid = Math.max(0, player.rapid - 1);
        player.sprd = 0; player.shield = false;
      }
      return;
    }
    const a = axis();
    const len = Math.hypot(a.x, a.y) || 1;
    player.x += (a.x / len) * player.speed * dt;
    player.y += (a.y / len) * player.speed * dt;
    player.x = Math.max(22, Math.min(W - 22, player.x));
    player.y = Math.max(40, Math.min(H - 34, player.y));
    player.invuln = Math.max(0, player.invuln - dt);
    player.animT += dt;
    player.bank = a.x;

    // firing
    player.fireCd -= dt;
    if (firing() && player.fireCd <= 0) {
      const cd = 0.21 * Math.pow(0.72, player.rapid);
      player.fireCd = cd;
      playerBullets.push({ x: player.x, y: player.y - 34, vx: 0, vy: -620, rect: ATLAS.bullets.beam, r: 6, dmg: 1 });
      if (player.sprd >= 1) {
        for (const s of [-1, 1]) {
          playerBullets.push({ x: player.x + s * 14, y: player.y - 22, vx: s * 130, vy: -560, rect: ATLAS.bullets.spread, r: 5, dmg: 1 });
        }
      }
      if (player.sprd >= 2) {
        for (const s of [-1, 1]) {
          playerBullets.push({ x: player.x + s * 20, y: player.y - 14, vx: s * 260, vy: -500, rect: ATLAS.bullets.spread, r: 5, dmg: 1 });
        }
      }
      AudioSys.shoot();
    }

    // bomb
    if (took("KeyX") && player.bombs > 0) {
      player.bombs--;
      AudioSys.bomb();
      shake = 10;
      enemyBullets = [];
      for (const e of enemies) { e.hp -= 6; e.flash = 0.15; }
      if (boss && boss.dying <= 0 && !boss.entering) { boss.hp -= 12; boss.flash = 0.2; }
      explosions.push({ x: player.x, y: player.y - 60, t: 0, scale: 3 });
    }
  }
  function killPlayer() {
    if (player.invuln > 0 || !player.alive) return;
    if (player.shield) {
      player.shield = false;
      player.invuln = 1.2;
      AudioSys.hit();
      floaters.push({ x: player.x, y: player.y - 40, txt: "SHIELD DOWN", t: 1, c: "#6cf" });
      return;
    }
    player.alive = false;
    lives--;
    AudioSys.playerDie();
    boom(player.x, player.y, 1.6);
    shake = 12;
    if (lives < 0) {
      state = "gameover";
      AudioSys.stopMusic();
    } else {
      player.respawnTimer = 1.4;
    }
  }
  function drawPlayer() {
    if (!player.alive) return;
    const blink = player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0;
    if (blink) return;
    let rect;
    if (player.bank < 0) rect = ATLAS.player.left;
    else if (player.bank > 0) rect = ATLAS.player.right;
    else rect = ATLAS.player.thrust[Math.floor(player.animT * 12) % ATLAS.player.thrust.length];
    spr(rect, player.x, player.y, { scale: 0.85 });
    if (player.shield) {
      ctx.save();
      ctx.strokeStyle = "rgba(100, 190, 255, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 32 + Math.sin(player.animT * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- bullets ----------
  function updateBullets(dt) {
    for (let i = playerBullets.length - 1; i >= 0; i--) {
      const b = playerBullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -40 || b.x < -20 || b.x > W + 20) { playerBullets.splice(i, 1); continue; }
      let hit = false;
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r) {
          e.hp -= b.dmg; e.flash = 0.08;
          hit = true;
          AudioSys.hit();
          break;
        }
      }
      if (!hit && boss && !boss.entering && boss.dying <= 0 &&
          Math.hypot(b.x - boss.x, b.y - boss.y) < boss.r + b.r) {
        boss.hp -= b.dmg; boss.flash = 0.06;
        hit = true;
        AudioSys.hit();
        if (boss.hp <= 0) boss.dying = 2.2;
      }
      if (hit) playerBullets.splice(i, 1);
    }
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > H + 30 || b.y < -30 || b.x < -20 || b.x > W + 20) { enemyBullets.splice(i, 1); continue; }
      if (player.alive && player.invuln <= 0 &&
          Math.hypot(b.x - player.x, b.y - player.y) < player.r + b.r) {
        enemyBullets.splice(i, 1);
        killPlayer();
      }
    }
  }
  function drawBullets() {
    for (const b of playerBullets) spr(b.rect, b.x, b.y, { scale: 0.8, rot: Math.atan2(b.vx, -b.vy) });
    for (const b of enemyBullets) {
      const rot = b.rect === ATLAS.bullets.bolt ? Math.atan2(b.vx, -b.vy) + Math.PI : 0;
      spr(b.rect, b.x, b.y, { scale: 0.85, rot });
    }
  }

  // ---------- enemies ----------
  function updateEnemies(dt) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.t += dt; e.animT += dt; e.flash = Math.max(0, e.flash - dt);
      e.update(e, dt);
      enemyTryFire(e, dt);
      if (e.hp <= 0) {
        addScore(e.score);
        floaters.push({ x: e.x, y: e.y, txt: String(e.score), t: 0.8, c: "#fff" });
        boom(e.x, e.y, 1, e.death);
        AudioSys.explode();
        if (e.type === "bomber" || Math.random() < 0.09) dropPowerup(e.x, e.y);
        enemies.splice(i, 1);
        continue;
      }
      if (e.y > H + 60 || e.x < -80 || e.x > W + 80) { enemies.splice(i, 1); continue; }
      // ramming the player
      if (player.alive && player.invuln <= 0 &&
          Math.hypot(e.x - player.x, e.y - player.y) < e.r + player.r) {
        e.hp = 0; // dies next frame with score awarded
        killPlayer();
      }
    }
  }
  function drawEnemies() {
    for (const e of enemies) {
      const idx = Math.floor(e.animT * 7) % e.frames.length;
      spr(e.frames[idx], e.x, e.y, { alpha: e.flash > 0 ? 0.5 : 1 });
    }
  }

  // ---------- waves ----------
  function updateWaves(dt) {
    if (boss) return;
    if (waveEvents.length === 0 && enemies.length === 0) {
      waveGap -= dt;
      if (waveGap <= 0) {
        wave++;
        waveEvents = buildWave(wave);
        waveT = 0;
        waveBanner = 2;
        waveGap = 2.2;
      }
      return;
    }
    waveT += dt;
    while (waveEvents.length && waveEvents[0].t <= waveT) {
      waveEvents.shift().fn();
    }
  }

  // ---------- floaters (score popups) ----------
  function updateFloaters(dt) {
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.t -= dt; f.y -= 28 * dt;
      if (f.t <= 0) floaters.splice(i, 1);
    }
  }
  function drawFloaters() {
    ctx.textAlign = "center";
    ctx.font = "bold 13px 'Courier New', monospace";
    for (const f of floaters) {
      ctx.fillStyle = f.c;
      ctx.globalAlpha = Math.min(1, f.t * 2);
      ctx.fillText(f.txt, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- HUD ----------
  function drawHUD() {
    ctx.textAlign = "left";
    ctx.font = "bold 15px 'Courier New', monospace";
    ctx.fillStyle = "#cfe0ff";
    ctx.fillText("SCORE " + String(score).padStart(7, "0"), 10, 22);
    ctx.textAlign = "right";
    ctx.fillStyle = "#8fa5d6";
    ctx.fillText("HI " + String(hiScore).padStart(7, "0"), W - 10, 22);
    // lives
    for (let i = 0; i < Math.max(0, lives); i++) {
      spr(ATLAS.player.idle, 20 + i * 26, H - 18, { scale: 0.34 });
    }
    // bombs
    ctx.textAlign = "right";
    ctx.fillStyle = "#d9b3ff";
    ctx.fillText("BOMB x" + player.bombs, W - 10, H - 12);
    // wave banner
    if (waveBanner > 0 && !boss) {
      ctx.textAlign = "center";
      ctx.font = "bold 30px 'Courier New', monospace";
      ctx.fillStyle = `rgba(220,235,255,${Math.min(1, waveBanner)})`;
      ctx.fillText(wave % 5 === 0 ? "!! BOSS !!" : "WAVE " + wave, W / 2, H / 2 - 40);
    }
    if (AudioSys.muted) {
      ctx.textAlign = "left";
      ctx.font = "bold 12px 'Courier New', monospace";
      ctx.fillStyle = "#546";
      ctx.fillText("MUTED", 10, H - 12);
    }
  }

  // ---------- title / game over ----------
  let titleT = 0;
  function drawTitle(dt) {
    titleT += dt;
    updateBackground(dt, 0.5);
    drawBackground();
    ctx.textAlign = "center";
    ctx.font = "bold 52px 'Courier New', monospace";
    ctx.fillStyle = "#6db2ff";
    ctx.fillText("STARFIRE", W / 2, 200);
    ctx.font = "bold 15px 'Courier New', monospace";
    ctx.fillStyle = "#8fa5d6";
    ctx.fillText("A CLASSIC ARCADE SHOOTER", W / 2, 232);
    spr(ATLAS.player.thrust[Math.floor(titleT * 10) % 5], W / 2, 340 + Math.sin(titleT * 1.4) * 10);
    // enemy lineup
    const lineup = [["fighter", 100], ["bomber", 300], ["drone", 150], ["turret", 250]];
    lineup.forEach(([type, pts], i) => {
      const x = W / 2 - 135 + i * 90;
      const frames = ENEMY_DEFS[type].frames;
      spr(frames[Math.floor(titleT * 6 + i) % frames.length], x, 450, { scale: 0.8 });
      ctx.font = "bold 12px 'Courier New', monospace";
      ctx.fillStyle = "#aab";
      ctx.fillText(pts + " PTS", x, 495);
    });
    if (Math.floor(titleT * 2) % 2 === 0) {
      ctx.font = "bold 20px 'Courier New', monospace";
      ctx.fillStyle = "#e8eeff";
      ctx.fillText("PRESS SPACE TO START", W / 2, 580);
    }
    ctx.font = "bold 14px 'Courier New', monospace";
    ctx.fillStyle = "#667";
    ctx.fillText("HI-SCORE " + String(hiScore).padStart(7, "0"), W / 2, 630);
    if (took("Space") || took("Enter")) {
      resetGame();
      state = "playing";
      AudioSys.startMusic();
    }
  }

  function drawGameOver(dt) {
    updateBackground(dt, 0.4);
    drawBackground();
    updateExplosions(dt);
    drawExplosions();
    drawEnemies();
    drawHUD();
    ctx.textAlign = "center";
    ctx.font = "bold 44px 'Courier New', monospace";
    ctx.fillStyle = "#ff5555";
    ctx.fillText("GAME OVER", W / 2, 300);
    ctx.font = "bold 18px 'Courier New', monospace";
    ctx.fillStyle = "#cfe0ff";
    ctx.fillText("FINAL SCORE  " + score, W / 2, 350);
    if (score >= hiScore && score > 0) {
      ctx.fillStyle = "#ffd75f";
      ctx.fillText("NEW HI-SCORE!", W / 2, 385);
    }
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.font = "bold 16px 'Courier New', monospace";
      ctx.fillStyle = "#8fa5d6";
      ctx.fillText("PRESS ENTER FOR TITLE", W / 2, 450);
    }
    if (took("Enter") || took("Space")) state = "title";
  }

  // ---------- main loop ----------
  let paused = false;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (state === "title") { drawTitle(dt); return; }
    if (state === "gameover") { drawGameOver(dt); return; }

    if (took("KeyP")) paused = !paused;
    if (paused) {
      ctx.textAlign = "center";
      ctx.font = "bold 30px 'Courier New', monospace";
      ctx.fillStyle = "#e8eeff";
      ctx.fillText("PAUSED", W / 2, H / 2);
      return;
    }

    // update
    scrollMult = boss ? 0.5 : 1;
    updateBackground(dt, scrollMult);
    updateWaves(dt);
    updatePlayer(dt);
    updateEnemies(dt);
    if (boss) updateBoss(dt);
    updateBullets(dt);
    updatePowerups(dt);
    updateExplosions(dt);
    updateFloaters(dt);
    waveBanner = Math.max(0, waveBanner - dt);
    shake = Math.max(0, shake - dt * 26);

    // draw
    ctx.save();
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBackground();
    drawPowerups();
    drawEnemies();
    if (boss) drawBoss();
    drawBullets();
    drawPlayer();
    drawExplosions();
    drawFloaters();
    ctx.restore();
    drawHUD();
  }

  // ---------- debug (only with ?debug in URL) ----------
  if (new URLSearchParams(location.search).has("debug")) {
    window.__game = {
      get state() { return { state, wave, score, lives, enemies: enemies.length, boss: boss && { hp: boss.hp, dying: boss.dying } }; },
      hurtBoss(n) { if (boss) { boss.hp -= n; if (boss.hp <= 0 && boss.dying <= 0) boss.dying = 2.2; } },
      godMode() { player.invuln = 9999; },
    };
  }

  // ---------- boot ----------
  loadSheet("sprite-sheet.png").then((c) => {
    sheet = c;
    requestAnimationFrame(frame);
  }).catch((err) => {
    ctx.fillStyle = "#f55";
    ctx.font = "16px monospace";
    ctx.fillText("Failed to load sprite-sheet.png", 20, 40);
    console.error(err);
  });
})();

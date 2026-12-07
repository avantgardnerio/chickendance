// Chicken Dance — step 1: a chicken that moves like a cartoon chicken.
// Scale: 1 ft ≈ 10 px. A hen is ~14 px tall; a flap-hop clears ~60 px (6 ft).
import { sfx, toggleMute, unlockAudio } from './audio';

const W = 384;
const H = 216;
const GROUND = 180;
const WORLD_W = 3200;
const GRAVITY = 900;

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d')!;
ctx.imageSmoothingEnabled = false;

const stage = document.getElementById('stage')!;
const scoreEl = document.getElementById('score')!;
const staminaEl = document.getElementById('staminaFill')!;
const eggsEl = document.getElementById('eggs')!;
const eggMeterEl = document.getElementById('eggMeter')!;
const eggFillEl = document.getElementById('eggFill')!;
const bubbleEl = document.getElementById('bubble')!;
let scale = 1;

function fit() {
  const s = (scale = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H))));
  stage.style.width = `${W * s}px`;
  stage.style.height = `${H * s}px`;
  stage.style.top = `${Math.floor((innerHeight - H * s) / 2)}px`;
  stage.style.setProperty('--fs', `${Math.max(12, s * 5)}px`);
}
addEventListener('resize', fit);
fit();

// ---------- input ----------
const keys = new Set<string>();
const pressed = new Set<string>();
addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
const held = (...codes: string[]) => codes.some((c) => keys.has(c));
const tapped = (...codes: string[]) => codes.some((c) => pressed.has(c));

// ---------- pixel helpers ----------
function rect(x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
  ctx.fillStyle = c;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.5))));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2 + 1, 1);
  }
}

// ---------- chicken ----------
type Pal = { body: string; shade: string; wing: string };
const BUFF: Pal = { body: '#e9b65a', shade: '#c48a35', wing: '#a86f24' };

const hen = {
  x: 200, y: GROUND, vx: 0, vy: 0,
  face: 1, onGround: true, flat: false,
  flaps: 0, stamina: 1,
  headX: 0,          // head offset; holds still in world then snaps (head stabilisation)
  legT: 0, wingT: 0, flapAnim: 0,
  peckT: 0,
  food: 0,           // fills from bugs; at EGG_FOOD she can lay
  sitting: false, sitT: 0,
  sfxT: 0, idleT: 3,  // timers for repeating sounds and idle clucking
};

const EGG_FOOD = 6;
const LAY_TIME = 3;
const eggs: { x: number }[] = [];
let eggsLaid = 0;
let bubbleT = 0;

function say(text: string, secs: number) {
  bubbleEl.textContent = text;
  bubbleT = secs;
}

function updateHen(dt: number) {
  const left = held('ArrowLeft', 'KeyA');
  const right = held('ArrowRight', 'KeyD');
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const down = held('ArrowDown', 'KeyS');
  hen.flat = down && dir !== 0 && hen.stamina > 0.02;

  // sit down (hold ↓ standing still); with a full belly, sitting long enough lays an egg
  const wasSitting = hen.sitting;
  hen.sitting = down && dir === 0 && hen.onGround;
  if (hen.sitting && !wasSitting) sfx.settle();
  if (hen.sitting && hen.food >= EGG_FOOD) {
    hen.sitT += dt;
    if ((hen.sfxT -= dt) <= 0) {
      sfx.strain(hen.sitT / LAY_TIME);
      hen.sfxT = 0.3 - (hen.sitT / LAY_TIME) * 0.15;
    }
    if (hen.sitT >= LAY_TIME) {
      sfx.plop();
      sfx.eggSong();
      eggs.push({ x: hen.x - hen.face * 7 });
      eggsLaid++;
      if (hand.state === 'idle') hand.wait = 2;
      hen.food = 0;
      hen.sitT = 0;
      hen.vy = -120; // proud little pop up
      hen.onGround = false;
      hen.sitting = false;
      say('BAWK BAWK BAGAWK!', 2);
    }
  } else {
    hen.sitT = 0;
  }
  if (hen.sitting) hen.vx = 0;

  const top = hen.flat ? 150 : 60;
  if (dir) {
    hen.face = dir;
    hen.vx += dir * (hen.onGround ? 600 : 300) * dt;
    hen.vx = Math.max(-top, Math.min(top, hen.vx));
  } else if (hen.onGround) {
    hen.vx *= Math.pow(0.0005, dt);
  }
  if (hen.flat) {
    hen.stamina = Math.max(0, hen.stamina - dt * 0.25);
    if (hen.onGround && (hen.sfxT -= dt) <= 0) { sfx.flutter(); hen.sfxT = 0.09; } // wing-assisted sprint
  }

  // hop, then flap-hop in the air
  if (tapped('Space', 'ArrowUp', 'KeyW', 'KeyZ')) {
    if (hen.onGround) {
      hen.vy = -212; // ~2.5 ft hop
      hen.onGround = false;
      hen.flaps = 0;
      sfx.hop();
    } else if (hen.flaps < 2 && hen.stamina > 0.1) {
      hen.vy = -200; // each flap adds ~2 ft → ~6 ft total
      hen.flaps++;
      hen.stamina -= 0.15;
      hen.flapAnim = 0.3;
      sfx.flap();
    }
  }
  const flutter = !hen.onGround && hen.vy > 0 && held('Space', 'ArrowUp', 'KeyW', 'KeyZ') && hen.stamina > 0;
  if (flutter) {
    hen.stamina = Math.max(0, hen.stamina - dt * 0.2);
    if ((hen.sfxT -= dt) <= 0) { sfx.flutter(); hen.sfxT = 0.1; }
  }
  hen.vy += GRAVITY * dt * (flutter ? 0.25 : 1);
  if (flutter) hen.vy = Math.min(hen.vy, 50);

  hen.x = Math.max(8, Math.min(WORLD_W - 8, hen.x + hen.vx * dt));
  hen.y += hen.vy * dt;
  if (hen.y >= GROUND) {
    if (!hen.onGround) sfx.land();
    hen.y = GROUND;
    hen.vy = 0;
    hen.onGround = true;
  }

  // the odd contented mutter when she's not busy (Q to cluck on demand)
  hen.idleT -= dt;
  if (tapped('KeyQ') || (hen.idleT <= 0 && hen.onGround && !hen.sitting)) {
    sfx.cluck();
    hen.idleT = 4 + Math.random() * 6;
  }
  if (hen.onGround && !hen.flat) hen.stamina = Math.min(1, hen.stamina + dt * 0.3);

  // peck
  if (tapped('KeyX', 'KeyJ') && hen.peckT <= 0) {
    hen.peckT = 0.25;
    sfx.peck();
    const bx = hen.x + hen.face * 9;
    for (const b of bugs) {
      if (!b.dead && Math.abs(b.x - bx) < 7 && hen.onGround) {
        b.dead = true;
        const juicy = b.kind === 'hopper' || b.kind === 'grub';
        score += juicy ? 3 : 1;
        const wasFull = hen.food >= EGG_FOOD;
        hen.food = Math.min(EGG_FOOD, hen.food + (juicy ? 2 : 1));
        sfx.gulp();
        if (hen.food >= EGG_FOOD && !wasFull) {
          say('*full* (hold ↓ to sit)', 2);
          sfx.full();
        }
      }
    }
  }
  hen.peckT -= dt;

  // head stabilisation: head stays put in world, then jerks forward
  if (hen.onGround && !hen.flat && Math.abs(hen.vx) > 5) {
    hen.headX -= hen.vx * dt * hen.face;
    if (hen.headX < -3) hen.headX = 2;
  } else {
    hen.headX += (0 - hen.headX) * Math.min(1, dt * 12);
  }
  const prevStep = Math.floor(hen.legT / Math.PI);
  hen.legT += Math.abs(hen.vx) * dt * 0.25;
  if (hen.onGround && !hen.flat && Math.floor(hen.legT / Math.PI) !== prevStep) sfx.step();
  hen.wingT += dt * 30;
  hen.flapAnim -= dt;
}

function drawChicken(x: number, y: number, face: number, p: Pal) {
  ctx.save();
  // laying: hunker down, wiggle harder as the egg gets closer
  const strain = hen.sitT / LAY_TIME;
  const wiggle = strain > 0 ? Math.round(Math.sin(hen.wingT * (0.5 + strain)) * strain * 1.5) : 0;
  ctx.translate(Math.round(x) + wiggle, Math.round(y) + (hen.sitting ? 3 : 0));
  ctx.scale(face, 1);
  const moving = Math.abs(hen.vx) > 5;

  // legs
  const leg = '#e8a317';
  if (hen.sitting) {
    // tucked under the fluff
  } else if (hen.onGround) {
    const s = moving ? Math.round(Math.sin(hen.legT) * 2) : 0;
    rect(-2 + s, -4, 1, 4, leg); rect(-2 + s, -1, 3, 1, leg);
    rect(1 - s, -4, 1, 4, leg); rect(1 - s, -1, 3, 1, leg);
  } else {
    rect(-2, -4, 1, 2, leg); rect(1, -4, 1, 2, leg); // tucked
  }

  const pecking = hen.peckT > 0;
  if (hen.flat) {
    // head down, tail up, wings out: a feathered torpedo
    ellipse(-1, -7, 7, 3, p.body);
    rect(-9, -12, 2, 4, p.shade); rect(-10, -13, 2, 2, p.shade); rect(-7, -11, 2, 3, p.shade);
    const wy = Math.round(Math.sin(hen.wingT) * 3);
    ellipse(-2, -9 + wy, 4, 1, p.wing);
    rect(6, -8, 4, 3, p.body);
    rect(10, -7, 2, 1, '#f0c040');
    rect(8, -8, 1, 1, '#111');
    rect(6, -9, 3, 1, '#d42c2c');
  } else {
    if (hen.sitting) ellipse(-1, -5, 7, 2, p.body); // fluffed-out skirt
    ellipse(-1, -8, 6, 4, p.body);
    ellipse(-1, -6, 5, 2, p.shade);
    // tail
    rect(-8, -14, 2, 5, p.shade); rect(-9, -15, 2, 2, p.shade); rect(-6, -12, 2, 3, p.body);
    // wing
    if (!hen.onGround) {
      const up = hen.flapAnim > 0 ? Math.sin(hen.wingT) > 0 : Math.sin(hen.wingT * 0.6) > 0;
      if (up) ellipse(-2, -14, 3, 3, p.wing);
      else ellipse(-2, -6, 4, 2, p.wing);
    } else {
      ellipse(-2, -8, 3, 2, p.wing);
    }
    // neck + head
    const hx = pecking ? 7 : 3 + Math.round(hen.headX);
    const hy = pecking ? -5 : -15;
    rect(3, hy + 2, 3, -hy - 8 > 0 ? -hy - 8 : 2, p.body);
    rect(hx, hy, 4, 4, p.body);
    rect(hx + 4, hy + 1, 2, 1, '#f0c040');
    rect(hx + 2, hy + 1, 1, 1, '#111');
    rect(hx, hy - 1, 3, 1, '#d42c2c'); rect(hx + 1, hy - 2, 1, 1, '#d42c2c');
    rect(hx + 3, hy + 3, 1, 2, '#d42c2c');
  }
  ctx.restore();
}

// ---------- bugs ----------
type Bug = { x: number; y: number; vx: number; vy: number; kind: 'worm' | 'beetle' | 'hopper' | 'grub'; t: number; dead: boolean };
const bugs: Bug[] = [];
function spawnBug() {
  const kinds: Bug['kind'][] = ['worm', 'beetle', 'hopper'];
  bugs.push({
    x: 20 + Math.random() * (WORLD_W - 40), y: GROUND, vx: 0, vy: 0,
    kind: kinds[Math.floor(Math.random() * 3)], t: Math.random() * 10, dead: false,
  });
}
for (let i = 0; i < 40; i++) spawnBug();

function updateBugs(dt: number) {
  for (const b of bugs) {
    b.t += dt;
    if (b.kind === 'beetle') b.x += Math.sin(b.t * 0.7) * 8 * dt;
    if (b.kind === 'hopper' || b.kind === 'grub') {
      // grasshoppers spring away when a chicken gets close
      if (b.kind === 'hopper' && b.y >= GROUND && Math.abs(b.x - hen.x) < 30 && Math.random() < dt * 3) {
        b.vy = -150;
        b.vx = (b.x > hen.x ? 1 : -1) * 70;
      }
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y = Math.min(GROUND, b.y + b.vy * dt);
      if (b.y >= GROUND) { b.vx = 0; b.vy = 0; }
    }
    b.x = Math.max(4, Math.min(WORLD_W - 4, b.x));
  }
  for (let i = bugs.length - 1; i >= 0; i--) if (bugs[i].dead) bugs.splice(i, 1);
  if (bugs.length < 40 && Math.random() < dt) spawnBug();
}

// ---------- the hand of the farmer ----------
const HAND_TOP = -70;
const hand = {
  state: 'idle' as 'idle' | 'down' | 'grab' | 'up',
  x: 0, y: HAND_TOP, t: 0,
  egg: null as { x: number } | null,
  holding: false,
  wait: 0,
};

function updateHand(dt: number) {
  hand.t += dt;
  switch (hand.state) {
    case 'idle':
      if (eggs.length && (hand.wait -= dt) <= 0) {
        hand.egg = eggs[0];
        hand.x = hand.egg.x;
        hand.state = 'down';
        hand.t = 0;
        sfx.handWhoosh();
      }
      break;
    case 'down': {
      // slow, deliberate descent with a little hesitation halfway
      const target = GROUND - 4;
      const speed = hand.y < 40 ? 160 : 70;
      hand.y = Math.min(target, hand.y + speed * dt);
      if (hand.y >= target) { hand.state = 'grab'; hand.t = 0; }
      break;
    }
    case 'grab':
      if (!hand.holding && hand.t > 0.25 && hand.egg) {
        eggs.splice(eggs.indexOf(hand.egg), 1);
        hand.holding = true;
        sfx.handGrab();
      }
      if (hand.t > 0.6) {
        sfx.grubsDrop();
        sfx.handAway();
        for (let i = 0; i < 4; i++) {
          bugs.push({
            x: hand.x, y: GROUND - 14, vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 80,
            kind: 'grub', t: 0, dead: false,
          });
        }
        hand.state = 'up';
      }
      break;
    case 'up':
      hand.y -= 130 * dt;
      if (hand.y <= HAND_TOP) {
        hand.y = HAND_TOP;
        hand.state = 'idle';
        hand.holding = false;
        hand.egg = null;
        hand.wait = 1;
      }
      break;
  }
}

// y is the fingertip line; the arm reaches up off-screen
function drawHand() {
  if (hand.state === 'idle') return;
  const x = Math.round(hand.x);
  const y = Math.round(hand.y);
  const skin = '#f2c29b', shade = '#d9a27a', knuckle = '#c48a62';
  const closed = hand.state === 'grab' && hand.t > 0.25 || hand.state === 'up';
  // flannel sleeve
  for (let sy = y - 30; sy > -10; sy -= 4) {
    rect(x - 9, sy - 4, 18, 4, ((sy / 4) | 0) % 2 ? '#b8322a' : '#8a1f1a');
  }
  rect(x - 9, y - 32, 18, 3, '#f0e6d0'); // cuff
  // wrist + palm
  rect(x - 7, y - 29, 14, 8, skin);
  if (closed) {
    rect(x - 8, y - 21, 16, 10, skin);
    rect(x - 8, y - 13, 16, 2, shade);
    for (let i = 0; i < 4; i++) rect(x - 7 + i * 4, y - 19, 1, 6, knuckle);
    rect(x + 8, y - 20, 3, 6, shade); // thumb wrapped round
    if (hand.holding) ellipse(x, y - 10, 2, 2, '#fff6dc'); // egg peeking out the bottom
  } else {
    rect(x - 8, y - 21, 16, 7, skin);
    // four fingers reaching down, slightly spread
    for (let i = 0; i < 4; i++) {
      const fx = x - 8 + i * 4 + (i - 1.5);
      rect(fx, y - 14, 3, 13 - Math.abs(i - 1.5), skin);
      rect(fx + 2, y - 14, 1, 13 - Math.abs(i - 1.5), shade);
    }
    rect(x + 8, y - 22, 3, 3, skin); rect(x + 10, y - 20, 3, 6, skin); // thumb out
  }
}

function drawBug(b: Bug) {
  if (b.kind === 'worm') {
    const peek = Math.sin(b.t * 2) > -0.3;
    if (peek) { rect(b.x, b.y - 3, 1, 3, '#d98b8b'); rect(b.x + 1, b.y - 2, 1, 2, '#c97474'); }
    rect(b.x - 1, b.y, 4, 1, '#5a3a22');
  } else if (b.kind === 'beetle') {
    rect(b.x - 1, b.y - 2, 3, 2, '#2b2f4a'); rect(b.x + 2, b.y - 2, 1, 1, '#111');
  } else if (b.kind === 'grub') {
    const wig = Math.sin(b.t * 6) > 0 ? 1 : 0;
    rect(b.x - 2, b.y - 2 + wig, 2, 2, '#f3dfa2'); rect(b.x, b.y - 2, 2, 2, '#e6c977');
    rect(b.x + 2, b.y - 2 + wig, 1, 2, '#f3dfa2');
  } else {
    rect(b.x - 2, b.y - 2, 4, 1, '#6aa84f'); rect(b.x - 1, b.y - 3, 2, 1, '#93c47d');
    rect(b.x - 2, b.y - 1, 1, 1, '#38761d'); rect(b.x + 1, b.y - 1, 1, 1, '#38761d');
  }
}

// ---------- world ----------
let camX = 0;
let score = 0;

function drawWorld() {
  // sky
  rect(0, 0, W, H, '#8fd3ff');
  rect(0, 120, W, 60, '#b5e3ff');
  // distant hills (parallax)
  ctx.fillStyle = '#7cbf6a';
  for (let i = -1; i < 6; i++) {
    const hx = i * 120 - ((camX * 0.3) % 120);
    ellipse(hx + 60, GROUND - 4, 70, 26, '#7cbf6a');
  }
  // fence posts (parallax 0.7)
  for (let i = -1; i < 14; i++) {
    const fx = i * 32 - ((camX * 0.7) % 32);
    rect(fx, GROUND - 22, 3, 22, '#9b7b52');
  }
  rect(0, GROUND - 18, W, 2, '#b08d5e');
  rect(0, GROUND - 10, W, 2, '#b08d5e');
  // ground
  rect(0, GROUND, W, H - GROUND, '#6b4a2b');
  rect(0, GROUND, W, 3, '#5aa02c');
  for (let i = 0; i < 40; i++) {
    const gx = ((i * 53 - camX) % W + W) % W;
    rect(gx, GROUND - 2, 1, 2, '#4c8c22');
  }
}

// HUD text lives in the DOM so it stays crisp over the pixel-scaled canvas
let shownScore = -1;
function drawHud() {
  if (score !== shownScore) scoreEl.textContent = String((shownScore = score));
  staminaEl.style.width = `${Math.round(hen.stamina * 100)}%`;
  eggsEl.textContent = String(eggsLaid);
  eggFillEl.style.width = `${Math.round((hen.food / EGG_FOOD) * 100)}%`;
  eggMeterEl.classList.toggle('ready', hen.food >= EGG_FOOD);
  if (bubbleT > 0) {
    bubbleEl.style.display = 'block';
    bubbleEl.style.left = `${(hen.x - camX) * scale}px`;
    bubbleEl.style.top = `${(hen.y - 26) * scale}px`;
  } else {
    bubbleEl.style.display = 'none';
  }
}

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  updateHen(dt);
  updateBugs(dt);
  updateHand(dt);
  bubbleT -= dt;
  pressed.clear();
  camX += (hen.x - W / 2 - camX) * Math.min(1, dt * 6);
  camX = Math.max(0, Math.min(WORLD_W - W, camX));

  drawWorld();
  ctx.save();
  ctx.translate(-Math.round(camX), 0);
  for (const b of bugs) drawBug(b);
  for (const e of eggs) {
    ellipse(e.x, GROUND - 3, 2, 3, '#fff6dc');
    rect(e.x - 1, GROUND - 5, 1, 1, '#fff');
  }
  ellipse(hen.x, GROUND + 1, 5, 1, '#0003'); // shadow
  drawChicken(hen.x, hen.y, hen.face, BUFF);
  if (hen.sitT > 0) {
    rect(hen.x - 8, hen.y - 24, 16, 2, '#0006');
    rect(hen.x - 8, hen.y - 24, 16 * (hen.sitT / LAY_TIME), 2, '#fff');
  }
  drawHand();
  ctx.restore();
  drawHud();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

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
const heartsEl = document.getElementById('hearts')!;
const flockEl = document.getElementById('flock')!;
const clockEl = document.getElementById('clock')!;
const overEl = document.getElementById('over')!;
const overTitleEl = document.getElementById('overTitle')!;
const overStatsEl = document.getElementById('overStats')!;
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

// everything drawChicken needs; the player and the flock both have these
type Bird = {
  x: number; y: number; vx: number; vy: number;
  face: number; onGround: boolean; flat: boolean;
  headX: number;     // head offset; holds still in world then snaps (head stabilisation)
  legT: number; wingT: number; flapAnim: number;
  peckT: number; sitting: boolean; sitT: number; hurtT: number;
  pal: Pal;
};

const hen = {
  x: 660, y: GROUND, vx: 0, vy: 0,
  face: 1, onGround: true, flat: false,
  flaps: 0, stamina: 1,
  headX: 0,
  legT: 0, wingT: 0, flapAnim: 0,
  peckT: 0,
  food: 0,           // fills from bugs; at EGG_FOOD she can lay
  sitting: false, sitT: 0,
  sfxT: 0, idleT: 3,  // timers for repeating sounds and idle clucking
  hearts: 3, hurtT: 0,
  pal: BUFF,
};
let gameOver = false;

const EGG_FOOD = 6;
const LAY_TIME = 3;
// eggs in the nest box are left alone by the farmer and hatch
type Egg = { x: number; nest: boolean; t: number };
const eggs: Egg[] = [];
const HATCH_TIME = 20;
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
      const nest = inNest(hen.x);
      eggs.push({ x: nest ? NEST.x0 + 6 + eggs.filter((e) => e.nest).length * 5 : hen.x - hen.face * 7, nest, t: 0 });
      eggsLaid++;
      if (hand.state === 'idle') hand.wait = 2;
      hen.food = 0;
      hen.sitT = 0;
      hen.vy = -120; // proud little pop up
      hen.onGround = false;
      hen.sitting = false;
      say(nest ? 'BAWK! (she’ll keep this one)' : 'BAWK BAWK BAGAWK!', 2);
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
    if (tapped('KeyQ')) rallyFlock();
  }
  if (hen.onGround && !hen.flat) hen.stamina = Math.min(1, hen.stamina + dt * 0.3);

  // peck
  if (tapped('KeyX', 'KeyJ') && hen.peckT <= 0) {
    hen.peckT = 0.25;
    sfx.peck();
    const bx = hen.x + hen.face * 9;
    // a brave hen can peck a raccoon on the nose — and make it drop a flockmate
    for (const r of raccoons) {
      const reach = r.carry ? 18 : 12;
      if (r.state !== 'stun' && (r.state !== 'flee' || r.carry) && Math.abs(r.x - bx) < reach && hen.y > GROUND - 20) {
        if (r.carry) {
          const f = r.carry;
          f.state = 'roost';
          f.y = GROUND;
          f.vy = -150;
          say(`saved ${f.name}!`, 2);
          r.carry = null;
        }
        r.state = 'stun';
        r.t = 0;
        r.vx = Math.sign(r.x - hen.x) * 120;
        sfx.hiss();
      }
    }
    for (const b of bugs) {
      if (!b.dead && Math.abs(b.x - bx) < 7 && hen.onGround) {
        b.dead = true;
        const juicy = b.kind === 'hopper' || b.kind === 'grub';
        score += juicy ? 3 : 1;
        const wasFull = hen.food >= EGG_FOOD;
        // a bug Elvis picked out for you is the best bug
        const bonus = b.gift ? 2 : 0;
        if (b.gift) popText(b.x, GROUND - 14, '♥', '#ff7b9c');
        hen.food = Math.min(EGG_FOOD, hen.food + (juicy ? 2 : 1) + bonus);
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
  hen.hurtT -= dt;
}

function hurtHen(by: 'hawk' | 'raccoon', fromX: number) {
  if (hen.hurtT > 0 || gameOver) return;
  hen.hearts--;
  hen.hurtT = 2;
  hen.sitting = false;
  hen.sitT = 0;
  hen.vy = -200;
  hen.vx = Math.sign(hen.x - fromX || 1) * 120;
  hen.onGround = false;
  for (let i = 0; i < 12; i++) {
    feathers.push({ x: hen.x, y: hen.y - 8, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60, t: 0, c: BUFF.body });
  }
  sfx.hurt();
  if (hen.hearts <= 0) {
    gameOver = true;
    overTitleEl.textContent = by === 'hawk' ? 'Carried off by a hawk!' : 'A raccoon got you!';
    const left = flock.filter((f) => f.state !== 'gone').length;
    overStatsEl.textContent = `${score} bugs eaten · ${eggsLaid} eggs laid · ${daysSurvived} days survived · ${left}/${flock.length} of the flock safe`;
    overEl.style.display = 'flex';
    sfx.gameOver();
  } else {
    say(hen.hearts === 1 ? 'BAWK!! (one heart left!)' : 'BAWK!!', 1.5);
  }
}

function drawChicken(hen: Bird) {
  if (hen.hurtT > 0 && Math.floor(hen.hurtT * 10) % 2) return; // blink while invulnerable
  const p = hen.pal;
  ctx.save();
  // laying: hunker down, wiggle harder as the egg gets closer
  const strain = hen.sitT / LAY_TIME;
  const wiggle = strain > 0 ? Math.round(Math.sin(hen.wingT * (0.5 + strain)) * strain * 1.5) : 0;
  ctx.translate(Math.round(hen.x) + wiggle, Math.round(hen.y) + (hen.sitting ? 3 : 0));
  ctx.scale(hen.face, 1);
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
type Bug = { x: number; y: number; vx: number; vy: number; kind: 'worm' | 'beetle' | 'hopper' | 'grub'; t: number; dead: boolean; gift?: boolean };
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
  egg: null as Egg | null,
  holding: false,
  wait: 0,
};

function updateHand(dt: number) {
  hand.t += dt;
  switch (hand.state) {
    case 'idle':
      // the farmer only reaches in during daylight
      const loose = eggs.find((e) => !e.nest);
      if (loose && (hand.wait -= dt) <= 0 && darkness() < 0.3) {
        hand.egg = loose;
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

// ---------- day & night ----------
const CYCLE = 150;                       // seconds per full day
const DUSK = 90, NIGHT = 100, DAWN = 140; // night lasts DUSK..CYCLE
let clock = Number(new URLSearchParams(location.search).get('t') ?? 10) % CYCLE; // ?t=95 jumps to dusk
let daysSurvived = 0;

function darkness() {
  if (clock < DUSK) return 0;
  if (clock < NIGHT) return (clock - DUSK) / (NIGHT - DUSK);
  if (clock < DAWN) return 1;
  return 1 - (clock - DAWN) / (CYCLE - DAWN);
}

function updateClock(dt: number) {
  const before = clock;
  clock += dt;
  if (before < DUSK && clock >= DUSK) say('getting dark… raccoons soon!', 3);
  if (clock >= CYCLE) {
    clock -= CYCLE;
    daysSurvived++;
    say(`morning! day ${daysSurvived + 1}`, 2.5);
    roosterDawn();
  }
}

// ---------- hiding places ----------
const HOUSE_X = 30;                       // farmhouse spans HOUSE_X..HOUSE_X+190, porch on the right
const PORCH_X = HOUSE_X + 175;
const RUN = { x0: 330, x1: 610 };         // fenced and netted: nothing gets in
const COOP_X = 470;
const NEST = { x0: COOP_X + 10, x1: COOP_X + 40 }; // straw nest box tucked under the coop
const BUSHES = [850, 1210, 1570, 1930, 2290, 2650, 3010];

const inNest = (x: number) => x > NEST.x0 - 4 && x < NEST.x1 + 4;

const inRun = (x: number) => x > RUN.x0 && x < RUN.x1;
const inBush = (x: number) => BUSHES.some((b) => Math.abs(x - b) < 13);
const hiddenFromHawk = (b: Bird) => inRun(b.x) || (inBush(b.x) && b.y > GROUND - 6);
const safeFromRaccoon = (b: Bird) => inRun(b.x) || b.y < GROUND - 28;

// everyone a predator might go after
const prey = (): Bird[] => [hen, ...flock.filter((f) => f.state !== 'gone')];

function nearestPrey(x: number, ok: (b: Bird) => boolean): Bird | null {
  let best: Bird | null = null;
  for (const b of prey()) if (ok(b) && (!best || Math.abs(b.x - x) < Math.abs(best.x - x))) best = b;
  return best;
}

// returns the flock hen if one was snatched, so the predator can carry her off
function catchBird(b: Bird, by: 'hawk' | 'raccoon', fromX: number): FlockHen | null {
  if (b === hen) { hurtHen(by, fromX); return null; }
  const f = b as FlockHen;
  f.state = 'gone';
  for (let i = 0; i < 10; i++) {
    feathers.push({ x: f.x, y: f.y - 8, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60, t: 0, c: f.pal.body });
  }
  sfx.hurt();
  say(`${f.name} was taken!`, 2.5);
  return f;
}

// ---------- hawk ----------
type Hawk = {
  state: 'circle' | 'windup' | 'dive' | 'leave'; x: number; y: number; vx: number; vy: number; t: number;
  target: Bird; carry: FlockHen | null;
};
let hawk: Hawk | null = null;
let hawkWait = 20;

function updateHawk(dt: number) {
  if (!hawk) {
    if (darkness() < 0.2 && (hawkWait -= dt) <= 0) {
      const side = Math.random() < 0.5 ? -1 : 1;
      hawk = { state: 'circle', x: hen.x + side * 260, y: 22, vx: 0, vy: 0, t: 0, target: hen, carry: null };
      sfx.screech();
      say('hawk!', 1.5);
      scatterFlock();
      // Elvis's aerial alarm: a sharp, rising "errrrk!"
      setTimeout(() => { sfx.alarm(); popText(ROO.x, ROO.y - 24, 'ERRRK!', '#ff9a5c'); }, 400);
    }
    return;
  }
  const h = hawk;
  h.t += dt;
  switch (h.state) {
    case 'circle': {
      // lazy circles over the chickens, eyeing whoever is out in the open
      h.target = nearestPrey(h.x, (b) => !hiddenFromHawk(b)) ?? hen;
      const tx = h.target.x + Math.sin(h.t * 0.9) * 70;
      h.vx += (Math.sign(tx - h.x) * 90 - h.vx) * Math.min(1, dt * 2);
      h.x += h.vx * dt;
      h.y = 22 + Math.sin(h.t * 1.8) * 6;
      if (h.t > 5 && Math.abs(h.x - h.target.x) < 120 && !hiddenFromHawk(h.target) && Math.random() < dt * 1.5) {
        h.state = 'windup';
        h.t = 0;
        sfx.screech();
        scatterFlock();
      }
      if (h.t > 16 || darkness() > 0.3) { h.state = 'leave'; h.t = 0; }
      break;
    }
    case 'windup':
      // hangs in the air, wings flared — your cue to run for cover
      h.vx *= Math.pow(0.05, dt);
      h.x += h.vx * dt;
      h.y -= 6 * dt;
      if (h.t > 0.7) {
        h.state = 'dive';
        const dx = h.target.x - h.x, dy = h.target.y - 8 - h.y, d = Math.hypot(dx, dy);
        h.vx = (dx / d) * 230;
        h.vy = (dy / d) * 230;
      }
      break;
    case 'dive': {
      // homes in, but turns slowly enough that a quick sidestep works
      const t = h.target;
      const dx = t.x - h.x, dy = t.y - 8 - h.y, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, dt * 1.6);
      h.vx += ((dx / d) * 240 - h.vx) * k;
      h.vy += ((dy / d) * 240 - h.vy) * k;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (hiddenFromHawk(t) || (t !== hen && (t as FlockHen).state === 'gone')) {
        h.state = 'leave';
        h.t = 0;
        if (t === hen) say('phew', 1);
      } else if (d < 10) {
        h.carry = catchBird(t, 'hawk', h.x);
        h.state = 'leave';
        h.t = 0;
      } else if (h.y > GROUND - 6) {
        h.state = 'leave';
        h.t = 0;
      }
      break;
    }
    case 'leave':
      h.vy += (-140 - h.vy) * Math.min(1, dt * 3);
      h.vx += (Math.sign(h.vx || 1) * 150 - h.vx) * Math.min(1, dt * 2);
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.y < -40) {
        hawk = null;
        hawkWait = 15 + Math.random() * 20;
      }
      break;
  }
}

function drawHawk() {
  if (!hawk) return;
  const h = hawk;
  // shadow grows sharper as she drops
  const lift = (GROUND - h.y) / GROUND;
  ellipse(h.x, GROUND + 1, Math.round(8 + lift * 8), 1, `rgba(0,0,0,${0.35 - lift * 0.2})`);

  ctx.save();
  ctx.translate(Math.round(h.x), Math.round(h.y));
  ctx.scale(h.vx < 0 ? -1 : 1, 1);
  const brown = '#6b4226', dark = '#4a2c18', belly = '#eadfc4', tail = '#b5552b';
  const tucked = h.state === 'dive';
  if (tucked) {
    ctx.rotate(Math.atan2(h.vy, Math.abs(h.vx)));
    ellipse(0, 0, 7, 2, brown);
    rect(-10, -1, 4, 3, tail);
    rect(-5, -3, 8, 2, dark); // wings folded back
  } else {
    const flap = h.state === 'windup' ? -5 : Math.round(Math.sin(h.t * (h.state === 'leave' ? 14 : 3)) * 3);
    // broad wings with fingered tips (seen side-on, so both wings fan out front and back)
    rect(-4, -2 + flap, 9, 2, brown);
    rect(-14, -1 + flap, 10, 2, brown); rect(5, -1 + flap, 10, 2, brown);
    rect(-17, flap, 3, 1, dark); rect(15, flap, 3, 1, dark);
    rect(-16, 1 + flap, 2, 1, dark); rect(14, 1 + flap, 2, 1, dark);
    ellipse(0, 0, 6, 2, brown);
    rect(-2, 1, 6, 1, belly);
    rect(-10, -1, 4, 3, tail);
    if (h.state === 'windup' || h.carry) { rect(-1, 3, 1, 2, '#e8a317'); rect(2, 3, 1, 2, '#e8a317'); } // talons out
  }
  rect(5, -2, 3, 3, dark);
  rect(8, -1, 1, 2, '#e8c040'); // hooked beak
  rect(6, -2, 1, 1, '#ffde59');
  ctx.restore();
  if (h.carry) dangle(h.carry, h.x, h.y + 18);
}

// a snatched hen, flapping helplessly as she's carried off
function dangle(f: FlockHen, x: number, y: number) {
  f.x = x; f.y = y; f.onGround = false; f.flapAnim = 1; f.sitting = false; f.flat = false;
  f.wingT += 0.5;
  drawBird(f);
}

// ---------- raccoons ----------
type Raccoon = {
  state: 'prowl' | 'chase' | 'stun' | 'flee'; x: number; vx: number; t: number; face: number; legT: number; goal: number;
  target: Bird; carry: FlockHen | null;
  fleeDir: number;   // 0 until something sends it running
};
const raccoons: Raccoon[] = [];
let raccoonWait = 3;

function keepOutOfRun(r: Raccoon) {
  if (r.x > RUN.x0 - 6 && r.x < RUN.x1 + 6) {
    r.x = r.x < (RUN.x0 + RUN.x1) / 2 ? RUN.x0 - 6 : RUN.x1 + 6;
    r.vx = 0;
  }
}

function updateRaccoons(dt: number) {
  const night = darkness() > 0.7;
  if (night && raccoons.length < 2 && (raccoonWait -= dt) <= 0) {
    let side = Math.random() < 0.5 ? -1 : 1;
    let x = hen.x + side * (W / 2 + 40);
    if (x < 10 || x > WORLD_W - 10 || inRun(x)) { side = -side; x = hen.x + side * (W / 2 + 40); }
    x = Math.max(10, Math.min(WORLD_W - 10, x));
    raccoons.push({ state: 'prowl', x, vx: 0, t: 0, face: -side, legT: 0, goal: hen.x, target: hen, carry: null, fleeDir: 0 });
    raccoonWait = 8 + Math.random() * 8;
    sfx.chitter();
  }

  for (const r of raccoons) {
    r.t += dt;
    if (!night && r.state !== 'flee') { r.state = 'flee'; r.t = 0; }
    const toHen = r.target.x - r.x;
    switch (r.state) {
      case 'prowl': {
        // eggs left out overnight are fair game
        const egg = eggs.find((e) => !e.nest && Math.abs(e.x - r.x) < 90);
        if (egg) r.goal = egg.x;
        else if (Math.abs(r.goal - r.x) < 4) r.goal = r.x + (Math.random() - 0.5) * 200;
        r.vx = Math.sign(r.goal - r.x) * 28;
        if (egg && Math.abs(egg.x - r.x) < 4) {
          eggs.splice(eggs.indexOf(egg), 1);
          sfx.chitter();
        }
        const victim = nearestPrey(r.x, (b) => Math.abs(b.x - r.x) < 110 && !safeFromRaccoon(b));
        if (victim) { r.target = victim; r.state = 'chase'; r.t = 0; sfx.chitter(); }
        break;
      }
      case 'chase': {
        // faster than a walking hen, slower than a sprinting one
        const t = r.target;
        r.vx = Math.sign(toHen) * 95;
        if (Math.abs(toHen) < 8 && t.y > GROUND - 24) {
          r.carry = catchBird(t, 'raccoon', r.x);
          if (r.carry) { r.state = 'flee'; r.t = 0; } // drags her off into the woods
        }
        const lost = t !== hen && (t as FlockHen).state === 'gone';
        if (r.state === 'chase' && (lost || inRun(t.x) || (r.t > 6 && Math.abs(toHen) > 150))) {
          r.state = 'prowl';
          r.goal = r.x - Math.sign(toHen) * 60;
        }
        break;
      }
      case 'stun':
        r.vx *= Math.pow(0.02, dt);
        if (r.t > 1.2) { r.state = 'prowl'; r.goal = r.x + Math.sign(r.x - hen.x) * 80; }
        break;
      case 'flee':
        if (!r.fleeDir) r.fleeDir = Math.sign(r.x - hen.x || 1);
        r.vx = r.fleeDir * 110;
        break;
    }
    r.x += r.vx * dt;
    if (r.state !== 'flee') r.x = Math.max(6, Math.min(WORLD_W - 6, r.x));
    keepOutOfRun(r);
    if (Math.abs(r.vx) > 3) r.face = Math.sign(r.vx);
    r.legT += Math.abs(r.vx) * dt * 0.3;
  }
  for (let i = raccoons.length - 1; i >= 0; i--) {
    const r = raccoons[i];
    if (r.state === 'flee' && Math.abs(r.x - camX - W / 2) > W) raccoons.splice(i, 1);
  }
}

function drawRaccoon(r: Raccoon) {
  if (r.carry) dangle(r.carry, r.x + r.face * 12, GROUND - 4);
  ctx.save();
  ctx.translate(Math.round(r.x), GROUND);
  ctx.scale(r.face, 1);
  const fur = '#7d7a76', dark = '#3b3936', light = '#c9c5bd';
  const s = Math.abs(r.vx) > 3 ? Math.round(Math.sin(r.legT) * 2) : 0;
  const hunch = r.state === 'chase' ? 1 : 0;
  // legs
  rect(-6 + s, -4, 2, 4, dark); rect(-3 - s, -4, 2, 4, dark);
  rect(4 + s, -4, 2, 4, dark); rect(7 - s, -4, 2, 4, dark);
  // ringed tail
  for (let i = 0; i < 5; i++) rect(-13 + i * 2, -9 + Math.floor(i / 2), 2, 3, i % 2 ? dark : fur);
  ellipse(0, -8 + hunch, 9, 4, fur);
  rect(-6, -12 + hunch, 12, 1, dark);
  // head with bandit mask
  const hx = 8, hy = -12 + hunch * 2;
  rect(hx, hy, 6, 5, light);
  rect(hx, hy + 1, 6, 2, dark);
  rect(hx + 6, hy + 3, 2, 2, light); rect(hx + 7, hy + 3, 1, 1, '#111');
  rect(hx, hy - 2, 2, 2, fur); rect(hx + 4, hy - 2, 2, 2, fur);
  if (r.state === 'stun') { rect(hx + 1, hy - 5, 1, 1, '#ffe14d'); rect(hx + 4, hy - 6, 1, 1, '#ffe14d'); }
  ctx.restore();
}

// drawn after the night tint so they shine through the dark
function drawRaccoonEyes() {
  for (const r of raccoons) {
    const ex = Math.round(r.x) + (r.face > 0 ? 10 : -12);
    const ey = GROUND - 11 + (r.state === 'chase' ? 2 : 0);
    rect(ex, ey, 1, 1, '#ffef7a');
    rect(ex + 2, ey, 1, 1, '#ffef7a');
  }
}

// ---------- Bernie the bernedoodle ----------
// Big fluffy farm dog. Snoozes on the porch at night, ambles around the farmyard by day,
// and goes absolutely bananas at anything that wants to eat his chickens.
const DOG_RANGE = 220;   // how far he notices trouble
const DOG_ROAM = 1400;   // he doesn't stray far from home
const dog = {
  x: PORCH_X, vx: 0, face: 1, legT: 0, t: 0,
  state: 'wander' as 'wander' | 'chase' | 'nap',
  goal: PORCH_X, pauseT: 0, barkT: 0, zzzT: 0,
};

// rescue whoever a predator is carrying
function dropCarried(f: FlockHen | null, x: number, y: number) {
  if (!f) return;
  f.state = 'roost'; // flips back to follow next frame if it's daytime
  f.x = x;
  f.y = Math.min(GROUND, y);
  f.vy = -100;
  f.onGround = false;
  say(`Bernie saved ${f.name}!`, 2.5);
}

function dogThreat(): number | null {
  if (hawk && hawk.state !== 'leave' && Math.abs(hawk.x - dog.x) < DOG_RANGE) return hawk.x;
  if (hawk && hawk.carry && Math.abs(hawk.x - dog.x) < 90) return hawk.x;
  const r = raccoons.find((r) => (r.state !== 'flee' || r.carry) && Math.abs(r.x - dog.x) < DOG_RANGE);
  return r ? r.x : null;
}

function updateDog(dt: number) {
  dog.t += dt;
  const threat = dogThreat();
  if (threat !== null) {
    if (dog.state !== 'chase') popText(dog.x, GROUND - 34, '!', '#ffd34d');
    dog.state = 'chase';
    dog.goal = Math.max(20, Math.min(DOG_ROAM + 200, threat));
  } else if (dog.state === 'chase') {
    dog.state = 'wander';
    dog.pauseT = 1;
  }

  let speed = 0;
  switch (dog.state) {
    case 'chase':
      speed = 165;
      if ((dog.barkT -= dt) <= 0) {
        sfx.woof();
        popText(dog.x + dog.face * 14, GROUND - 30, 'WOOF!', '#fff');
        dog.barkT = 0.45 + Math.random() * 0.2;
      }
      // close enough to bark in its face: predators want no part of this
      if (hawk && Math.abs(hawk.x - dog.x) < 70 && hawk.state !== 'leave') {
        hawk.state = 'leave';
        hawk.t = 0;
      }
      if (hawk && hawk.carry && Math.abs(hawk.x - dog.x) < 40) {
        dropCarried(hawk.carry, hawk.x, hawk.y + 18);
        hawk.carry = null;
      }
      for (const r of raccoons) {
        if (Math.abs(r.x - dog.x) < 30 && (r.state !== 'flee' || r.carry)) {
          dropCarried(r.carry, r.x, GROUND);
          r.carry = null;
          r.state = 'flee';
          r.fleeDir = Math.sign(r.x - dog.x || 1);
          sfx.hiss();
        }
      }
      break;
    case 'wander':
      if (darkness() > 0.5) { dog.state = 'nap'; dog.goal = PORCH_X; break; }
      if ((dog.pauseT -= dt) > 0) break; // sniffing something important
      if (Math.abs(dog.goal - dog.x) < 4) {
        dog.pauseT = 1 + Math.random() * 3;
        // sometimes he comes to see what the chickens are up to
        const visit = hen.x < DOG_ROAM && Math.random() < 0.4;
        dog.goal = visit ? hen.x + (Math.random() < 0.5 ? -30 : 30) : 60 + Math.random() * (DOG_ROAM - 60);
      }
      speed = 45;
      break;
    case 'nap':
      if (darkness() < 0.3) { dog.state = 'wander'; dog.goal = dog.x; break; }
      if (Math.abs(dog.goal - dog.x) > 4) speed = 60;
      else if ((dog.zzzT -= dt) <= 0) { popText(dog.x + dog.face * 8, GROUND - 16, 'z', '#cde'); dog.zzzT = 1.2; }
      break;
  }
  const dir = Math.sign(dog.goal - dog.x);
  const want = Math.abs(dog.goal - dog.x) > 4 ? dir * speed : 0;
  dog.vx += (want - dog.vx) * Math.min(1, dt * 5);
  dog.x += dog.vx * dt;
  if (Math.abs(dog.vx) > 5) dog.face = Math.sign(dog.vx);
  dog.legT += Math.abs(dog.vx) * dt * 0.2;
}

function drawDog() {
  ctx.save();
  ctx.translate(Math.round(dog.x), GROUND);
  ctx.scale(dog.face, 1);
  const black = '#1e1d22', curl = '#34323a', white = '#f3efe6', rust = '#a8592c';
  const napping = dog.state === 'nap' && Math.abs(dog.vx) < 5;
  if (napping) {
    // flopped on the porch, ears everywhere
    ellipse(0, -5, 13, 4, black);
    for (let i = -10; i < 10; i += 4) rect(i, -8 + (i & 2 ? 1 : 0), 2, 1, curl);
    ellipse(12, -6, 5, 3, black);
    rect(15, -5, 5, 3, white); rect(19, -5, 2, 1, black);
    rect(10, -7, 3, 6, black); // ear
    rect(14, -8, 2, 1, rust);
    rect(-15, -4, 4, 2, black);
    const breathe = Math.sin(dog.t * 2) > 0 ? 1 : 0;
    rect(-4, -9 - breathe, 8, 1, black);
  } else {
    const run = dog.state === 'chase';
    const s = Math.abs(dog.vx) > 5 ? Math.round(Math.sin(dog.legT) * (run ? 3 : 2)) : 0;
    // legs: rust socks with white paws
    for (const [lx, ph] of [[-9, 1], [-5, -1], [6, -1], [10, 1]]) {
      rect(lx + s * ph, -8, 3, 7, black);
      rect(lx + s * ph, -3, 3, 2, rust);
      rect(lx + s * ph, -1, 3, 1, white);
    }
    // curly tri-colour body
    ellipse(0, -13, 13, 6, black);
    for (let i = -10; i < 11; i += 3) rect(i, -17 + (i & 1), 2, 1, curl);
    for (let i = -8; i < 9; i += 4) rect(i, -10, 1, 1, curl);
    ellipse(10, -12, 3, 4, white); // chest blaze
    // wagging tail with a white tip
    const wag = Math.round(Math.sin(dog.t * (run ? 20 : 9)) * 2);
    rect(-16, -18 + wag, 4, 3, black); rect(-18, -20 + wag * 2, 3, 3, black); rect(-19, -21 + wag * 2, 2, 2, white);
    // head
    const hy = run ? -20 : -23 + (Math.abs(dog.vx) > 5 && Math.sin(dog.legT * 2) > 0 ? 1 : 0);
    rect(11, hy, 10, 9, black);
    rect(13, hy - 1, 6, 1, black);
    rect(16, hy + 1, 2, 7, white);           // blaze between the eyes
    rect(19, hy + 4, 6, 4, white);           // muzzle
    rect(24, hy + 4, 2, 2, black);           // nose
    rect(14, hy + 2, 1, 1, rust); rect(19, hy + 2, 1, 1, rust); // eyebrows
    rect(14, hy + 3, 1, 1, '#000'); rect(19, hy + 3, 1, 1, '#000');
    rect(12, hy + 5, 2, 2, rust);            // cheek
    rect(10, hy + 1, 3, 8, black);           // floppy ear
    if (run) rect(21, hy + 8, 2, 3, '#e86a80'); // tongue out
  }
  ctx.restore();
}

// ---------- Elvis the rooster ----------
// Struts about, crows at dawn, shows you the good bugs, does the wing-drop dance,
// and flying-kicks raccoons. Too tough (and too vain) to get carried off.
const ROO = {
  x: hen.x - 40, y: GROUND, vx: 0, vy: 0, face: 1, onGround: true,
  legT: 0, headX: 0, t: 0, peckT: 0,
  state: 'strut' as 'strut' | 'tidbit' | 'dance' | 'charge' | 'roost',
  goal: hen.x, stateT: 0, crowT: 25, pauseT: 0, foe: null as Raccoon | null, gift: null as Bug | null,
};
const ROO_RANGE = { x0: RUN.x0 - 40, x1: 1300 }; // his yard

function rooCrow() {
  sfx.crow();
  popText(ROO.x + ROO.face * 6, ROO.y - 26, 'COCK-A-DOODLE-DOO!', '#ffd34d');
  ROO.crowT = 30 + Math.random() * 40;
}

function updateRooster(dt: number) {
  const r = ROO;
  r.t += dt;
  r.stateT += dt;
  const night = darkness() > 0.3;
  const go = (s: typeof r.state) => { r.state = s; r.stateT = 0; };

  if (night && r.state !== 'roost' && r.state !== 'charge') go('roost');
  if (!night && r.state === 'roost') go('strut');

  // anything going after his girls gets a flying spur kick
  const foe = raccoons.find((c) => c.state === 'chase' && Math.abs(c.x - r.x) < 140);
  if (foe && r.state !== 'charge') { r.foe = foe; go('charge'); sfx.alarm(); }

  let speed = 0;
  switch (r.state) {
    case 'strut': {
      // patrols his own patch of yard on his own schedule; you come to him
      if (Math.abs(r.goal - r.x) < 4) {
        if ((r.pauseT -= dt) <= 0) {
          r.goal = ROO_RANGE.x0 + Math.random() * (ROO_RANGE.x1 - ROO_RANGE.x0);
          r.pauseT = 2 + Math.random() * 4;
        } else if (r.peckT <= -0.5 && Math.random() < dt * 2) {
          r.peckT = 0.2; // scratching about
        }
      }
      speed = Math.abs(r.goal - r.x) > 4 ? 40 : 0;
      if ((r.crowT -= dt) <= 0 && r.onGround) rooCrow();
      if (r.stateT > 4 && Math.random() < dt * 0.15) {
        const bug = bugs.find((b) => !b.dead && !b.gift && b.kind !== 'hopper' && Math.abs(b.x - r.x) < 60);
        if (bug) { r.gift = bug; go('tidbit'); }
      }
      if (r.stateT > 6 && Math.abs(hen.x - r.x) < 40 && hen.onGround && !hen.sitting && Math.random() < dt * 0.12) go('dance');
      break;
    }
    case 'tidbit': {
      // walk to the bug, then pick it up and drop it, calling everyone over
      const b = r.gift;
      if (!b || b.dead) { r.gift = null; go('strut'); break; }
      r.goal = b.x - r.face * 9;
      if (Math.abs(r.goal - r.x) > 3) { speed = 60; r.stateT = 0; break; }
      r.face = Math.sign(b.x - r.x) || r.face;
      b.gift = true;
      if (r.peckT <= -0.15) {
        r.peckT = 0.18;
        sfx.tuk();
        if (Math.random() < 0.4) popText(r.x, r.y - 22, 'tuk tuk tuk!', '#fff');
      }
      if (r.stateT > 4) { r.gift = null; go('strut'); }
      break;
    }
    case 'dance':
      // the wing-drop dance: one wing down, sidestepping round her in a little circle
      r.goal = hen.x + Math.sin(r.stateT * 2.2) * 16;
      r.face = Math.sign(hen.x - r.x) || 1;
      speed = 35;
      if (Math.floor(r.stateT * 1.5) !== Math.floor((r.stateT - dt) * 1.5)) popText(r.x, r.y - 24, '♥', '#ff7b9c');
      if (r.stateT > 3.5 || Math.abs(hen.x - r.x) > 60) go('strut');
      break;
    case 'charge': {
      const c = r.foe;
      if (!c || !raccoons.includes(c) || c.state === 'flee' || c.state === 'stun') { r.foe = null; go(night ? 'roost' : 'strut'); break; }
      r.goal = c.x;
      speed = 150;
      if (Math.abs(c.x - r.x) < 34 && r.onGround) {
        // leap, spurs first
        r.vy = -170;
        r.onGround = false;
      }
      if (!r.onGround && Math.abs(c.x - r.x) < 12) {
        c.state = 'stun';
        c.t = 0;
        c.vx = Math.sign(c.x - r.x || 1) * 160;
        sfx.hiss();
        popText(c.x, GROUND - 22, 'HIYAH!', '#ff9a5c');
        r.foe = null;
        go(night ? 'roost' : 'strut');
      }
      break;
    }
    case 'roost':
      r.goal = (RUN.x0 + RUN.x1) / 2 + 40;
      speed = Math.abs(r.goal - r.x) > 4 ? 70 : 0;
      break;
  }

  const dir = Math.sign(r.goal - r.x);
  if (speed && Math.abs(r.goal - r.x) > 2) {
    r.vx += (dir * speed - r.vx) * Math.min(1, dt * 6);
    if (r.state !== 'dance') r.face = dir;
  } else {
    r.vx *= Math.pow(0.001, dt);
  }
  r.vy += GRAVITY * dt;
  r.x = Math.max(8, Math.min(WORLD_W - 8, r.x + r.vx * dt));
  r.y += r.vy * dt;
  if (r.y >= GROUND) { r.y = GROUND; r.vy = 0; r.onGround = true; }

  // proud, exaggerated head-bob strut
  if (r.onGround && Math.abs(r.vx) > 5) {
    r.headX -= r.vx * dt * r.face * 0.8;
    if (r.headX < -4) r.headX = 3;
  } else {
    r.headX += (0 - r.headX) * Math.min(1, dt * 10);
  }
  r.legT += Math.abs(r.vx) * dt * 0.2;
  r.peckT -= dt;
}

// dawn chorus
function roosterDawn() {
  if (ROO.onGround) rooCrow();
  else ROO.crowT = 0.5;
}

function drawRooster() {
  const r = ROO;
  ctx.save();
  ctx.translate(Math.round(r.x), Math.round(r.y));
  ctx.scale(r.face, 1);
  const red = '#8c2a17', gold = '#e8952c', goldHi = '#f6c04e', dark = '#24160f';
  const sickle = '#1a3a2c', sheen = '#2f6e5a', comb = '#e02424', leg = '#e0a42a';
  const dancing = r.state === 'dance';
  const kicking = !r.onGround && r.state === 'charge';

  // long legs with spurs (kicked forward mid-leap)
  if (kicking) {
    rect(1, -6, 6, 1, leg); rect(4, -5, 4, 1, leg); rect(6, -7, 1, 1, '#fff');
  } else {
    const s = Math.abs(r.vx) > 5 ? Math.round(Math.sin(r.legT) * 2) : 0;
    rect(-2 + s, -6, 1, 6, leg); rect(-3 + s, -3, 1, 1, leg); rect(-2 + s, -1, 3, 1, leg);
    rect(2 - s, -6, 1, 6, leg); rect(1 - s, -3, 1, 1, leg); rect(2 - s, -1, 3, 1, leg);
  }
  // big sickle tail arcing up and back
  for (let i = 0; i < 7; i++) {
    const a = i / 6;
    rect(-8 - a * 7, -14 - Math.sin(a * Math.PI) * 9, 2, 3, i % 2 ? sheen : sickle);
    rect(-6 - a * 6, -12 - Math.sin(a * Math.PI) * 6, 2, 2, sickle);
  }
  rect(-16, -12, 2, 5, sickle); rect(-14, -9, 2, 3, sheen);
  // body: deep red saddle, chest puffed out
  ellipse(-1, -11, 7, 5, red);
  ellipse(3, -10, 4, 4, dark);
  rect(-7, -15, 6, 2, gold); // saddle hackles
  // wing (dropped to the ground when he dances)
  if (dancing) {
    ellipse(0, -6, 5, 3, dark);
    rect(-4, -4, 9, 3, dark); rect(-3, -2, 7, 1, sheen);
  } else {
    ellipse(-2, -11, 4, 3, dark);
    rect(-5, -10, 6, 1, sheen); // wing bar
  }
  // neck hackles cascading gold
  const hx = r.peckT > 0 ? 8 : 4 + Math.round(r.headX);
  const hy = r.peckT > 0 ? -8 : -21;
  rect(2, hy + 3, 5, Math.max(3, -hy - 12), gold);
  rect(3, hy + 4, 2, Math.max(2, -hy - 13), goldHi);
  // head, big floppy comb, long wattles
  rect(hx, hy, 5, 5, red);
  rect(hx + 5, hy + 1, 2, 2, '#f0c040'); rect(hx + 6, hy + 2, 1, 1, '#c99a20');
  rect(hx + 3, hy + 1, 1, 1, '#ffb020'); // orange eye
  for (let i = 0; i < 5; i++) rect(hx - 1 + i * 1.4, hy - 2 - (i % 2 ? 2 : 1), 1, 3, comb);
  rect(hx - 1, hy - 1, 6, 1, comb);
  rect(hx + 4, hy + 4, 2, 4, comb); rect(hx + 3, hy + 6, 1, 2, comb);
  ctx.restore();
}

// sparkle over a bug he's showing off
function drawGiftSparkle() {
  const b = ROO.gift;
  if (!b || b.dead || ROO.state !== 'tidbit') return;
  if (Math.floor(ROO.t * 6) % 2) rect(b.x, b.y - 7, 1, 1, '#fff');
  else { rect(b.x - 1, b.y - 6, 3, 1, '#ffd34d'); rect(b.x, b.y - 7, 1, 3, '#ffd34d'); }
}

// ---------- floating text (crisp DOM, positioned in world coords) ----------
const pops: { el: HTMLDivElement; x: number; y: number; t: number }[] = [];
function popText(x: number, y: number, text: string, color: string) {
  const el = document.createElement('div');
  el.className = 'pop';
  el.textContent = text;
  el.style.color = color;
  stage.appendChild(el);
  pops.push({ el, x, y, t: 0 });
}
function updatePops(dt: number) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.t += dt;
    p.y -= 14 * dt;
    if (p.t > 1.1) { p.el.remove(); pops.splice(i, 1); continue; }
    p.el.style.left = `${(p.x - camX) * scale}px`;
    p.el.style.top = `${p.y * scale}px`;
    p.el.style.opacity = String(Math.min(1, 2.2 - p.t * 2));
  }
}

// ---------- the flock ----------
type FlockHen = Bird & {
  name: string;
  state: 'follow' | 'flee' | 'roost' | 'gone';
  slot: number;      // how far behind the leader she likes to trail
  goal: number;
  busyT: number;     // time left scratching/pecking before moving on
  layT: number;      // countdown to her next egg
  hopT: number;
  age: number;       // under GROW_TIME she's a chick
};

const GROW_TIME = 60;
const MAX_FLOCK = 10;
const isChick = (f: FlockHen) => f.age < GROW_TIME;

const BREEDS: [string, Pal][] = [
  ['Henrietta', { body: '#f4f1ea', shade: '#d6d0c4', wing: '#bdb5a6' }], // white leghorn
  ['Pepper', { body: '#2d2f38', shade: '#1d1e25', wing: '#3e4a5c' }],    // black australorp, green sheen
  ['Dot', { body: '#9a9a9a', shade: '#5e5e5e', wing: '#d8d8d8' }],       // barred rock
  ['Nugget', { body: '#9b3d22', shade: '#7a2c17', wing: '#5c2010' }],    // rhode island red
];

const CHICK_NAMES = ['Biscuit', 'Marshmallow', 'Waffles', 'Clementine', 'Nutmeg', 'Pickles', 'Butterscotch', 'Daisy', 'Hazel', 'Peaches', 'Noodle', 'Tater'];
const LATER_BREEDS: Pal[] = [
  BUFF,                                                         // buff orpington, like mum
  { body: '#7a4a2e', shade: '#5a3420', wing: '#f1ece0' },       // speckled sussex
  { body: '#d9a441', shade: '#b07e2c', wing: '#3b2d20' },       // golden laced wyandotte
  ...BREEDS.map(([, p]) => p),
];

function makeHen(name: string, pal: Pal, x: number, slot: number, age: number): FlockHen {
  return {
    x, y: GROUND, vx: 0, vy: 0, face: 1, onGround: true, flat: false,
    headX: 0, legT: x, wingT: x, flapAnim: 0, peckT: 0, sitting: false, sitT: 0, hurtT: 0, pal,
    name, state: 'follow', slot, goal: hen.x, busyT: 0,
    layT: 30 + Math.random() * 40, hopT: 3 + Math.random() * 8, age,
  };
}

const flock: FlockHen[] = BREEDS.map(([name, pal], i) => makeHen(name, pal, hen.x - 20 - i * 14, 16 + i * 13, GROW_TIME));

const living = () => flock.filter((f) => f.state !== 'gone');

function hatch(egg: Egg) {
  eggs.splice(eggs.indexOf(egg), 1);
  for (let i = 0; i < 6; i++) {
    feathers.push({ x: egg.x, y: GROUND - 3, vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 30, t: 2.4, c: '#fff6dc' }); // shell bits
  }
  sfx.crack();
  if (living().length >= MAX_FLOCK) return;
  const used = new Set(flock.map((f) => f.name));
  const name = CHICK_NAMES.find((n) => !used.has(n)) ?? `Chick ${flock.length + 1}`;
  const pal = LATER_BREEDS[Math.floor(Math.random() * LATER_BREEDS.length)];
  // chicks stick close; they take a proper place in line once grown
  flock.push(makeHen(name, pal, egg.x, 8 + Math.random() * 10, 0));
  say(`${name} hatched!`, 2.5);
}

function updateEggs(dt: number) {
  for (const e of [...eggs]) {
    if (!e.nest) continue;
    e.t += dt;
    if (e.t >= HATCH_TIME) hatch(e);
  }
}

function drawEgg(e: Egg) {
  // nest eggs rock about when they're close to hatching
  const close = e.nest && e.t > HATCH_TIME - 6;
  const rock = close && Math.sin(e.t * 18) > 0.6 ? (Math.sin(e.t * 3) > 0 ? 1 : -1) : 0;
  ellipse(e.x + rock, GROUND - 3, 2, 3, '#fff6dc');
  rect(e.x - 1 + rock, GROUND - 5, 1, 1, '#fff');
  if (e.nest && e.t > HATCH_TIME - 3) rect(e.x + rock, GROUND - 4, 2, 1, '#7a6a50'); // crack
}

function drawChick(f: FlockHen) {
  ctx.save();
  ctx.translate(Math.round(f.x), Math.round(f.y));
  ctx.scale(f.face, 1);
  const grown = f.age / GROW_TIME; // fluff gets a hint of her adult colour as she grows
  const fluff = grown > 0.6 ? f.pal.body : '#ffe27a';
  const s = Math.abs(f.vx) > 5 && f.onGround ? Math.round(Math.sin(f.legT * 2)) : 0;
  rect(-1 + s, -2, 1, 2, '#e8a317'); rect(1 - s, -2, 1, 2, '#e8a317');
  ellipse(0, -4, 3, 2, fluff);
  const pk = f.peckT > 0;
  rect(pk ? 2 : 1, pk ? -4 : -7, 3, 3, fluff);
  rect(pk ? 5 : 4, pk ? -3 : -6, 1, 1, '#e8a317');
  rect(pk ? 3 : 2, pk ? -4 : -6, 1, 1, '#111');
  rect(-3, -5, 1, 1, fluff); // stubby wing
  ctx.restore();
}

const drawBird = (b: Bird) => ((b as FlockHen).age !== undefined && isChick(b as FlockHen) ? drawChick(b as FlockHen) : drawChicken(b));

function rallyFlock() {
  if (darkness() > 0.3) return; // nobody leaves the roost at night
  for (const f of flock) if (f.state !== 'gone') { f.state = 'follow'; f.busyT = 0; }
}

// the hawk's shadow sends everyone running for the nearest cover
function scatterFlock() {
  for (const f of flock) {
    if (f.state !== 'follow') continue;
    f.state = 'flee';
    const spots = [...BUSHES, (RUN.x0 + RUN.x1) / 2];
    f.goal = spots.reduce((a, b) => (Math.abs(b - f.x) < Math.abs(a - f.x) ? b : a));
    f.busyT = 0;
  }
}

function updateFlock(dt: number) {
  const night = darkness() > 0.3;
  const runMid = (RUN.x0 + RUN.x1) / 2;
  for (const f of flock) {
    if (f.state === 'gone') continue;
    if (isChick(f)) {
      f.age += dt;
      if (!isChick(f)) {
        f.slot = 16 + flock.indexOf(f) * 9;
        f.layT = 40 + Math.random() * 40;
        say(`${f.name} is all grown up!`, 2.5);
        sfx.cluck();
      } else if (Math.random() < dt * 0.8) {
        sfx.peep();
      }
    }
    if (night && f.state !== 'roost'){ f.state = 'roost'; f.goal = runMid - 60 + f.slot * 2.2; f.busyT = 0; }
    if (!night && f.state === 'roost') f.state = 'follow';
    if (f.state === 'flee' && !hawk) f.state = 'follow';

    let speed = 0;
    if (f.state === 'follow') {
      // trail behind the leader, wander a little, stop to scratch
      if (f.busyT <= 0) f.goal = hen.x - hen.face * f.slot + Math.sin(hen.legT * 0.05 + f.slot) * 6;
      const gap = Math.abs(f.goal - f.x);
      speed = gap > 70 ? 140 : gap > 6 ? 50 : 0;
      if (gap < 8 && f.busyT <= 0 && Math.random() < dt * 0.6) f.busyT = 1 + Math.random() * 2;
    } else {
      // fleeing or heading to roost: get there fast
      speed = Math.abs(f.goal - f.x) > 4 ? (f.state === 'flee' ? 140 : 70) : 0;
    }

    const dir = Math.sign(f.goal - f.x);
    if (speed && f.busyT <= 0 && !f.sitting) {
      f.vx += (dir * speed - f.vx) * Math.min(1, dt * 6);
      f.face = dir;
    } else {
      f.vx *= Math.pow(0.001, dt);
    }
    f.flat = Math.abs(f.vx) > 90 && f.onGround;

    // scratching and pecking about, and eating any bug she happens to hit
    f.busyT -= dt;
    if (f.busyT > 0 && f.peckT <= -0.4 && Math.random() < dt * 3) {
      f.peckT = 0.25;
      const bx = f.x + f.face * 9;
      const bug = bugs.find((b) => !b.dead && Math.abs(b.x - bx) < 6);
      if (bug && Math.random() < 0.5) bug.dead = true;
    }
    f.peckT -= dt;

    // random cartoon hops
    if ((f.hopT -= dt) <= 0 && f.onGround) {
      f.vy = -150 - Math.random() * 60;
      f.onGround = false;
      f.hopT = 4 + Math.random() * 10;
    }

    // she lays too, and the hand collects hers just the same
    if (!night && f.state === 'follow' && !isChick(f) && (f.layT -= dt) <= 0) {
      f.sitting = true;
      f.vx = 0;
      f.sitT += dt;
      if (f.sitT >= LAY_TIME) {
        eggs.push({ x: f.x - f.face * 7, nest: false, t: 0 });
        if (hand.state === 'idle') hand.wait = 2;
        sfx.eggSong();
        f.sitting = false;
        f.sitT = 0;
        f.layT = 45 + Math.random() * 45;
      }
    } else if (f.sitting && f.state !== 'follow') {
      f.sitting = false;
      f.sitT = 0;
    }

    f.vy += GRAVITY * dt;
    f.x = Math.max(8, Math.min(WORLD_W - 8, f.x + f.vx * dt));
    f.y += f.vy * dt;
    if (f.y >= GROUND) { f.y = GROUND; f.vy = 0; f.onGround = true; }

    if (f.onGround && !f.flat && Math.abs(f.vx) > 5) {
      f.headX -= f.vx * dt * f.face;
      if (f.headX < -3) f.headX = 2;
    } else {
      f.headX += (0 - f.headX) * Math.min(1, dt * 12);
    }
    f.legT += Math.abs(f.vx) * dt * 0.25;
    f.wingT += dt * 30;
    f.flapAnim -= dt;
  }
}

// ---------- feathers ----------
const feathers: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = [];
function updateFeathers(dt: number) {
  for (const f of feathers) {
    f.t += dt;
    f.vy = Math.min(f.vy + 120 * dt, 18);
    f.vx *= Math.pow(0.2, dt);
    f.x += (f.vx + Math.sin(f.t * 5) * 12) * dt;
    f.y += f.vy * dt;
  }
  for (let i = feathers.length - 1; i >= 0; i--) if (feathers[i].t > 3 || feathers[i].y > GROUND) feathers.splice(i, 1);
}

// ---------- world ----------
let camX = 0;
let score = 0;

const STARS = Array.from({ length: 50 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % 110, tw: i }));

function drawWorld() {
  // sky, fading through dusk to night
  const d = darkness();
  rect(0, 0, W, H, '#8fd3ff');
  rect(0, 120, W, 60, '#b5e3ff');
  if (d > 0) {
    ctx.globalAlpha = Math.min(1, d * 1.6) * 0.6;
    rect(0, 60, W, 120, '#ff9a5c'); // sunset glow
    ctx.globalAlpha = d;
    rect(0, 0, W, H, '#141a3a');
    for (const s of STARS) if ((s.tw + Math.floor(clock * 2)) % 9) rect(s.x, s.y, 1, 1, '#fff');
    ellipse(W - 60, 30, 7, 7, '#f4f1d0');
    ellipse(W - 57, 28, 6, 6, '#141a3a');
    ctx.globalAlpha = 1;
  }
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

// white clapboard farmhouse with a porch for Bernie
function drawFarmhouse() {
  const x = HOUSE_X, top = GROUND - 72, w = 150;
  // chimney + smoke
  rect(x + 110, top - 30, 10, 24, '#8a4a3a');
  rect(x + 108, top - 32, 14, 3, '#6b3a2e');
  for (let i = 0; i < 4; i++) {
    const t = (clock * 0.5 + i * 0.25) % 1;
    ctx.globalAlpha = 0.5 * (1 - t);
    ellipse(x + 115 + t * 14 + Math.sin(t * 9) * 2, top - 36 - t * 40, 2 + t * 4, 2 + t * 3, '#dcdcdc');
  }
  ctx.globalAlpha = 1;
  // walls
  rect(x, top, w, 72, '#efe9dc');
  for (let y = top + 4; y < GROUND; y += 4) rect(x, y, w, 1, '#d8d0c0');
  // gable roof
  for (let i = 0; i < 26; i++) rect(x - 8 + i * 3, top - i * 1.2 + 6, w + 16 - i * 6, 2, i % 2 ? '#6b2f2a' : '#7d3730');
  rect(x - 10, top + 2, w + 20, 4, '#4e221e');
  rect(x + 62, top - 18, 26, 16, '#efe9dc');  // attic window gable
  rect(x + 68, top - 14, 14, 10, '#9fd0e8'); rect(x + 74, top - 14, 2, 10, '#fff');
  // windows with white trim
  for (const wx of [x + 14, x + 54]) {
    rect(wx - 2, top + 18, 26, 26, '#fff');
    rect(wx, top + 20, 22, 22, '#9fd0e8');
    rect(wx + 10, top + 20, 2, 22, '#fff'); rect(wx, top + 30, 22, 2, '#fff');
    rect(wx - 5, top + 18, 3, 26, '#3d6b4a'); rect(wx + 24, top + 18, 3, 26, '#3d6b4a'); // shutters
  }
  // front door
  rect(x + 100, top + 26, 22, 46, '#fff');
  rect(x + 102, top + 28, 18, 44, '#3d6b4a');
  rect(x + 116, top + 50, 2, 2, '#e8c040');
  // porch
  rect(x + w, GROUND - 8, 50, 8, '#8a6a48');
  rect(x + w, GROUND - 9, 50, 1, '#a8865e');
  rect(x + w + 46, GROUND - 52, 3, 44, '#fff'); rect(x + w + 26, GROUND - 52, 3, 44, '#fff');
  for (let i = 0; i < 6; i++) rect(x + w, GROUND - 56 + i, 54 - i, 1, '#5b2a26');
  rect(x + w + 4, GROUND - 26, 22, 2, '#fff'); // rail
  for (let i = 0; i < 5; i++) rect(x + w + 6 + i * 4, GROUND - 24, 1, 16, '#fff');
  rect(x + w + 50, GROUND - 5, 8, 2, '#8a6a48'); rect(x + w + 50, GROUND - 3, 12, 3, '#8a6a48'); // steps
  // dog bowl
  rect(x + w + 34, GROUND - 11, 6, 2, '#c0392b');
}

// lamplight in the windows once it gets dark
function drawHouseLights(d: number) {
  if (d < 0.4) return;
  const x = HOUSE_X, top = GROUND - 72;
  ctx.globalAlpha = Math.min(1, (d - 0.4) * 2.5);
  for (const wx of [x + 14, x + 54]) {
    rect(wx, top + 20, 22, 22, '#ffd77a');
    rect(wx + 10, top + 20, 2, 22, '#c9a75a'); rect(wx, top + 30, 22, 2, '#c9a75a');
  }
  rect(x + 68, top - 14, 14, 10, '#ffc95e');
  ctx.globalAlpha = 1;
}

// coop and the run's back fence, drawn behind the chickens (in world coords)
function drawRunBack() {
  // dirt-scratched floor of the run
  rect(RUN.x0, GROUND, RUN.x1 - RUN.x0, 3, '#7a5a36');
  // coop on stilts with a ramp
  const cx = COOP_X;
  rect(cx + 4, GROUND - 14, 3, 14, '#5b3a2a'); rect(cx + 53, GROUND - 14, 3, 14, '#5b3a2a');
  rect(cx, GROUND - 44, 60, 30, '#a33a2a');
  for (let y = GROUND - 40; y < GROUND - 14; y += 5) rect(cx, y, 60, 1, '#8a2e21');
  for (let i = 0; i < 9; i++) rect(cx - 4 + i, GROUND - 52 + i, 68 - i * 2, 1, '#5b3a2a'); // roof
  rect(cx - 6, GROUND - 46, 72, 3, '#4a2e20');
  rect(cx + 8, GROUND - 38, 10, 8, '#f6d77a'); rect(cx + 12, GROUND - 38, 1, 8, '#5b3a2a'); // window
  rect(cx + 40, GROUND - 30, 10, 16, '#3a2218'); // pop door
  for (let i = 0; i < 14; i++) rect(cx + 50 + i * 1.2, GROUND - 14 + i, 3, 1, '#9b7b52'); // ramp
  // straw nest box between the stilts: eggs laid here are left to hatch
  rect(NEST.x0 - 3, GROUND - 12, NEST.x1 - NEST.x0 + 6, 12, '#7a5a36');
  rect(NEST.x0 - 1, GROUND - 10, NEST.x1 - NEST.x0 + 2, 10, '#3a2a1c');
  for (let i = 0; i < NEST.x1 - NEST.x0; i += 3) rect(NEST.x0 + i, GROUND - 4 - (i % 2), 3, 1, '#e8c86a');
  rect(NEST.x0 - 1, GROUND - 3, NEST.x1 - NEST.x0 + 2, 3, '#d9b75a');
  // back posts
  for (let x = RUN.x0; x <= RUN.x1; x += 35) rect(x, GROUND - 58, 2, 58, '#7d6040');
}

// chicken wire in front — you can see in, nothing can get in
function drawRunFront() {
  const top = GROUND - 60;
  ctx.globalAlpha = 0.28;
  for (let x = RUN.x0; x < RUN.x1; x += 4) {
    for (let y = top; y < GROUND; y += 4) rect(x + ((y / 4) % 2) * 2, y, 1, 1, '#e8e8e8');
  }
  ctx.globalAlpha = 1;
  rect(RUN.x0, top, RUN.x1 - RUN.x0, 2, '#9b7b52');
  rect(RUN.x0 - 2, top, 4, 60, '#9b7b52');
  rect(RUN.x1 - 2, top, 4, 60, '#9b7b52');
}

function drawBushes() {
  for (const b of BUSHES) {
    ellipse(b - 8, GROUND - 7, 8, 7, '#3f7d2a');
    ellipse(b + 8, GROUND - 7, 8, 7, '#3f7d2a');
    ellipse(b, GROUND - 11, 10, 9, '#4f9a34');
    rect(b - 4, GROUND - 16, 2, 1, '#6dbb4a'); rect(b + 5, GROUND - 13, 2, 1, '#6dbb4a');
    rect(b - 9, GROUND - 9, 1, 1, '#d64545'); rect(b + 6, GROUND - 6, 1, 1, '#d64545'); // berries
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
  flockEl.textContent = String(flock.filter((f) => f.state !== 'gone').length);
  heartsEl.textContent ='♥'.repeat(Math.max(0, hen.hearts)) + '♡'.repeat(3 - Math.max(0, hen.hearts));
  const d = darkness();
  clockEl.textContent = d > 0.5 ? '☾ night' : clock > DUSK - 10 && d < 0.5 && clock < DAWN ? '☀ dusk soon' : `☀ day ${daysSurvived + 1}`;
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

  if (gameOver) {
    if (tapped('Enter', 'Space')) location.reload();
  } else {
    updateHen(dt);
    updateClock(dt);
    updateHawk(dt);
    updateRaccoons(dt);
    updateFlock(dt);
    updateEggs(dt);
    updateDog(dt);
    updateRooster(dt);
  }
  updateBugs(dt);
  updateHand(dt);
  updateFeathers(dt);
  updatePops(dt);
  bubbleT -= dt;
  pressed.clear();
  camX += (hen.x - W / 2 - camX) * Math.min(1, dt * 6);
  camX = Math.max(0, Math.min(WORLD_W - W, camX));

  drawWorld();
  ctx.save();
  ctx.translate(-Math.round(camX), 0);
  drawFarmhouse();
  drawRunBack();
  for (const b of bugs) drawBug(b);
  for (const r of raccoons) drawRaccoon(r);
  for (const e of eggs) drawEgg(e);
  rect(NEST.x0 - 2, GROUND - 2, NEST.x1 - NEST.x0 + 4, 2, '#d9b75a'); // straw lip in front of the nest eggs
  drawDog();
  for (const f of flock) {
    if (f.state === 'gone') continue;
    ellipse(f.x, GROUND + 1, isChick(f) ? 3 : 5, 1, '#0003');
    drawBird(f);
  }
  ellipse(ROO.x, GROUND + 1, 6, 1, '#0003');
  drawRooster();
  drawGiftSparkle();
  ellipse(hen.x, GROUND + 1, 5, 1, '#0003'); // shadow
  drawChicken(hen);
  if (hen.sitT > 0) {
    rect(hen.x - 8, hen.y - 24, 16, 2, '#0006');
    rect(hen.x - 8, hen.y - 24, 16 * (hen.sitT / LAY_TIME), 2, '#fff');
  }
  drawBushes();
  drawRunFront();
  for (const f of feathers) rect(f.x, f.y, 2, 1, f.c);
  drawHawk();
  drawHand();
  ctx.restore();

  // night tint over the world, with raccoon eyes glowing through it
  const d = darkness();
  if (d > 0) {
    ctx.globalAlpha = d * 0.5;
    rect(0, 0, W, H, '#0a1030');
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(-Math.round(camX), 0);
    drawHouseLights(d);
    drawRaccoonEyes();
    ctx.restore();
  }
  drawHud();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

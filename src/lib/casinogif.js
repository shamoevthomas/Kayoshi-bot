import { AttachmentBuilder } from 'discord.js';
import gifenc from 'gifenc';
import { createCanvas } from '@napi-rs/canvas';
import { font } from './fonts.js';

const { GIFEncoder, quantize, applyPalette } = gifenc;

// GIF animés du casino (.roue, .roulette, .slots, .pf) : la roue, la bille, les rouleaux ou la pièce tournent puis
// s'arrêtent sur le résultat déjà tiré. Joués une seule fois : la dernière image (le résultat) reste affichée.
// Chaque fonction renvoie { file, ms } (ms : durée de l'animation, pour afficher le résultat juste après).
const DELAY = 50; // ms par image
export const easeOut = (t) => 1 - (1 - t) ** 3;
// Emojis en couleur : la police d'emojis d'abord (sinon ⭐, 7️⃣, 💰… sortent en noir et blanc de la police de symboles).
export const emojiFont = (size) => `${size}px "Kayoshi Emoji", "Kayoshi Sans"`;
const EMOJI_END = /^(.*?)\s*(\p{Extended_Pictographic}️?)$/u;

// Images → GIF (une palette commune, tirée de quelques images, pour aller vite).
export function encode(frames, width, height, name) {
  const sample = [frames[0], frames[Math.floor(frames.length / 2)], frames.at(-1)].map((f) => f.data);
  const combined = new Uint8ClampedArray(sample.reduce((n, d) => n + d.length, 0));
  let offset = 0;
  for (const d of sample) {
    combined.set(d, offset);
    offset += d.length;
  }
  const palette = quantize(combined, 256);
  const gif = GIFEncoder();
  frames.forEach((frame, i) => {
    gif.writeFrame(applyPalette(frame.data, palette), width, height, { palette, delay: frame.delay ?? DELAY, repeat: i === 0 ? -1 : undefined });
  });
  gif.finish();
  const ms = frames.reduce((n, f) => n + (f.delay ?? DELAY), 0);
  return { file: new AttachmentBuilder(Buffer.from(gif.bytes()), { name }), ms };
}

export const snapshot = (ctx, w, h, delay) => ({ data: ctx.getImageData(0, 0, w, h).data, delay });

// Fabrique un GIF sans jamais faire échouer le jeu : null si le dessin plante (le jeu garde alors ses emojis).
export function tryGif(make) {
  try {
    return make();
  } catch (err) {
    console.error('[casino] GIF impossible :', err);
    return null;
  }
}

// --- Roue de la fortune : segments = lots ; la flèche du haut s'arrête au milieu du lot gagné. ---
const WHEEL_COLORS = ['#e74c3c', '#f39c12', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#e84393', '#34495e'];

export function wheelGif(labels, winner) {
  const S = 360;
  const cx = S / 2;
  const cy = S / 2 + 8;
  const r = 160;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const n = labels.length;
  const seg = (Math.PI * 2) / n;
  const jitter = (Math.random() - 0.5) * seg * 0.6;
  const total = Math.PI * 2 * 5 - (winner + 0.5) * seg + jitter;
  const frames = [];
  const count = 52;
  for (let f = 0; f <= count; f++) {
    const rot = total * easeOut(f / count);
    ctx.fillStyle = '#1e1f22';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const start = -Math.PI / 2 + rot + i * seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + seg);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + seg / 2);
      // Texte du lot, et son emoji en couleur au bord (« 50 💰 »).
      const [, text, icon] = labels[i].match(EMOJI_END) ?? [null, labels[i], null];
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let x = r - 12;
      if (icon) {
        ctx.font = emojiFont(18);
        ctx.fillText(icon, x, 0);
        x -= ctx.measureText(icon).width + 4;
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = font(18, { bold: true });
      ctx.fillText(text, x, 0);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f5c542';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#f5c542';
    ctx.fill();
    // Flèche en haut.
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - r - 18);
    ctx.lineTo(cx + 16, cy - r - 18);
    ctx.lineTo(cx, cy - r + 12);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1e1f22';
    ctx.lineWidth = 2;
    ctx.stroke();
    frames.push(snapshot(ctx, S, S, f === count ? 1000 : DELAY));
  }
  return encode(frames, S, S, 'roue.gif');
}

// --- Roulette européenne : la roue tourne, la bille tourne en sens inverse puis tombe dans la case tirée. ---
const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];

export function rouletteGif(result, isRed) {
  const S = 360;
  const c = S / 2;
  const outer = 165;
  const inner = 118;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const n = WHEEL_ORDER.length;
  const seg = (Math.PI * 2) / n;
  const index = WHEEL_ORDER.indexOf(result);
  const total = Math.PI * 2 * 3 - (index + 0.5) * seg;
  const color = (num) => (num === 0 ? '#1e8449' : isRed(num) ? '#c0392b' : '#17191c');
  const frames = [];
  const count = 56;
  for (let f = 0; f <= count; f++) {
    const t = f / count;
    const rot = total * easeOut(t);
    ctx.fillStyle = '#2b1a10';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const start = -Math.PI / 2 + rot + i * seg;
      ctx.beginPath();
      ctx.arc(c, c, outer, start, start + seg);
      ctx.arc(c, c, inner, start + seg, start, true);
      ctx.closePath();
      ctx.fillStyle = color(WHEEL_ORDER[i]);
      ctx.fill();
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(start + seg / 2);
      ctx.translate(outer - 14, 0);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = font(12, { bold: true });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(WHEEL_ORDER[i]), 0, 0);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(c, c, inner, 0, Math.PI * 2);
    ctx.fillStyle = '#5a3a22';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, outer + 4, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#7b4a26';
    ctx.stroke();

    // Bille : sens inverse sur le bord, puis vers la case du haut.
    const ballAngle = -Math.PI / 2 - Math.PI * 2 * 4 * (1 - easeOut(t));
    const drop = Math.min(1, Math.max(0, (t - 0.7) / 0.3));
    const ballR = outer + 2 - drop * 34;
    ctx.beginPath();
    ctx.arc(c + Math.cos(ballAngle) * ballR, c + Math.sin(ballAngle) * ballR, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#999999';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Centre : le numéro, une fois la bille arrêtée.
    ctx.beginPath();
    ctx.arc(c, c, 46, 0, Math.PI * 2);
    ctx.fillStyle = f === count ? color(result) : '#3d2716';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d4af37';
    ctx.stroke();
    if (f === count) {
      ctx.fillStyle = '#ffffff';
      ctx.font = font(40, { bold: true });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(result), c, c + 2);
    }
    frames.push(snapshot(ctx, S, S, f === count ? 1000 : DELAY));
  }
  return encode(frames, S, S, 'roulette.gif');
}

// --- Machine à sous : 3 rouleaux qui défilent et s'arrêtent l'un après l'autre sur le tirage. ---
export function slotsGif(symbols, result) {
  const W = 420;
  const H = 170;
  const cell = 120;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const stops = [18, 28, 38];
  const count = 40;
  const strips = result.map(() => Array.from({ length: 12 }, () => symbols[Math.floor(Math.random() * symbols.length)]));
  const frames = [];
  for (let f = 0; f <= count; f++) {
    ctx.fillStyle = '#2c0f3a';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      const x = 30 + i * (cell + 10);
      ctx.fillStyle = '#fdf6e3';
      ctx.fillRect(x, 25, cell, cell);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 25, cell, cell);
      ctx.clip();
      ctx.font = emojiFont(64);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const mid = x + cell / 2;
      if (f >= stops[i]) {
        // Arrêté : petit rebond sur l'image d'arrêt.
        const bounce = f === stops[i] ? -10 : f === stops[i] + 1 ? 4 : 0;
        ctx.fillText(result[i], mid, 25 + cell / 2 + bounce);
      } else {
        const pos = (f * 45) % (strips[i].length * cell);
        for (let k = -1; k <= 1; k++) {
          const slot = Math.floor(pos / cell) + k;
          const y = 25 + cell / 2 + k * cell - (pos % cell);
          ctx.fillText(strips[i][((slot % strips[i].length) + strips[i].length) % strips[i].length], mid, y);
        }
      }
      ctx.restore();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#d4af37';
      ctx.strokeRect(x, 25, cell, cell);
    }
    // Ligne de gain : deux flèches sur les côtés.
    const lineY = 25 + cell / 2;
    ctx.fillStyle = '#e74c3c';
    for (const [tip, back] of [
      [26, 8],
      [W - 26, W - 8],
    ]) {
      ctx.beginPath();
      ctx.moveTo(tip, lineY);
      ctx.lineTo(back, lineY - 12);
      ctx.lineTo(back, lineY + 12);
      ctx.closePath();
      ctx.fill();
    }
    frames.push(snapshot(ctx, W, H, f === count ? 1000 : DELAY));
  }
  return encode(frames, W, H, 'slots.gif');
}

// --- Pile ou face : la pièce est lancée, tourne sur elle-même et retombe sur le résultat. ---
export function coinGif(result) {
  const S = 240;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const count = 40;
  // Nombre de demi-tours : pair = même face qu'au départ. On part de l'autre face une fois sur deux.
  const startFace = Math.random() < 0.5 ? 'pile' : 'face';
  const halfTurns = 10 + (startFace === result ? 0 : 1);
  const frames = [];
  for (let f = 0; f <= count; f++) {
    const t = f / count;
    const angle = Math.PI * halfTurns * easeOut(t);
    const scaleY = Math.abs(Math.cos(angle));
    const flipped = Math.floor((angle + Math.PI / 2) / Math.PI) % 2 === 1;
    const face = flipped ? (startFace === 'pile' ? 'face' : 'pile') : startFace;
    const y = S / 2 + 20 - Math.sin(Math.PI * t) * 60;
    ctx.fillStyle = '#1e1f22';
    ctx.fillRect(0, 0, S, S);
    // Ombre au sol.
    ctx.beginPath();
    ctx.ellipse(S / 2, S - 22, 50 * (0.6 + 0.4 * (1 - Math.sin(Math.PI * t))), 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    ctx.save();
    ctx.translate(S / 2, y);
    ctx.scale(1, Math.max(0.06, scaleY));
    const gradient = ctx.createRadialGradient(-20, -20, 10, 0, 0, 75);
    gradient.addColorStop(0, '#fff3b0');
    gradient.addColorStop(1, face === 'pile' ? '#c9a227' : '#b8860b');
    ctx.beginPath();
    ctx.arc(0, 0, 70, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#8a6d1a';
    ctx.stroke();
    ctx.fillStyle = '#5c4510';
    ctx.font = font(30, { bold: true });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(face.toUpperCase(), 0, 2);
    ctx.restore();
    frames.push(snapshot(ctx, S, S, f === count ? 1000 : DELAY));
  }
  return encode(frames, S, S, 'pile-ou-face.gif');
}

// --- Plinko : la bille rebondit de clou en clou (path : 0 = gauche, 1 = droite) et tombe dans sa case. ---
export function plinkoGif(path, slots) {
  const rows = path.length;
  const W = 480;
  const dx = 46;
  const dy = 36;
  const top = 34;
  const slotY = top + rows * dy + 6;
  const H = slotY + 56;
  const cx = W / 2;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const ball = (r, k) => ({ x: cx + (k - r / 2) * dx, y: top + r * dy });
  const final = path.reduce((n, s) => n + s, 0);
  // Couleur d'une case : rouge pour les gros multiplicateurs, bleu pour les petits.
  const best = Math.max(...slots);
  const slotColor = (m) => (m >= best * 0.5 ? '#e74c3c' : m >= 2 ? '#e67e22' : m >= 1 ? '#f1c40f' : '#3498db');
  const label = (m) => `×${m.toLocaleString('fr-FR')}`;

  const draw = (bx, by, landed) => {
    ctx.fillStyle = '#14112b';
    ctx.fillRect(0, 0, W, H);
    // Clous : un sous chaque position de bille.
    ctx.fillStyle = '#d6d6f5';
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k <= r; k++) {
        const p = ball(r, k);
        ctx.beginPath();
        ctx.arc(p.x, p.y + dy / 2, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Cases du bas.
    slots.forEach((m, k) => {
      const x = ball(rows, k).x;
      const hit = landed && k === final;
      ctx.beginPath();
      ctx.roundRect(x - dx / 2 + 3, slotY, dx - 6, 40, 8);
      ctx.fillStyle = slotColor(m);
      ctx.globalAlpha = hit ? 1 : 0.75;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (hit) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = font(label(m).length > 4 ? 12 : 14, { bold: true });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label(m), x, slotY + 20);
    });
    // Bille.
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4d6d';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  };

  const frames = [];
  const STEPS = 6;
  let k = 0;
  for (let r = 0; r < rows; r++) {
    const from = ball(r, k);
    const to = ball(r + 1, k + path[r]);
    for (let s = 1; s <= STEPS; s++) {
      const t = s / STEPS;
      // Petit saut au-dessus du clou, puis la chute vers la rangée suivante.
      draw(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * 10, false);
      frames.push(snapshot(ctx, W, H, 40));
    }
    k += path[r];
  }
  const end = ball(rows, final);
  for (let s = 1; s <= 4; s++) {
    draw(end.x, end.y + ((slotY + 20 - end.y) * s) / 4, s === 4);
    frames.push(snapshot(ctx, W, H, s === 4 ? 1000 : 40));
  }
  return encode(frames, W, H, 'plinko.gif');
}

// --- Course de chevaux : steps = positions de chaque cheval à chaque étape (finish = ligne d'arrivée), winner gagne,
// pick = le cheval misé (surligné). ---
export function raceGif(names, steps, finish, winner, pick) {
  const W = 640;
  const lane = 52;
  const top = 18;
  const H = top + names.length * lane + 14;
  const startX = 150;
  const endX = W - 60;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const xOf = (p) => startX + (Math.min(p, finish) / finish) * (endX - startX);

  const draw = (pos, done) => {
    ctx.fillStyle = '#1d5c2e';
    ctx.fillRect(0, 0, W, H);
    names.forEach((name, i) => {
      const y = top + i * lane;
      ctx.fillStyle = i % 2 ? '#c2885a' : '#b97c4d';
      ctx.fillRect(startX - 30, y, W - startX + 10, lane - 6);
      if (i === pick) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(0, y, W, lane - 6);
      }
      ctx.fillStyle = done && i === winner ? '#f5c542' : '#ffffff';
      ctx.font = font(17, { bold: i === pick || (done && i === winner) });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}. ${name}`, 12, y + (lane - 6) / 2, startX - 50);
      // Cheval retourné : l'emoji regarde vers la gauche, la course va vers la droite.
      ctx.save();
      ctx.translate(xOf(pos[i]) + 18, y + (lane - 6) / 2 + 2);
      ctx.scale(-1, 1);
      ctx.font = emojiFont(34);
      ctx.textAlign = 'left';
      ctx.fillText('🏇', 0, 0);
      ctx.restore();
      if (done && i === winner) {
        ctx.font = emojiFont(26);
        ctx.textAlign = 'left';
        ctx.fillText('🏆', endX + 22, y + (lane - 6) / 2);
      }
    });
    // Ligne d'arrivée en damier.
    for (let y = top; y < H - 14; y += 10) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (Math.floor((y - top) / 10) + c) % 2 ? '#111111' : '#ffffff';
        ctx.fillRect(endX + 6 + c * 6, y, 6, 10);
      }
    }
  };

  const frames = [];
  const SUB = 4;
  let prev = names.map(() => 0);
  for (const step of steps) {
    for (let s = 1; s <= SUB; s++) {
      draw(prev.map((p, i) => p + ((step[i] - p) * s) / SUB), false);
      frames.push(snapshot(ctx, W, H, 50));
    }
    prev = step;
  }
  draw(prev, true);
  frames.push(snapshot(ctx, W, H, 1000));
  return encode(frames, W, H, 'course.gif');
}

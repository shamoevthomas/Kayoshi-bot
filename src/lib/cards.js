import { AttachmentBuilder } from 'discord.js';
import { createCanvas } from '@napi-rs/canvas';
import { font } from './fonts.js';
import { encode, snapshot, easeOut } from './casinogif.js';

// Jeu de 52 cartes (blackjack et poker du casino) et rendu de la table en image.
// Figures à la française : V (valet), D (dame), R (roi). Les couleurs sont dessinées (pas de police).
export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R'];
const RED = new Set(['♥', '♦']);

export function newDeck() {
  const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const cardText = (c) => `${c.rank}${c.suit}`;

// --- Dessin ---
const CARD_W = 104;
const CARD_H = 146;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Couleur centrée en (x, y), de taille s.
function drawSuit(ctx, suit, x, y, s) {
  ctx.beginPath();
  if (suit === '♦') {
    ctx.moveTo(x, y - 0.5 * s);
    ctx.quadraticCurveTo(x + 0.18 * s, y - 0.18 * s, x + 0.4 * s, y);
    ctx.quadraticCurveTo(x + 0.18 * s, y + 0.18 * s, x, y + 0.5 * s);
    ctx.quadraticCurveTo(x - 0.18 * s, y + 0.18 * s, x - 0.4 * s, y);
    ctx.quadraticCurveTo(x - 0.18 * s, y - 0.18 * s, x, y - 0.5 * s);
  } else if (suit === '♥') {
    ctx.moveTo(x, y + 0.45 * s);
    ctx.bezierCurveTo(x - 0.15 * s, y + 0.3 * s, x - 0.5 * s, y + 0.05 * s, x - 0.5 * s, y - 0.18 * s);
    ctx.bezierCurveTo(x - 0.5 * s, y - 0.44 * s, x - 0.2 * s, y - 0.52 * s, x, y - 0.26 * s);
    ctx.bezierCurveTo(x + 0.2 * s, y - 0.52 * s, x + 0.5 * s, y - 0.44 * s, x + 0.5 * s, y - 0.18 * s);
    ctx.bezierCurveTo(x + 0.5 * s, y + 0.05 * s, x + 0.15 * s, y + 0.3 * s, x, y + 0.45 * s);
  } else if (suit === '♠') {
    const yy = y - 0.08 * s; // cœur renversé, puis la tige
    ctx.moveTo(x, yy - 0.42 * s);
    ctx.bezierCurveTo(x - 0.15 * s, yy - 0.27 * s, x - 0.5 * s, yy - 0.05 * s, x - 0.5 * s, yy + 0.16 * s);
    ctx.bezierCurveTo(x - 0.5 * s, yy + 0.4 * s, x - 0.2 * s, yy + 0.46 * s, x, yy + 0.24 * s);
    ctx.bezierCurveTo(x + 0.2 * s, yy + 0.46 * s, x + 0.5 * s, yy + 0.4 * s, x + 0.5 * s, yy + 0.16 * s);
    ctx.bezierCurveTo(x + 0.5 * s, yy - 0.05 * s, x + 0.15 * s, yy - 0.27 * s, x, yy - 0.42 * s);
    ctx.moveTo(x, y + 0.1 * s);
    ctx.lineTo(x - 0.17 * s, y + 0.5 * s);
    ctx.lineTo(x + 0.17 * s, y + 0.5 * s);
  } else {
    const r = 0.21 * s;
    ctx.arc(x, y - 0.24 * s, r, 0, Math.PI * 2);
    ctx.moveTo(x - 0.22 * s + r, y + 0.08 * s);
    ctx.arc(x - 0.22 * s, y + 0.08 * s, r, 0, Math.PI * 2);
    ctx.moveTo(x + 0.22 * s + r, y + 0.08 * s);
    ctx.arc(x + 0.22 * s, y + 0.08 * s, r, 0, Math.PI * 2);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 0.16 * s, y + 0.5 * s);
    ctx.lineTo(x + 0.16 * s, y + 0.5 * s);
  }
  ctx.fill();
}

function drawCard(ctx, card, x, y, hidden = false) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.fillStyle = hidden ? '#b3261e' : '#ffffff';
  ctx.fill();
  ctx.restore();

  if (hidden) {
    // Dos de carte : cadre blanc et losanges.
    roundRect(ctx, x + 7, y + 7, CARD_W - 14, CARD_H - 14, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let d = -CARD_H; d < CARD_W + CARD_H; d += 14) {
      ctx.beginPath();
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d - CARD_H, y + CARD_H);
      ctx.moveTo(x + d - CARD_H, y);
      ctx.lineTo(x + d, y + CARD_H);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(34, { bold: true, serif: true });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', x + CARD_W / 2, y + CARD_H / 2 + 2);
    return;
  }

  const color = RED.has(card.suit) ? '#d0021b' : '#111111';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(card.rank === '10' ? 24 : 27, { bold: true });
  ctx.fillText(card.rank, x + 18, y + 31);
  drawSuit(ctx, card.suit, x + 18, y + 47, 17);
  // Coin opposé, à l'envers.
  ctx.save();
  ctx.translate(x + CARD_W - 18, y + CARD_H - 31);
  ctx.rotate(Math.PI);
  ctx.fillText(card.rank, 0, 0);
  drawSuit(ctx, card.suit, 0, 16, 17);
  ctx.restore();

  if (['V', 'D', 'R'].includes(card.rank)) {
    // Figure : cadre doré, lettre et couleur au centre.
    roundRect(ctx, x + 30, y + 22, CARD_W - 60, CARD_H - 44, 6);
    ctx.fillStyle = '#f6e7b0';
    ctx.fill();
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = font(36, { bold: true, serif: true });
    ctx.fillText(card.rank, x + CARD_W / 2, y + CARD_H / 2 + 2);
    drawSuit(ctx, card.suit, x + CARD_W / 2, y + CARD_H / 2 + 26, 22);
  } else {
    drawSuit(ctx, card.suit, x + CARD_W / 2, y + CARD_H / 2 + 4, card.rank === 'A' ? 62 : 48);
  }
}

function pill(ctx, text, cx, y, bg, size = 18) {
  ctx.font = font(size, { bold: true });
  const w = ctx.measureText(text).width + 22;
  roundRect(ctx, cx - w / 2, y, w, size + 12, (size + 12) / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + (size + 12) / 2 + 1);
}

// Fond de la table (redessiné à chaque image des GIF).
function drawTable(ctx, width, height, watermark) {
  roundRect(ctx, 0, 0, width, height, 28);
  const bg = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, width * 0.7);
  bg.addColorStop(0, '#1f7a3f');
  bg.addColorStop(1, '#0b3d1e');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#5c3a1a';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.font = font(86, { bold: true, serif: true });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(watermark, width / 2, height / 2);
}

// Positions x d'une rangée de n cartes centrée sur cx, resserrée si elle dépasse maxW.
function rowXs(n, cx, maxW) {
  const gap = n > 1 ? Math.min(CARD_W + 12, (maxW - CARD_W) / (n - 1)) : 0;
  const total = CARD_W + gap * (n - 1);
  return Array.from({ length: n }, (_, i) => cx - total / 2 + i * gap);
}

// Carte vue de côté pendant qu'on la retourne : sx de 1 à 0 (dos), puis de 0 à 1 (face).
function drawFlipping(ctx, card, x, y, t) {
  const sx = Math.abs(Math.cos(Math.PI * t));
  ctx.save();
  ctx.translate(x + CARD_W / 2, y);
  ctx.scale(Math.max(0.04, sx), 1);
  drawCard(ctx, card, -CARD_W / 2, 0, t < 0.5);
  ctx.restore();
}

// Images d'une distribution : events = [{ draw(ctx, t) }] joués l'un après l'autre (STEPS images chacun), puis
// l'image finale. base(ctx, i) dessine la table avec les cartes déjà posées avant l'événement i.
const DEAL_STEPS = 5;
function dealFrames(W, H, events, base, drawFinal) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const frames = [];
  events.forEach((event, i) => {
    for (let s = 1; s <= DEAL_STEPS; s++) {
      base(ctx, i);
      event.draw(ctx, easeOut(s / DEAL_STEPS));
      frames.push(snapshot(ctx, W, H, 45));
    }
  });
  drawFinal(ctx);
  frames.push(snapshot(ctx, W, H, 1000));
  return frames;
}

// Fond derrière les coins arrondis de la table (le GIF n'a pas de transparence) : le gris de Discord.
const clearBehind = (ctx, W, H) => {
  ctx.fillStyle = '#313338';
  ctx.fillRect(0, 0, W, H);
};

// Table de blackjack : le joueur à gauche, le croupier à droite. hand = { label, cards, hiddenFrom, tag, tagColor }.
// from = ce qui était déjà montré ({ player, dealer, hidden }) : les nouvelles cartes arrivent du sabot (et la carte
// cachée du croupier se retourne) dans un GIF joué une fois ; rien de nouveau → image fixe.
export async function renderBlackjack(player, dealer, from = null) {
  const W = 960;
  const H = 300;
  const hands = [
    { hand: player, cx: W * 0.27, color: '#3b82f6' },
    { hand: dealer, cx: W * 0.73, color: '#dc2626' },
  ];
  const xs = hands.map(({ hand, cx }) => rowXs(hand.cards.length, cx, W * 0.42));
  const hiddenNow = dealer.hiddenFrom !== undefined && dealer.hiddenFrom !== Infinity;
  const was = from ?? { player: 0, dealer: 0, hidden: true };

  // Cartes posées (count[h]), carte cachée du croupier encore de dos (hidden), et sans elle pendant qu'elle se retourne (flipping).
  const drawState = (ctx, count, hidden, tags, flipping = false) => {
    clearBehind(ctx, W, H);
    drawTable(ctx, W, H, 'BLACKJACK');
    hands.forEach(({ hand, cx, color }, h) => {
      pill(ctx, hand.label, cx, 14, color);
      for (let i = 0; i < count[h]; i++) {
        if (flipping && h === 1 && i === 1) continue;
        drawCard(ctx, hand.cards[i], xs[h][i], 60, h === 1 && i === 1 && hidden);
      }
      if (tags) pill(ctx, hand.tag, cx, 226, hand.tagColor ?? 'rgba(0,0,0,0.55)', 22);
    });
  };

  // Événements : nouvelles cartes (au début : joueur, croupier, joueur, croupier), retournement, tirages du croupier.
  const events = [];
  const count = [was.player, was.dealer];
  let hidden = was.hidden;
  const states = [];
  const deal = (h) => {
    const i = count[h];
    const [x, y] = [xs[h][i], 60];
    states.push({ count: [...count], hidden });
    events.push({ draw: (ctx, t) => drawCard(ctx, hands[h].hand.cards[i], W / 2 - CARD_W / 2 + (x - (W / 2 - CARD_W / 2)) * t, -CARD_H + (y + CARD_H) * t, h === 1 && i === 1 && hidden) });
    count[h]++;
  };
  while (count[0] < 2 || count[1] < 2) {
    if (count[0] < 2 && count[0] <= count[1]) deal(0);
    else deal(1);
  }
  while (count[0] < player.cards.length) deal(0);
  if (hidden && !hiddenNow && dealer.cards.length > 1) {
    states.push({ count: [...count], hidden: true, flipping: true });
    events.push({ draw: (ctx, t) => drawFlipping(ctx, dealer.cards[1], xs[1][1], 60, t) });
    hidden = false;
  }
  while (count[1] < dealer.cards.length) deal(1);

  if (!events.length) {
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    drawState(ctx, [player.cards.length, dealer.cards.length], hiddenNow, true);
    return new AttachmentBuilder(await canvas.encode('png'), { name: 'blackjack.png' });
  }
  const frames = dealFrames(
    W,
    H,
    events,
    (ctx, i) => drawState(ctx, states[i].count, states[i].hidden, false, states[i].flipping),
    (ctx) => drawState(ctx, [player.cards.length, dealer.cards.length], hiddenNow, true),
  );
  return encode(frames, W, H, 'blackjack.gif').file;
}

// Main de poker : 5 cartes, « GARDÉE » au-dessus de celles qu'on garde. from = les cartes déjà montrées (texte) :
// les nouvelles arrivent l'une après l'autre dans un GIF ; rien de nouveau (on choisit les cartes à garder) → image fixe.
export async function renderPoker(cards, held, tag, from = null) {
  const W = 700;
  const H = 280;
  const gap = (W - 60 - CARD_W) / 4;
  const xOf = (i) => 30 + i * gap;
  const fresh = cards.map((c, i) => (!from || from[i] !== cardText(c) ? i : -1)).filter((i) => i >= 0);

  const drawState = (ctx, shown, withTag) => {
    clearBehind(ctx, W, H);
    drawTable(ctx, W, H, 'POKER');
    cards.forEach((c, i) => {
      if (held.has(i)) pill(ctx, 'GARDÉE', xOf(i) + CARD_W / 2, 14, '#16a34a', 15);
      if (shown.has(i)) drawCard(ctx, c, xOf(i), 52);
    });
    if (withTag) pill(ctx, tag, W / 2, 214, 'rgba(0,0,0,0.55)', 22);
  };

  const all = new Set(cards.map((_, i) => i));
  if (!fresh.length) {
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    drawState(ctx, all, true);
    return new AttachmentBuilder(await canvas.encode('png'), { name: 'poker.png' });
  }
  const shown = new Set([...all].filter((i) => !fresh.includes(i)));
  const before = [];
  const events = fresh.map((i) => {
    before.push(new Set(shown));
    shown.add(i);
    return { draw: (ctx, t) => drawCard(ctx, cards[i], W / 2 - CARD_W / 2 + (xOf(i) - (W / 2 - CARD_W / 2)) * t, -CARD_H + (52 + CARD_H) * t) };
  });
  const frames = dealFrames(W, H, events, (ctx, i) => drawState(ctx, before[i], false), (ctx) => drawState(ctx, all, true));
  return encode(frames, W, H, 'poker.gif').file;
}

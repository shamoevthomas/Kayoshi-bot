import { FileUploadBuilder, LabelBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder } from 'discord.js';
import { createCanvas } from '@napi-rs/canvas';
import { fetchImage } from './fonts.js';
import { PERSONAL_ROLE_BOUNDS } from './leftroles.js';

// Rôle perso acheté dans la boutique (objet de type « role_perso », lib/shop.js) : un formulaire demande le nom, la
// couleur (un mot comme « brun » ou « bleu ciel », ou un code hex) et, si on veut, une image (icône à côté du pseudo,
// seulement si le serveur a assez de boosts). Le rôle est créé sans aucune permission, rangé entre les deux
// séparateurs des rôles perso (lib/leftroles.js : rendu au membre s'il part et revient), puis donné à l'acheteur, ou
// au membre qu'il a choisi (objet « role_perso_autre » : rôle perso pour un autre membre).

// Couleurs reconnues en toutes lettres (sans accents ni majuscules ; « foncée », « claires »… ramenés au masculin).
// Le noir est 0x010101 : pour Discord, 0 veut dire « pas de couleur ».
const COLOR_WORDS = {
  rouge: 0xe74c3c, 'rouge clair': 0xff6b6b, 'rouge fonce': 0x992d22, bordeaux: 0x800020, cerise: 0xde3163, framboise: 0xc72c48,
  rose: 0xff69b4, 'rose clair': 0xffc0cb, 'rose pale': 0xffc0cb, 'rose fonce': 0xc71585, fuchsia: 0xff00ff, magenta: 0xff00ff,
  violet: 0x9b59b6, 'violet clair': 0xc39bd3, 'violet fonce': 0x6c3483, mauve: 0xb784a7, lilas: 0xc8a2c8, lavande: 0xb57edc,
  indigo: 0x4b0082, prune: 0x8e4585, pourpre: 0x9e0e40,
  bleu: 0x3498db, 'bleu clair': 0x85c1e9, 'bleu ciel': 0x87ceeb, 'bleu fonce': 0x1f3a93, 'bleu marine': 0x000080, marine: 0x000080,
  'bleu nuit': 0x191970, 'bleu roi': 0x4169e1, 'bleu electrique': 0x2c75ff, 'bleu canard': 0x048b9a, turquoise: 0x40e0d0, cyan: 0x00ffff,
  vert: 0x2ecc71, 'vert clair': 0x90ee90, 'vert fonce': 0x1e8449, 'vert pomme': 0x34c924, 'vert sapin': 0x095228, sapin: 0x095228,
  menthe: 0x98ff98, 'vert menthe': 0x98ff98, emeraude: 0x50c878, olive: 0x808000, kaki: 0x8f8f4f, 'vert kaki': 0x8f8f4f,
  jaune: 0xf1c40f, 'jaune clair': 0xfff176, 'jaune fonce': 0xd4ac0d, or: 0xd4af37, dore: 0xd4af37, moutarde: 0xe1ad01, citron: 0xfff44f,
  orange: 0xe67e22, 'orange clair': 0xffb347, 'orange fonce': 0xd35400, saumon: 0xfa8072, corail: 0xff7f50, peche: 0xffcba4, abricot: 0xfbceb1,
  marron: 0x8b4513, brun: 0x6b4226, 'brun clair': 0xa0785a, 'brun fonce': 0x4a2c1d, chocolat: 0x7b3f00, caramel: 0xc68e17,
  noisette: 0x955628, cafe: 0x6f4e37, beige: 0xd9c3a0, creme: 0xfffdd0, sable: 0xc2b280, ocre: 0xcc7722, rouille: 0xb7410e,
  bronze: 0xcd7f32, cuivre: 0xb87333, argent: 0xc0c0c0, argente: 0xc0c0c0,
  noir: 0x010101, blanc: 0xffffff, gris: 0x95a5a6, 'gris clair': 0xc0c0c0, 'gris fonce': 0x555555, anthracite: 0x303030,
  // en anglais
  red: 0xe74c3c, pink: 0xff69b4, purple: 0x9b59b6, blue: 0x3498db, green: 0x2ecc71, yellow: 0xf1c40f, gold: 0xd4af37,
  brown: 0x6b4226, black: 0x010101, white: 0xffffff, grey: 0x95a5a6, gray: 0x95a5a6, silver: 0xc0c0c0,
};
export const COLOR_EXAMPLES = 'rouge, bleu ciel, vert foncé, brun, doré, lavande… ou un code comme #8b4513';

const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => word.replace(/(fonce|clair|pale|argente|dore)es?$/, '$1'))
    .join(' ');

// Couleur écrite par le membre : un mot de la liste, ou un code hex (#8b4513, 8b4513, #fff). Renvoie un entier ou null.
export function parseColorInput(input) {
  const text = (input ?? '').trim();
  const hex = text.match(/^(?:#|0x)?([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return parseInt(full, 16) || 0x010101;
  }
  const word = normalize(text);
  return COLOR_WORDS[word] ?? COLOR_WORDS[word.replace(/^couleur /, '')] ?? null;
}

export const colorHex = (color) => `#${color.toString(16).padStart(6, '0')}`;

// forOther : objet « rôle perso pour un autre membre », le formulaire demande aussi à qui le donner.
export function rolePersoModal(customId, title, { forOther = false } = {}) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45));
  if (forOther) {
    modal.addLabelComponents(
      new LabelBuilder()
        .setLabel('Membre qui reçoit le rôle')
        .setUserSelectMenuComponent(new UserSelectMenuBuilder().setCustomId('member').setRequired(true).setMinValues(1).setMaxValues(1)),
    );
  }
  return modal.addLabelComponents(
      new LabelBuilder()
        .setLabel('Nom du rôle')
        .setTextInputComponent(new TextInputBuilder().setCustomId('name').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)),
      new LabelBuilder()
        .setLabel('Couleur')
        .setDescription('Un mot (rouge, brun, bleu ciel…) ou un code hex (#8b4513)')
        .setTextInputComponent(
          new TextInputBuilder().setCustomId('color').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder('brun'),
        ),
      new LabelBuilder()
        .setLabel('Image du rôle (facultatif)')
        .setDescription('Petite icône à côté de ton pseudo')
        .setFileUploadComponent(new FileUploadBuilder().setCustomId('image').setRequired(false).setMaxValues(1)),
    );
}

// Lit le formulaire. Renvoie { name, color, image, targetId } (image : pièce jointe ou null ; targetId : le membre
// choisi pour un rôle offert, sinon null), ou { error }.
export function readRolePersoForm(interaction, { forOther = false } = {}) {
  let targetId = null;
  if (forOther) {
    const target = interaction.fields.getSelectedUsers('member')?.first();
    if (!target) return { error: 'Choisis le membre qui reçoit le rôle.' };
    if (target.bot) return { error: 'Un bot ne peut pas recevoir de rôle perso.' };
    targetId = target.id;
  }
  const name = interaction.fields.getTextInputValue('name').trim();
  const colorText = interaction.fields.getTextInputValue('color');
  const image = interaction.fields.getUploadedFiles('image')?.first() ?? null;
  if (!name) return { error: 'Donne un nom au rôle.' };
  if (interaction.guild.roles.cache.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
    return { error: `Un rôle s’appelle déjà **${name}** : choisis un autre nom.` };
  }
  const color = parseColorInput(colorText);
  if (color === null) return { error: `Je ne connais pas la couleur « ${colorText.trim()} ». Exemples : ${COLOR_EXAMPLES}.` };
  if (image && !image.contentType?.startsWith('image/')) return { error: 'L’image doit être une image (png, jpg, gif, webp).' };
  return { name, color, image, targetId };
}

// Icône de rôle : l'image ramenée à 128 × 128 en PNG (Discord refuse au-delà de 256 Ko).
async function roleIcon(attachment) {
  const image = await fetchImage(attachment.url);
  if (!image) return null;
  const size = 128;
  const canvas = createCanvas(size, size);
  const scale = Math.max(size / image.width, size / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  canvas.getContext('2d').drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
  return canvas.encode('png');
}

// Crée le rôle, le range entre les séparateurs et le donne. Renvoie { role, notes } ou { error } (rien n'est gardé).
export async function createRolePerso(member, { name, color, image }, reason) {
  const { guild } = member;
  const me = guild.members.me;
  if (!me.permissions.has('ManageRoles')) return { error: 'Il me manque la permission « Gérer les rôles » (préviens un admin).' };
  const notes = [];
  let icon;
  if (image) {
    if (!guild.features.includes('ROLE_ICONS')) notes.push('🖼️ Le serveur n’a pas assez de boosts pour les images de rôle : ton rôle est créé sans image.');
    else {
      icon = await roleIcon(image);
      if (!icon) notes.push('🖼️ Je n’ai pas pu lire ton image : ton rôle est créé sans image.');
    }
  }
  const role = await guild.roles.create({ name, color, permissions: [], hoist: false, mentionable: false, ...(icon ? { icon } : {}), reason }).catch(() => null);
  if (!role) return { error: 'Discord a refusé de créer le rôle (nom ou image refusés ?).' };

  // Juste sous le séparateur du haut des rôles perso, si le bot peut le déplacer jusque-là.
  await guild.roles.fetch().catch(() => {});
  const bounds = PERSONAL_ROLE_BOUNDS.map((id) => guild.roles.cache.get(id)).filter(Boolean);
  if (bounds.length === 2) {
    const top = bounds.reduce((a, b) => (a.position > b.position ? a : b));
    if (top.position < me.roles.highest.position) {
      const index = guild._sortedRoles().map((r) => r.id).indexOf(top.id);
      await role.setPosition(index - 1, { reason }).catch((err) => console.error('[rôle perso] rangement impossible :', err.message));
    }
  }

  const given = await member.roles.add(role, reason).then(() => true).catch(() => false);
  if (!given) {
    await role.delete('Rôle perso : impossible de le donner').catch(() => {});
    return { error: 'Je n’ai pas pu te donner le rôle (hiérarchie des rôles, préviens un admin).' };
  }
  return { role, notes };
}

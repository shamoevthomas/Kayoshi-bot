import {
  EmbedBuilder,
  FileUploadBuilder,
  LabelBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadImage } from '@napi-rs/canvas';
import { getGuildConfig, setGuildConfig } from './store.js';
import { storeUpload, readMedia } from './media.js';
import { parseColorInput, colorHex } from './customrole.js';

// Apparence du système de niveaux, propre à chaque serveur (/modifierembed → 🎚️ Système de niveaux) : couleur des
// embeds (annonces, /niveau, récompenses), de l'anneau de l'avatar et de la barre d'XP, image de fond des cartes et
// message de salaire. data[guildId].levelCard = { color, background, salaryMessage } (background : image gardée par le
// bot, lib/media.js).
export const DEFAULT_LEVEL_COLOR = 0xffffff;
const DEFAULT_BG = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'levelup-bg.jpg');

const settings = (guildId) => getGuildConfig(guildId).levelCard ?? {};
export const levelColor = (guildId) => settings(guildId).color ?? DEFAULT_LEVEL_COLOR;

// Message de salaire (argent d'un palier, /xp recompense … argent) : {user}, {username}, {montant}, {server}.
export const DEFAULT_SALARY_MESSAGE = '💸 Voici ton salaire {user} : 💰 **+{montant}**';
export const salaryMessage = (guildId) => settings(guildId).salaryMessage ?? DEFAULT_SALARY_MESSAGE;

// Images de fond chargées (le fond d'origine, et celui de chaque serveur), gardées en mémoire.
const backgrounds = new Map();
export async function levelBackground(guildId) {
  const url = guildId ? settings(guildId).background : null;
  const key = url ?? 'default';
  if (backgrounds.has(key)) return backgrounds.get(key);
  let image = null;
  try {
    const buffer = url ? (await readMedia(url))?.buffer : readFileSync(DEFAULT_BG);
    image = buffer ? await loadImage(buffer) : null;
  } catch {
    image = null;
  }
  // Image personnalisée introuvable : le fond d'origine.
  if (!image && url) return levelBackground(null);
  backgrounds.set(key, image);
  return image;
}

export const LEVEL_CARD_MODAL = 'lvl_card';

export function levelCardModal(guildId) {
  const current = settings(guildId);
  const color = new TextInputBuilder()
    .setCustomId('color')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(30)
    .setPlaceholder(`${colorHex(levelColor(guildId))} (vide : ne change pas)`);
  return new ModalBuilder()
    .setCustomId(LEVEL_CARD_MODAL)
    .setTitle('🎚️ Système de niveaux')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Couleur (hex ou mot)')
        .setDescription('#5865f2, bleu ciel, doré… ou « défaut » pour le blanc d’origine')
        .setTextInputComponent(color),
      new LabelBuilder()
        .setLabel('Nouvelle image de fond (facultatif)')
        .setDescription('Recadrée pour remplir la carte (620 × 180 environ)')
        .setFileUploadComponent(new FileUploadBuilder().setCustomId('background').setRequired(false).setMaxValues(1)),
      new LabelBuilder()
        .setLabel('Fond actuel')
        .setStringSelectMenuComponent(
          new StringSelectMenuBuilder()
            .setCustomId('reset')
            .setRequired(false)
            .setMinValues(0)
            .setMaxValues(1)
            .addOptions(
              { label: current.background ? 'Garder le fond personnalisé' : 'Garder le fond d’origine', value: 'keep', default: true },
              { label: 'Remettre le fond d’origine', value: 'reset' },
            ),
        ),
      new LabelBuilder()
        .setLabel('Message de salaire')
        .setDescription('{user} mention · {username} pseudo · {montant} argent gagné · {server} serveur')
        .setTextInputComponent(
          new TextInputBuilder().setCustomId('salary').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500).setValue(salaryMessage(guildId)),
        ),
    );
}

// Formulaire envoyé : couleur et/ou fond enregistrés, puis aperçu d'une carte de niveau.
// renderPreview(interaction) → AttachmentBuilder (carte de passage de niveau, lib/levels.js).
export async function handleLevelCardModal(interaction, renderPreview) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '❌ Il faut être administrateur pour changer l’apparence du système de niveaux.', ephemeral: true });
  }
  const { guild } = interaction;
  const next = { ...settings(guild.id) };
  const colorText = interaction.fields.getTextInputValue('color').trim();
  if (/^(defaut|défaut|reset|blanc d.origine)$/i.test(colorText)) delete next.color;
  else if (colorText) {
    const color = parseColorInput(colorText);
    if (color === null) return interaction.reply({ content: `❌ Je ne connais pas la couleur « ${colorText} » : écris un code comme \`#5865f2\` ou un mot comme « bleu ciel ».`, ephemeral: true });
    next.color = color;
  }
  // Message de salaire : vide ou identique à celui d'origine = celui d'origine.
  const salary = interaction.fields.getTextInputValue('salary').trim();
  if (!salary || salary === DEFAULT_SALARY_MESSAGE) delete next.salaryMessage;
  else next.salaryMessage = salary;
  await interaction.deferReply({ ephemeral: true });
  const upload = interaction.fields.getUploadedFiles('background')?.first() ?? null;
  const reset = interaction.fields.getStringSelectValues('reset')?.[0] === 'reset';
  if (upload) {
    const stored = await storeUpload(guild.id, upload);
    if (stored.error) return interaction.editReply(`❌ ${stored.error}`);
    next.background = stored.url;
  } else if (reset) delete next.background;
  setGuildConfig(guild.id, { levelCard: next });

  const preview = await renderPreview(interaction).catch(() => null);
  const embed = new EmbedBuilder()
    .setColor(levelColor(guild.id))
    .setDescription(
      `✅ Apparence du système de niveaux enregistrée.\n` +
        `🎨 Couleur : **${colorHex(levelColor(guild.id))}**${next.color === undefined ? ' (d’origine)' : ''}\n` +
        `🖼️ Fond : **${next.background ? 'personnalisé' : 'd’origine'}**\n` +
        `💸 Salaire : ${next.salaryMessage ? `« ${next.salaryMessage} »` : 'message d’origine'}\n-# Aperçu d’une annonce de niveau :`,
    );
  if (preview) embed.setImage(`attachment://${preview.name}`);
  return interaction.editReply({ embeds: [embed], files: preview ? [preview] : [] });
}


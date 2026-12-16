import { SlashCommandBuilder, PermissionFlagsBits, RateLimitError, EmbedBuilder, ActivityType } from 'discord.js';
import { BOT_MANAGERS, isBotManager } from '../../lib/coowners.js';
import { getBotPresence, setBotPresence } from '../../lib/botpresence.js';

// « modifier » / « reinitialiser » : profil du bot propre à ce serveur (photo, bannière, bio), rien ne change ailleurs.
// « partout » : profil global de Kayøshi (photo, bannière, pseudo, bio), et « statut » : son statut, sur tous les
// serveurs. Ces deux-là sont réservés aux gérants du bot (laysox_off, 50.nn, l0un4tik : lib/coowners.js).
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const LABELS = { avatar: 'photo de profil', banner: 'bannière', bio: 'bio', username: 'pseudo' };
const TYPES = {
  personnalise: { type: ActivityType.Custom, label: 'Statut personnalisé' },
  joue: { type: ActivityType.Playing, label: 'Joue à' },
  regarde: { type: ActivityType.Watching, label: 'Regarde' },
  ecoute: { type: ActivityType.Listening, label: 'Écoute' },
  stream: { type: ActivityType.Streaming, label: 'En stream' },
  participe: { type: ActivityType.Competing, label: 'Participe à' },
  aucun: { type: null, label: 'Pas d’activité' },
};
const STATES = { online: '🟢 En ligne', idle: '🌙 Absent', dnd: '⛔ Ne pas déranger', invisible: '⚫ Invisible' };
const typeLabel = (type) => Object.values(TYPES).find((t) => t.type === type)?.label ?? 'Pas d’activité';

// Image d'une pièce jointe en data URI, avec son vrai type (discord.js marquerait tout en JPEG).
async function toDataUri(attachment) {
  const res = await fetch(attachment.url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) return null;
  return `data:${attachment.contentType};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}

// Chaque changement est noté dans le salon des logs du profil (#logs-profil d'Hanami) : qui, quoi, et
// la nouvelle photo / bannière. Seulement sur le serveur de ce salon.
const PROFILE_LOG_CHANNEL = '1565377976479252480';

async function logProfileChange(interaction, me, sub, changes, bio) {
  const channel = interaction.guild.channels.cache.get(PROFILE_LOG_CHANNEL);
  if (!channel?.isTextBased()) return;
  const lines = Object.keys(changes).map((key) => {
    if (sub === 'reinitialiser') return `• ${LABELS[key]} : remise comme sur le profil global`;
    if (key === 'bio') return `• bio : ${bio ? `« ${bio} »` : '_vide_'}`;
    return `• nouvelle ${LABELS[key]}`;
  });
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setAuthor({ name: '🤖 Profil du bot modifié', iconURL: interaction.user.displayAvatarURL() })
    .setDescription(`${interaction.user} a changé le profil du bot sur ce serveur :\n${lines.join('\n')}`)
    .addFields({ name: 'Par', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true })
    .setTimestamp();
  const avatar = changes.avatar && me?.avatarURL({ size: 256 });
  const banner = changes.banner && me?.bannerURL({ size: 1024 });
  if (avatar) embed.setThumbnail(avatar);
  if (banner) embed.setImage(banner);
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

// Changement du profil global ou du statut : noté dans #logs-profil d'Hanami, d'où que vienne la commande.
async function logGlobalChange(interaction, title, lines, { avatar, banner } = {}) {
  const channel = interaction.client.channels.cache.get(PROFILE_LOG_CHANNEL);
  if (!channel?.isTextBased()) return;
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setAuthor({ name: title, iconURL: interaction.user.displayAvatarURL() })
    .setDescription(`${interaction.user} a changé, sur tous les serveurs :\n${lines.join('\n')}`)
    .addFields(
      { name: 'Par', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
      { name: 'Depuis', value: interaction.guild?.name ?? 'MP', inline: true },
    )
    .setTimestamp();
  if (avatar) embed.setThumbnail(avatar);
  if (banner) embed.setImage(banner);
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

// Attente longue imposée par Discord (voir rejectOnRateLimit dans index.js), ou refus.
function apiErrorText(err) {
  if (err instanceof RateLimitError) {
    const minutes = Math.ceil(Math.max(err.retryAfter, err.timeToReset) / 60_000);
    return `⏸️ Discord limite les changements de profil : réessaie dans **${minutes} min** environ.`;
  }
  return `❌ Discord a refusé le changement : ${err.message}`;
}

// Pièces jointes « avatar » / « banniere » vérifiées. Renvoie { changes } ou { error }.
function imageOptions(interaction) {
  const changes = {};
  for (const [option, key] of [
    ['avatar', 'avatar'],
    ['banniere', 'banner'],
  ]) {
    const attachment = interaction.options.getAttachment(option);
    if (!attachment) continue;
    if (!attachment.contentType?.startsWith('image/')) return { error: `❌ \`${option}\` doit être une image (png, jpg, gif, webp).` };
    if (attachment.size > MAX_IMAGE_BYTES) return { error: `❌ \`${option}\` est trop lourde (10 Mo maximum).` };
    changes[key] = attachment;
  }
  return { changes };
}

const managersOnly = (interaction) =>
  interaction.reply({
    content: `❌ Seuls les gérants du bot (${BOT_MANAGERS.map((id) => `<@${id}>`).join(', ')}) peuvent changer son profil et son statut partout.`,
    ephemeral: true,
    allowedMentions: { parse: [] },
  });

// « /profilbot partout » : photo, bannière et pseudo (profil du compte), bio (« À propos » de l'application).
async function editGlobalProfile(interaction) {
  if (!isBotManager(interaction.user.id)) return managersOnly(interaction);
  const { changes, error } = imageOptions(interaction);
  if (error) return interaction.reply({ content: error, ephemeral: true });
  const username = interaction.options.getString('pseudo');
  const bio = interaction.options.getString('bio');
  if (username !== null) changes.username = username;
  if (!Object.keys(changes).length && bio === null) {
    return interaction.reply({ content: '❌ Donne au moins une photo (`avatar`), une bannière (`banniere`), un `pseudo` ou une `bio`.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });
  for (const key of ['avatar', 'banner']) {
    if (!changes[key]) continue;
    changes[key] = await toDataUri(changes[key]);
    if (!changes[key]) return interaction.editReply('❌ Impossible de récupérer l’image, réessaie.');
  }
  const { client } = interaction;
  const done = [];
  try {
    if (Object.keys(changes).length) {
      await client.user.edit(changes);
      done.push(...Object.keys(changes));
    }
    if (bio !== null) {
      await client.application.edit({ description: bio });
      done.push('bio');
    }
  } catch (err) {
    if (!(err instanceof RateLimitError)) console.error('[profilbot partout]', err);
    const partial = done.length ? `\n-# Déjà changé : ${done.map((key) => LABELS[key]).join(', ')}.` : '';
    return interaction.editReply(apiErrorText(err) + partial);
  }

  const lines = done.map((key) => {
    if (key === 'username') return `• pseudo : **${client.user.username}**`;
    if (key === 'bio') return `• bio : ${bio ? `« ${bio} »` : '_vide_'}`;
    return `• nouvelle ${LABELS[key]}`;
  });
  await logGlobalChange(interaction, '🤖 Profil global du bot modifié', lines, {
    avatar: done.includes('avatar') && client.user.avatarURL({ size: 256 }),
    banner: done.includes('banner') && client.user.bannerURL({ size: 1024 }),
  }).catch((err) => console.error('[profilbot partout]', err));
  return interaction.editReply(
    `✅ Profil du bot mis à jour **sur tous les serveurs** : ${done.map((key) => LABELS[key]).join(', ')}. _(Discord peut mettre quelques minutes à l’afficher partout.)_\n` +
      '-# Sur un serveur où un profil propre a été mis avec `/profilbot modifier`, c’est celui-là qui reste affiché.',
  );
}

// « /profilbot statut » : ce qui n'est pas donné reste comme avant.
async function editStatus(interaction) {
  if (!isBotManager(interaction.user.id)) return managersOnly(interaction);
  const current = getBotPresence();
  const text = interaction.options.getString('texte');
  const kind = interaction.options.getString('type');
  const status = interaction.options.getString('etat');
  const url = interaction.options.getString('lien');
  if (text === null && kind === null && status === null && url === null) {
    return interaction.reply({
      content:
        `ℹ️ Statut actuel : ${STATES[current.status]} · ${typeLabel(current.type)}${current.type !== null && current.text ? ` **${current.text}**` : ''}\n` +
        '-# Change-le avec les options `texte`, `type`, `etat` (et `lien` pour un stream).',
      ephemeral: true,
    });
  }
  const next = {
    status: status ?? current.status,
    type: kind ? TYPES[kind].type : current.type,
    text: text ?? current.text,
    url: url ?? (kind && kind !== 'stream' ? null : current.url),
  };
  if (next.type !== null && !next.text) return interaction.reply({ content: '❌ Donne le `texte` du statut.', ephemeral: true });
  if (next.type === ActivityType.Streaming && !/^https:\/\/(www\.)?(twitch\.tv|youtube\.com)\//i.test(next.url ?? '')) {
    return interaction.reply({ content: '❌ Pour « En stream », Discord demande un `lien` Twitch ou YouTube (https://twitch.tv/…).', ephemeral: true });
  }
  setBotPresence(interaction.client, next);
  const shown = `${STATES[next.status]} · ${typeLabel(next.type)}${next.type !== null ? ` **${next.text}**` : ''}`;
  await logGlobalChange(interaction, '🤖 Statut du bot modifié', [`• ${shown}`]).catch((err) => console.error('[profilbot statut]', err));
  return interaction.reply({ content: `✅ Statut du bot changé partout : ${shown}\n-# Il est gardé après un redémarrage.`, ephemeral: true });
}

export default {
  data: new SlashCommandBuilder()
    .setName('profilbot')
    .setDescription('Changer le profil du bot sur ce serveur ; partout et son statut (gérants du bot).')
    .addSubcommand((s) =>
      s
        .setName('modifier')
        .setDescription('Changer la photo, la bannière et/ou la bio du bot sur ce serveur.')
        .addAttachmentOption((o) => o.setName('avatar').setDescription('Nouvelle photo de profil (image)'))
        .addAttachmentOption((o) => o.setName('banniere').setDescription('Nouvelle bannière (image)'))
        .addStringOption((o) => o.setName('bio').setDescription('Nouvelle bio (190 caractères max)').setMaxLength(190)),
    )
    .addSubcommand((s) =>
      s
        .setName('reinitialiser')
        .setDescription('Revenir au profil global du bot sur ce serveur.')
        .addStringOption((o) =>
          o
            .setName('element')
            .setDescription('Ce qu’il faut remettre comme sur le profil global')
            .setRequired(true)
            .addChoices(
              { name: 'Photo de profil', value: 'avatar' },
              { name: 'Bannière', value: 'banner' },
              { name: 'Bio', value: 'bio' },
              { name: 'Tout', value: 'all' },
            ),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('partout')
        .setDescription('Changer le profil du bot sur tous les serveurs (gérants du bot).')
        .addAttachmentOption((o) => o.setName('avatar').setDescription('Nouvelle photo de profil (image)'))
        .addAttachmentOption((o) => o.setName('banniere').setDescription('Nouvelle bannière (image)'))
        .addStringOption((o) => o.setName('pseudo').setDescription('Nouveau pseudo (2 changements par heure au plus)').setMinLength(2).setMaxLength(32))
        .addStringOption((o) => o.setName('bio').setDescription('Nouvelle bio, « À propos de moi » (400 caractères max)').setMaxLength(400)),
    )
    .addSubcommand((s) =>
      s
        .setName('statut')
        .setDescription('Changer le statut du bot partout (gérants du bot) ; sans option : le statut actuel.')
        .addStringOption((o) => o.setName('texte').setDescription('Texte du statut').setMaxLength(128))
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Type d’activité (statut personnalisé par défaut)')
            .addChoices(...Object.entries(TYPES).map(([value, { label }]) => ({ name: label, value }))),
        )
        .addStringOption((o) =>
          o
            .setName('etat')
            .setDescription('Pastille du bot')
            .addChoices(...Object.entries(STATES).map(([value, name]) => ({ name, value }))),
        )
        .addStringOption((o) => o.setName('lien').setDescription('Lien Twitch ou YouTube (seulement pour « En stream »)').setMaxLength(200)),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'partout') return editGlobalProfile(interaction);
    if (sub === 'statut') return editStatus(interaction);
    let changes = {};

    if (sub === 'reinitialiser') {
      const element = interaction.options.getString('element');
      for (const key of element === 'all' ? ['avatar', 'banner', 'bio'] : [element]) changes[key] = null;
    } else {
      const images = imageOptions(interaction);
      if (images.error) return interaction.reply({ content: images.error, ephemeral: true });
      changes = images.changes;
      const bio = interaction.options.getString('bio');
      if (bio !== null) changes.bio = bio;
      if (!Object.keys(changes).length) {
        return interaction.reply({ content: '❌ Donne au moins une photo (`avatar`), une bannière (`banniere`) ou une `bio`.', ephemeral: true });
      }
    }

    await interaction.deferReply({ ephemeral: true });
    for (const key of ['avatar', 'banner']) {
      if (!changes[key]) continue;
      changes[key] = await toDataUri(changes[key]);
      if (!changes[key]) return interaction.editReply('❌ Impossible de récupérer l’image, réessaie.');
    }

    const bio = changes.bio;
    let me;
    try {
      me = await interaction.guild.members.editMe({ ...changes, reason: `/profilbot par ${interaction.user.tag}` });
    } catch (err) {
      if (!(err instanceof RateLimitError)) console.error('[profilbot]', err);
      return interaction.editReply(apiErrorText(err));
    }

    const what = Object.keys(changes).map((key) => LABELS[key]).join(', ');
    await logProfileChange(interaction, me, sub, changes, bio).catch((err) => console.error('[profilbot]', err));
    return interaction.editReply(
      sub === 'reinitialiser'
        ? `✅ Remis comme sur le profil global, sur ce serveur : ${what}.`
        : `✅ Profil du bot sur ce serveur mis à jour : ${what}. _(Discord peut mettre quelques minutes à l’afficher partout.)_`,
    );
  },
};

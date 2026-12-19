import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getXp, getLevelRank, getXpEvent, getXpBoost } from '../../lib/store.js';
import { levelInfo, levelColor, roleBoost, SERVER_BOOSTER_MULTIPLIER, renderRankCard } from '../../lib/levels.js';

// Niveau d'un membre en image (lib/levels.js : renderRankCard), dans la couleur et sur le fond du système de niveaux
// du serveur (/modifierembed → 🎚️ Système de niveaux) ; les bonus d'XP en cours sont écrits sous l'image.
export default {
  data: new SlashCommandBuilder()
    .setName('niveau')
    .setDescription('Voir ton niveau (ou celui d’un membre).')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('membre').setDescription('Le membre à consulter').setRequired(false)),

  async execute(interaction) {
    const user = interaction.options.getUser('membre') ?? interaction.user;
    if (user.bot) {
      return interaction.reply({ content: '❌ Les bots n’ont pas de niveau.', ephemeral: true });
    }

    await interaction.deferReply();
    const { guild } = interaction;
    const xp = getXp(guild.id, user.id);
    const info = levelInfo(xp);
    const rank = getLevelRank(guild.id, user.id);
    const member = await guild.members.fetch(user.id).catch(() => null);
    const card = await renderRankCard(user, member, { ...info, xp, rank }).catch((err) => {
      console.error('[niveau] image impossible :', err);
      return null;
    });

    const embed = new EmbedBuilder().setColor(levelColor(guild.id));
    if (card) embed.setImage(`attachment://${card.name}`);
    else {
      // Image impossible : le niveau en texte.
      embed
        .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .setTitle(`🎚️ Niveau ${info.level}`)
        .setDescription(
          `**${info.into} / ${info.span}** XP dans ce niveau · encore **${info.toNext}** XP pour le niveau ${info.level + 1}\n` +
            `XP totale **${xp}** · classement ${rank ? `#**${rank}**` : '—'}`,
        );
    }

    // Bonus d'XP en cours : événement du serveur, booster acheté dans la boutique, rôle boosté.
    const now = Date.now();
    const bonuses = [];
    const event = getXpEvent(guild.id);
    if (event?.endsAt > now) bonuses.push(`⚡ Événement ×${event.multiplier} (fin <t:${Math.floor(event.endsAt / 1000)}:R>)`);
    const boost = getXpBoost(guild.id, user.id);
    if (boost?.endsAt > now) bonuses.push(`🚀 Booster ×${boost.multiplier} (fin <t:${Math.floor(boost.endsAt / 1000)}:R>)`);
    // Rôle boosté (/boostrole) ou booster du serveur : le plus fort compte.
    const fromRole = roleBoost(member, 'xp');
    if (fromRole > 1) {
      const booster = member.premiumSinceTimestamp && fromRole === SERVER_BOOSTER_MULTIPLIER;
      bonuses.push(`${booster ? '💎 Booster du serveur' : '🎭 Rôle boosté'} ×${fromRole.toLocaleString('fr-FR')}`);
    }
    if (bonuses.length) embed.addFields({ name: 'Bonus d’XP en cours', value: bonuses.join('\n') });

    return interaction.editReply({ embeds: [embed], files: card ? [card] : [] });
  },
};

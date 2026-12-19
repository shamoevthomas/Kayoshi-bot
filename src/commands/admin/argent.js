import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { addMoney, getMoney, addCoins, getCoins, getBank, addBank, getLivret } from '../../lib/store.js';
import { formatMoney } from '../../lib/shop.js';
import { sendLog, Colors } from '../../lib/logger.js';
import { showBalance } from '../../lib/economy.js';

// /argent (ex-/money) : « voir » son argent (tout le monde), « ajouter » / « retirer » / « tous » (admin) l'argent des
// niveaux (💰, /shop) ou les ximicoins du casino (🪙, commandes « . »). Un retrait de ximicoins prend d'abord dans la
// poche, puis dans la banque s'il n'y en a pas assez en poche.
const CURRENCY = {
  argent: { label: 'Argent', emoji: '💰', get: getMoney, add: addMoney },
  ximicoins: { label: 'Ximicoins', emoji: '🪙', get: getCoins, add: addCoins },
};
const currencyOption = (o, description = 'Argent des niveaux (par défaut) ou ximicoins du casino') =>
  o
    .setName('monnaie')
    .setDescription(description)
    .addChoices({ name: '💰 Argent (niveaux, /shop)', value: 'argent' }, { name: '🪙 Ximicoins (casino)', value: 'ximicoins' });

export default {
  data: new SlashCommandBuilder()
    .setName('argent')
    .setDescription('Voir ton argent et tes ximicoins ; donner ou retirer de l’argent ou des ximicoins (admin).')
    .setDMPermission(false)
    .addSubcommand((s) =>
      s
        .setName('voir')
        .setDescription('Voir ton argent (ou celui d’un membre) : argent des niveaux et ximicoins.')
        .addStringOption((o) => currencyOption(o, 'Seulement l’argent des niveaux ou seulement les ximicoins (facultatif)'))
        .addUserOption((o) => o.setName('membre').setDescription('Le membre à consulter (toi par défaut)')),
    )
    .addSubcommand((s) =>
      s
        .setName('ajouter')
        .setDescription('Donner de l’argent ou des ximicoins à un membre (admin).')
        .addUserOption((o) => o.setName('membre').setDescription('Le membre').setRequired(true))
        .addIntegerOption((o) => o.setName('montant').setDescription('Montant à ajouter').setRequired(true).setMinValue(1))
        .addStringOption((o) => currencyOption(o)),
    )
    .addSubcommand((s) =>
      s
        .setName('tous')
        .setDescription('Donner de l’argent ou des ximicoins à tous les membres du serveur, sans les bots (admin).')
        .addIntegerOption((o) => o.setName('montant').setDescription('Montant pour chaque membre').setRequired(true).setMinValue(1))
        .addStringOption((o) => currencyOption(o)),
    )
    .addSubcommand((s) =>
      s
        .setName('retirer')
        .setDescription('Retirer de l’argent ou des ximicoins à un membre (admin ; ximicoins : poche, puis banque).')
        .addUserOption((o) => o.setName('membre').setDescription('Le membre').setRequired(true))
        .addIntegerOption((o) => o.setName('montant').setDescription('Montant à retirer').setRequired(true).setMinValue(1))
        .addStringOption((o) => currencyOption(o)),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'voir') return showMoney(interaction);
    // ajouter / retirer / tous : la commande est visible de tous (pour « voir »), le droit est vérifié ici.
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ content: '❌ Il faut être **administrateur** pour donner ou retirer de l’argent.', ephemeral: true });
    }
    const amount = interaction.options.getInteger('montant', true);
    const key = interaction.options.getString('monnaie') ?? 'argent';
    const currency = CURRENCY[key];
    if (sub === 'tous') return giveEveryone(interaction, amount, currency);
    const target = interaction.options.getUser('membre', true);
    if (target.bot) return interaction.reply({ content: '❌ Un bot n’a pas de porte-monnaie.', ephemeral: true });

    const add = sub === 'ajouter';
    const { guild } = interaction;
    let delta;
    let after;
    let detail = '';
    if (!add && key === 'ximicoins') {
      // Retrait de ximicoins : la poche d'abord, puis la banque pour le reste.
      const pocket = getCoins(guild.id, target.id);
      const fromPocket = Math.min(pocket, amount);
      const fromBank = Math.min(getBank(guild.id, target.id), amount - fromPocket);
      addCoins(guild.id, target.id, -fromPocket);
      addBank(guild.id, target.id, -fromBank);
      delta = fromPocket + fromBank;
      after = getCoins(guild.id, target.id) + getBank(guild.id, target.id);
      if (fromBank) detail = ` (🪙 ${formatMoney(fromPocket)} de la poche, 🪙 ${formatMoney(fromBank)} de la banque)`;
    } else {
      const before = currency.get(guild.id, target.id);
      after = currency.add(guild.id, target.id, add ? amount : -amount);
      delta = Math.abs(after - before);
    }
    const left = !add && key === 'ximicoins' ? 'poche + banque' : 'nouveau solde';
    const short = !add && delta < amount ? `\n-# Il n’avait que ${currency.emoji} ${formatMoney(delta)} : tout lui a été retiré.` : '';

    await sendLog(
      guild,
      new EmbedBuilder()
        .setColor(add ? Colors.join : Colors.leave)
        .setAuthor({ name: add ? `${currency.emoji} ${currency.label} ajouté` : `💸 ${currency.label} retiré` })
        .setDescription(`${add ? '+' : '-'}${formatMoney(delta)} ${currency.emoji} à ${target}${detail} (${left} : ${formatMoney(after)})`)
        .addFields({ name: 'Par', value: `${interaction.user}`, inline: true })
        .setTimestamp(),
    );

    // Un don est visible de tous (le membre est mentionné) ; un retrait reste entre le staff et le bot.
    await interaction.reply({
      content: `✅ ${add ? '+' : '-'}${currency.emoji} **${formatMoney(delta)}** ${add ? 'donné à' : 'retiré à'} ${target}${detail}. ${left[0].toUpperCase()}${left.slice(1)} : ${currency.emoji} **${formatMoney(after)}**.${short}`,
      ephemeral: !add,
      allowedMentions: { users: add ? [target.id] : [] },
    });
  },
};

// /argent voir : tout (comme .bal), ou seulement l'argent des niveaux, ou seulement les ximicoins.
async function showMoney(interaction) {
  const which = interaction.options.getString('monnaie');
  if (!which) return showBalance(interaction);
  const { guild } = interaction;
  const user = interaction.options.getUser('membre') ?? interaction.user;
  if (user.bot) return interaction.reply({ content: '❌ Un bot n’a pas de porte-monnaie.', ephemeral: true });
  const embed = new EmbedBuilder().setAuthor({ name: user.displayName ?? user.username, iconURL: user.displayAvatarURL() });
  if (which === 'argent') {
    embed
      .setColor(0xf5c542)
      .setTitle('💰 Argent des niveaux')
      .setDescription(`**${formatMoney(getMoney(guild.id, user.id))}** 💰\n-# Gagné en étant actif et en passant des niveaux, à dépenser dans \`/shop\`.`);
  } else {
    const pocket = getCoins(guild.id, user.id);
    const bank = getBank(guild.id, user.id);
    const livret = getLivret(guild.id, user.id).amount;
    embed
      .setColor(0x2ecc71)
      .setTitle('🪙 Ximicoins')
      .setDescription(
        [
          `👛 **Poche :** 🪙 ${formatMoney(pocket)}`,
          `🏦 **Banque :** 🪙 ${formatMoney(bank)}`,
          `📘 **Livret A :** 🪙 ${formatMoney(livret)}`,
          `💎 **Total :** 🪙 **${formatMoney(pocket + bank + livret)}**`,
          '-# Les ximicoins servent au casino (commandes « . »).',
        ].join('\n'),
      );
  }
  return interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
}

// /argent tous : le même montant pour chaque membre du serveur (les bots sont ignorés).
async function giveEveryone(interaction, amount, currency) {
  const { guild } = interaction;
  await interaction.deferReply({ ephemeral: true });
  const members = await guild.members.fetch().catch(() => null);
  if (!members) return interaction.editReply('❌ Je n’ai pas pu récupérer la liste des membres.');
  const humans = [...members.values()].filter((m) => !m.user.bot);
  for (const m of humans) currency.add(guild.id, m.id, amount);
  await sendLog(
    guild,
    new EmbedBuilder()
      .setColor(Colors.join)
      .setAuthor({ name: `${currency.emoji} ${currency.label} donné à tout le serveur` })
      .setDescription(`+${formatMoney(amount)} ${currency.emoji} pour chacun des **${humans.length}** membres`)
      .addFields({ name: 'Par', value: `${interaction.user}`, inline: true })
      .setTimestamp(),
  );
  return interaction.editReply(`✅ +${currency.emoji} **${formatMoney(amount)}** donnés à chacun des **${humans.length}** membres du serveur.`);
}

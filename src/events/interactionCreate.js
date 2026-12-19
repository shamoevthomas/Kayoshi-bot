import { Events } from 'discord.js';
import { handleModerationInteraction } from '../lib/moderation.js';
import { handleTicketInteraction } from '../lib/tickets.js';
import { handleTempVoiceInteraction } from '../lib/tempvoice.js';
import { handleGiveawayInteraction } from '../lib/giveaways.js';
import { handleAvisInteraction } from '../lib/avis.js';
import { handleEmbedBuilderInteraction } from '../lib/embedbuilder.js';
import { handleLoveInteraction } from '../lib/lovecalc.js';
import { handleGuessFlagInteraction } from '../lib/guessflag.js';
import { handleWouldYouRatherInteraction } from '../lib/wouldyourather.js';
import { handleFamilyInteraction } from '../lib/family.js';
import { openShop, handleShopInteraction } from '../lib/shop.js';
import { handleLevelCardForm } from '../lib/levels.js';
import { LEVEL_CARD_MODAL } from '../lib/levelcard.js';
import { handleConfessionInteraction } from '../lib/confessions.js';
import { handleQuoteInteraction } from '../lib/quote.js';
import { HELP_MENU_ID, handleHelpInteraction } from '../lib/help.js';
import { handleDropInteraction } from '../lib/moneydrops.js';
import { handleStatusRoleModal } from '../lib/statusrole.js';
import { handleTopInteraction } from '../lib/leaderboards.js';
import { handleQuizInteraction } from '../lib/quiz.js';
import { handleCasinoInteraction } from '../lib/casino.js';
import { handleDuelInteraction } from '../lib/duel.js';
import { handleCounterInteraction } from '../lib/counting.js';
import { handleStatChannelsInteraction } from '../lib/statchannels.js';
import { handleGiftInteraction, handleWagonInteraction } from '../lib/earnings.js';
import { handleCasinoShopInteraction } from '../lib/casinoshop.js';
import { handleTeamInteraction } from '../lib/teams.js';
import { handleTradeInteraction } from '../lib/trade.js';
import { handlePokemonGameInteraction } from '../lib/pokemongame.js';
import { handleMassDmInteraction } from '../lib/massdm.js';
import { handleSecurityInteraction } from '../lib/security.js';
import { handleUndercoverInteraction } from '../lib/undercover.js';
import { handleWerewolfInteraction } from '../lib/werewolf.js';
import { handleConfigPanel } from '../lib/configpanel.js';
import { handleSportInteraction } from '../lib/sport.js';

export default {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Composants (boutons, menus) + formulaires persistants : modération & tickets
    if (interaction.isMessageComponent() || interaction.isModalSubmit()) {
      const cid = interaction.customId ?? '';
      try {
        if (cid.startsWith('mod_')) return void (await handleModerationInteraction(interaction));
        if (cid.startsWith('ticket_')) return void (await handleTicketInteraction(interaction));
        if (cid.startsWith('tv_')) return void (await handleTempVoiceInteraction(interaction));
        if (cid.startsWith('gw_')) return void (await handleGiveawayInteraction(interaction));
        if (cid.startsWith('avis_')) return void (await handleAvisInteraction(interaction));
        if (cid.startsWith('emb_')) return void (await handleEmbedBuilderInteraction(interaction));
        if (cid.startsWith('lc_')) return void (await handleLoveInteraction(interaction));
        if (cid.startsWith('gf_')) return void (await handleGuessFlagInteraction(interaction));
        if (cid.startsWith('tp_')) return void (await handleWouldYouRatherInteraction(interaction));
        if (cid.startsWith('fam_')) return void (await handleFamilyInteraction(interaction));
        if (cid.startsWith('conf_')) return void (await handleConfessionInteraction(interaction));
        if (cid.startsWith('qt_')) return void (await handleQuoteInteraction(interaction));
        if (cid === HELP_MENU_ID) return void (await handleHelpInteraction(interaction));
        if (cid.startsWith('drop_claim:')) return void (await handleDropInteraction(interaction));
        if (cid.startsWith('stat_kw:')) return void (await handleStatusRoleModal(interaction));
        if (cid.startsWith('top:')) return void (await handleTopInteraction(interaction));
        if (cid.startsWith('quiz_ans:')) return void (await handleQuizInteraction(interaction));
        if (cid.startsWith('cas_')) return void (await handleCasinoInteraction(interaction));
        if (cid.startsWith('duel:')) return void (await handleDuelInteraction(interaction));
        if (cid.startsWith('cpt:')) return void (await handleCounterInteraction(interaction));
        if (cid.startsWith('sst:')) return void (await handleStatChannelsInteraction(interaction));
        if (cid.startsWith('gift:')) return void (await handleGiftInteraction(interaction));
        if (cid.startsWith('wag:')) return void (await handleWagonInteraction(interaction));
        if (cid.startsWith('cshop:')) return void (await handleCasinoShopInteraction(interaction));
        if (cid.startsWith('team_inv:')) return void (await handleTeamInteraction(interaction));
        if (cid.startsWith('trd:')) return void (await handleTradeInteraction(interaction));
        if (cid.startsWith('pkm:')) return void (await handlePokemonGameInteraction(interaction));
        if (cid.startsWith('dml_')) return void (await handleMassDmInteraction(interaction));
        if (cid.startsWith('sec:')) return void (await handleSecurityInteraction(interaction));
        if (cid.startsWith('uc:')) return void (await handleUndercoverInteraction(interaction));
        if (cid.startsWith('lg:')) return void (await handleWerewolfInteraction(interaction));
        if (cid.startsWith('cfgp:')) return void (await handleConfigPanel(interaction));
        if (cid.startsWith('sport:')) return void (await handleSportInteraction(interaction));
        if (cid === LEVEL_CARD_MODAL) return void (await handleLevelCardForm(interaction));
        if (cid === 'shop_open') return void (await openShop(interaction));
        if (cid.startsWith('shop_')) return void (await handleShopInteraction(interaction));
      } catch (err) {
        console.error(err);
        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply({ content: 'Une erreur est survenue.', ephemeral: true }).catch(() => {});
        }
      }
      // Les composants "cfg_", "log_", "bilan_" sont gérés par des collecteurs dans leurs commandes.
      return;
    }

    // Autocomplétion des options (ex. /modifierembed)
    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);
      await command?.autocomplete?.(interaction).catch((err) => console.error(err));
      return;
    }

    // Commandes slash, et clic droit sur un message → Applications (Quote).
    if (!interaction.isChatInputCommand() && !interaction.isMessageContextMenuCommand()) return;
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) return;
    try {
      await command.execute(interaction);
    } catch (err) {
      console.error(err);
      const reply = { content: 'Une erreur est survenue.', ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(reply).catch(() => {});
      } else {
        await interaction.reply(reply).catch(() => {});
      }
    }
  },
};

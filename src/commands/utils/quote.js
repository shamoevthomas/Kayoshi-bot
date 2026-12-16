import { ApplicationCommandType, ApplicationIntegrationType, ContextMenuCommandBuilder, InteractionContextType } from 'discord.js';
import { quoteButtons, quoteText, renderQuote } from '../../lib/quote.js';

// Clic droit (ou appui long) sur un message → Applications → Quote : la même citation en image que « @Kayoshi » en
// réponse à un message (lib/quote.js). Aussi en application externe (bot installé sur son compte) : MP, groupes et
// serveurs sans le bot ; commande globale (voir deploy-commands.js). Les boutons (thème, couleur, police,
// supprimer) ne sont mis que là où le bot peut relire le message cité : ses serveurs et ses MP.
export default {
  data: new ContextMenuCommandBuilder()
    .setName('Quote')
    .setType(ApplicationCommandType.Message)
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel),

  async execute(interaction) {
    const message = interaction.targetMessage;
    if (!quoteText(message)) return interaction.reply({ content: '❌ Ce message n’a pas de texte à citer.', ephemeral: true });
    await interaction.deferReply();
    const state = { light: false, color: false, bold: false, serif: false };
    const image = await renderQuote(message, state).catch((err) => {
      console.error('[quote] image impossible :', err);
      return null;
    });
    if (!image) return interaction.editReply('❌ Je n’ai pas réussi à créer la citation.');
    const canReread = interaction.inCachedGuild() || interaction.context === InteractionContextType.BotDM;
    return interaction.editReply({
      files: [image],
      components: canReread ? [quoteButtons(state, message.id, interaction.user.id)] : [],
      allowedMentions: { parse: [] },
    });
  },
};

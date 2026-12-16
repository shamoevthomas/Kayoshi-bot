import { ActivityType } from 'discord.js';
import { getGuildConfig, setGuildConfig } from './store.js';

// Statut du bot (/profilbot statut) : gardé dans les données de Hanami et remis à chaque démarrage. Par défaut, le
// statut personnalisé « .gg/hanamifr », en ligne.
const HOME = '1563159382361907350';
export const DEFAULT_PRESENCE = { status: 'online', type: ActivityType.Custom, text: '.gg/hanamifr', url: null };

export const getBotPresence = () => ({ ...DEFAULT_PRESENCE, ...getGuildConfig(HOME).botPresence });

// type null : pas d'activité (seulement la pastille en ligne / absent…).
export function applyBotPresence(client, presence = getBotPresence()) {
  const { status, type, text, url } = presence;
  const activities =
    type === null || !text
      ? []
      : [type === ActivityType.Custom ? { name: text, state: text, type } : { name: text, type, ...(url ? { url } : {}) }];
  client.user.setPresence({ status, activities });
}

export function setBotPresence(client, presence) {
  setGuildConfig(HOME, { botPresence: presence });
  applyBotPresence(client, presence);
}

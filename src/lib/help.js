import { ActionRowBuilder, EmbedBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder } from 'discord.js';
import { Colors } from './logger.js';

// /help : un menu déroulant (« help_menu ») avec une page par catégorie. Chaque catégorie a une
// courte présentation de son fonctionnement (about) puis ses commandes, une par ligne
// « **/commande** — description » (sous-commandes résumées : `config` `on` `off`…).
// Le menu est géré par le routeur d'interactionCreate : il marche aussi après un redémarrage.
const CATEGORIES = [
  {
    key: 'moderation',
    emoji: '🔨',
    name: 'Modération',
    summary: 'Sanctions, avertissements, salons et pseudos',
    about:
      'Pour sanctionner et encadrer les membres. Les sanctions sont envoyées en MP au membre (avec ou sans ton pseudo) ' +
      'et loggées dans le salon des sanctions.',
    lines: [
      ['/ban', 'Bannir un membre, ou un utilisateur absent du serveur avec son `id`'],
      ['/unban', 'Débannir un utilisateur via son ID, ou tout le monde avec `tout` (administrateurs, avec confirmation)'],
      ['/kick', 'Expulser un membre du serveur'],
      ['/mute', 'Rendre un membre muet (timeout) pour une durée'],
      ['/unmute', 'Retirer le mute (timeout) d’un membre'],
      ['/warn', 'Donner un avertissement à un membre'],
      ['/delwarn', 'Retirer un avertissement précis (son numéro est dans /casier), ou tous avec `tout`'],
      ['/casier', 'Sanctions d’un membre, ou de tout le serveur sans membre (avertissements avec leur numéro, mutes, kicks, bans, deranks), avec dates et modérateurs ; option `sanction` pour un seul type'],
      ['/config → Sanctions', 'Créer le salon qui regroupe toutes les sanctions (au lieu des logs)'],
      ['/purge', 'Supprimer des messages dans ce salon, ou ceux d’un membre dans tous les salons'],
      ['+snipe · +snipe 2', 'Réaffiche le dernier message supprimé du salon (`+snipe 2` l’avant-dernier, jusqu’à `+snipe 5`), avec ses images, pendant 1 h (staff avec « Gérer les messages », et membres qui ont le rôle du statut ou du tag, Loyal) ; si le staff supprime la réponse du bot, ce message ne peut plus être réaffiché'],
      ['+lock · +unlock', 'Verrouiller (`+lock [raison]`) / déverrouiller l’écriture dans ce salon pour @everyone (staff : permission « Gérer les salons »)'],
      ['+lockdown · +unlockdown', 'Verrouiller l’écriture dans **tous** les salons d’un coup pour @everyone (raid…), puis tout rouvrir exactement comme avant (staff)'],
      ['+hide · +unhide', 'Masquer / réafficher ce salon (ou `+hide #salon`) pour @everyone (staff : permission « Gérer les salons »)'],
      ['/slowmode', 'Régler le mode lent du salon (0 = off)'],
      ['/nick', 'Changer ou réinitialiser le pseudo d’un membre'],
      ['/lockpseudo · /unlockpseudo', 'Imposer un pseudo à un membre (il ne peut plus se renommer, sauf staff) / le libérer'],
      ['/listepseudo', 'Membres qui n’ont pas le droit de se renommer'],
    ],
  },
  {
    key: 'roles',
    emoji: '🎭',
    name: 'Rôles & grades',
    summary: 'Donner ou retirer des rôles, rank / derank, rôles automatiques',
    about:
      'Gestion des rôles à la main (un modérateur ne peut pas donner un rôle au niveau du sien ou au-dessus), ' +
      'annonces de rank / derank, et rôles donnés automatiquement selon le statut, le tag du serveur ou des incompatibilités.',
    lines: [
      ['/role', '`membre` — ajouter ou retirer un rôle à un membre (bascule) · `create` — créer un rôle (nom, couleur, dégradé ou holographique) · `change` — modifier un rôle : nom, couleur (dégradé, holographique) et/ou emplacement (juste au-dessus ou en dessous d’un autre rôle)'],
      ['/roletempo', 'Donner un rôle à un membre pour une durée (ex : `15m`), retiré automatiquement à la fin'],
      ['/massrole', '`donner` `retirer` un rôle à plusieurs membres'],
      ['/rank', 'Donner jusqu’à 6 rôles à un membre et l’annoncer en embed (« Rank up par @staff »)'],
      ['/derank', 'Retirer jusqu’à 5 rôles à un membre, le prévenir en MP et l’annoncer (« Derank par @staff »)'],
      ['/config → Rank / derank', 'Choisir le salon et les messages des annonces de /rank et /derank'],
      ['Statut, tag et boost', 'Mettre `/hanamifr` ou `.gg/hanamifr` dans son statut, et porter le tag du serveur, rapportent chacun une fois **+3 niveaux, 💰 500 et 🪙 500** (le double pour un booster) ; booster le serveur rapporte une fois **+6 niveaux, 💰 1 000 et 🪙 1 000** et donne le rôle du statut et du tag tant qu’on boost (prévenu en MP, noté dans les logs)'],
      ['/statut', '`role` — rôle donné aux membres qui ont un mot-clé dans leur statut (activer → mots-clés, un par ligne ; désactiver)'],
      ['/tagrole', '`activer` `desactiver` `voir` — rôle si le tag du serveur est porté'],
      ['/antirole', '`ajouter` `liste` `retirer` — rôles incompatibles (ex : Actif retire Nouveau)'],
    ],
  },
  {
    key: 'arrivals',
    emoji: '🛡️',
    name: 'Arrivées & vérification',
    summary: 'Captcha anti-bot, bienvenue, départs, MP d’arrivée, invitations',
    about:
      'À son arrivée, un membre passe la vérification anti-bot (captcha) si elle est configurée, reçoit le message ' +
      'de bienvenue et, si activé, un MP. Les comptes créés il y a moins de 2 jours sont expulsés automatiquement. ' +
      'Le bot repère aussi quelle invitation chaque nouveau membre a utilisée et la compte à son parrain, ' +
      'en suivant ceux qui sont repartis. Un membre qui revient récupère ses rôles perso (sauf ceux qui donnent ' +
      'des permissions de gestion ou de modération), notés dans le log d’arrivée.',
    lines: [
      ['/config → Accueil → Vérification', 'Activer ou désactiver la vérification anti-bot (captcha), et la configurer (salon, rôle, essais, kick, mention) — désactivée : les nouveaux reçoivent directement le rôle'],
      ['/passer-verif', 'Valider manuellement la vérification d’un membre, ou de tous les non-vérifiés avec `tout` (administrateurs)'],
      ['/config → Accueil → Bienvenue', 'Configurer le message de bienvenue (arrivées), avec un GIF en lien ou en fichier'],
      ['/config → Accueil → Départ', 'Configurer le message de départ, avec un GIF en lien ou en fichier'],
      ['/config → Accueil → MP d’arrivée', 'Message privé envoyé à chaque membre qui rejoint le serveur (vide = désactivé)'],
      ['/bilan', 'Bilan des arrivées et départs sur une période'],
      ['/config → Invitations', '`salon` `desactiver` — salon de suivi des invitations'],
      ['/invitations', 'Suivi des invitations d’un membre (total, détail, palier)'],
      ['/invitrank', '`ajouter` `liste` `retirer` — paliers de rôles selon les invitations'],
    ],
  },
  {
    key: 'tickets',
    emoji: '🎫',
    name: 'Tickets',
    summary: 'Panneau, motifs, staff, avis et fermeture',
    about:
      'Les membres ouvrent un ticket depuis le panneau (menu des motifs). Le staff le prend en charge (le reste du staff ne peut alors plus y écrire, jusqu’à ce qu’il le rende), peut ajouter un membre, ' +
      'puis le ferme avec une raison : transcription archivée et MP au membre (avec un avis ⭐ si activé). ' +
      'Sans message pendant 3 jours, le bot mentionne le staff et demande s’il faut le fermer.',
    lines: [
      ['+close · +reopen · +delete', '`+close [raison]` dans un ticket : le fermer comme le bouton 🔒 (staff du ticket ou son auteur) · `+reopen` : le rouvrir · `+delete` : le supprimer après 5 s (fermé d’abord s’il était ouvert, pour garder la transcription) — `+reopen` et `+delete` marchent aussi depuis un autre salon avec le numéro du ticket (staff du ticket ou propriétaire)'],
      ['/config → Tickets', 'Configurer le système de tickets (assistant guidé)'],
      ['/roleticket', '`ajouter` `retirer` — rôle du staff des tickets (accès + mention à l’ouverture)'],
      ['/messageticket', 'Premier message envoyé dans un ticket, pour un motif (`[@]` = mention de l’auteur)'],
      ['/modifierembedticket', 'Changer l’embed d’ouverture d’un ticket (GIF et miniature en lien ou en fichier, couleur, titre — pour tous les motifs ou un seul) et le texte de chaque motif'],
      ['/config → Avis tickets', '`activer` `desactiver` `voir` — avis (⭐) à la fermeture (ticket 1, 2 ou les deux)'],
    ],
  },
  {
    key: 'levels',
    emoji: '📈',
    name: 'Système de niveaux',
    summary: 'XP par message et en vocal, événements, boosters, récompenses',
    about:
      'Chaque message rapporte de l’XP selon sa longueur (de 3 à 75 XP, au plus une fois toutes les 3 s), et chaque minute ' +
      'en conversation vocale 5 XP (sans sourdine, à 2 au moins, hors AFK). Un événement du staff (×2 ou ×3), un booster ' +
      'acheté dans la boutique et un rôle boosté (ex : VIP) multiplient l’XP ; booster le serveur donne ×1,8. Passer un niveau rapporte 💰 200, s’annonce avec une carte en image et met à ' +
      'jour les rôles-récompenses : en addition (gardés) ou évolutifs (remplacés au palier suivant), dès le niveau 0. ' +
      'Un palier peut aussi donner de l’argent.',
    lines: [
      ['/niveau', 'Ton niveau en image (ou celui d’un membre) : rang, niveau, barre d’XP et XP totale, sur le fond et dans la couleur du serveur ; bonus d’XP en cours en dessous'],
      ['/top', 'Classements en onglets : niveaux, argent, ximicoins, poche, teams, réputation, messages, vocal, invitations et quiz'],
      ['/xp', '`ajouter` `retirer` — donner ou retirer des niveaux à un membre ; `definir` — fixer son XP ou son niveau ; `evenement` — XP ×2 ou ×3 pour tout le serveur pendant une durée ; `recompense` — paliers : rôle (addition ou évolutif) et/ou argent (admin)'],
      ['/config → Niveaux', '`activer` `desactiver` `voir` `message` — activer le système (désactivé quand le bot arrive sur un nouveau serveur) et personnaliser l’annonce de passage de niveau (admin)'],
    ],
  },
  {
    key: 'economy',
    emoji: '💰',
    name: 'Économie & boutique',
    summary: 'Argent des niveaux : quêtes, drops, membres de la semaine, rôles boostés, boutique',
    about:
      'L’**argent** 💰 se gagne en étant actif : en écrivant (💰 5 par message, 25 au-delà de 125 caractères), en passant des niveaux (💰 200), ' +
      'avec les drops d’argent à ramasser dans les salons, les quêtes, le quiz, les giveaways et les récompenses des membres de la ' +
      'semaine (top 3 messages et top 3 vocal, chaque lundi). Un rôle boosté (ex : VIP ×1,3) fait gagner plus en étant actif, et booster le serveur donne ×1,8. ' +
      'Il se dépense dans la boutique `/shop` : rôles, rôles temporaires, boosters d’XP, objets personnalisés qui ouvrent un ticket. ' +
      'Les **ximicoins** 🪙 du casino sont une monnaie à part, qui ne sert pas dans `/shop` : catégorie 🎰 Casino.',
    lines: [
      ['/boostrole', '`ajouter` `retirer` `liste` — rôle qui fait gagner plus d’XP et/ou d’argent (ex : VIP ×1,3) ; les boosters du serveur ont d’office ×1,8 d’XP et d’argent (le plus fort bonus compte) (admin)'],
      ['/pay', 'Donner de l’argent 💰 à un membre (`montant` : 500, 2k, moitié, tout), ou des ximicoins 🪙 avec l’option `monnaie` — noté dans les logs'],
      ['/shop', 'Boutique : acheter des objets avec ton argent et voir ton inventaire — chaque jour, un objet en promo à -10 % ; chaque achat est noté dans #logs-boutique'],
      ['/quetes', '`voir` — quêtes de la semaine et ta progression ; `ajouter` `retirer` (staff) : objectif en messages, minutes de vocal, drops ou dailies, récompense en argent et/ou niveaux'],
      ['/config → Économie', '`drops` (salons, montants, fréquence) · `semaine` (argent du top 1/2/3 messages et vocal, rôle) · `voir` (admin)'],
      ['/argent', '`voir` — ton argent et tes ximicoins (ou ceux d’un membre ; option `monnaie` pour n’en voir qu’un) · `ajouter` `retirer` — donner / retirer de l’argent ou des ximicoins à un membre (un retrait de ximicoins prend dans la poche, puis dans la banque) · `tous` — à tous les membres du serveur (admin)'],
      ['/item', '`ajouter` `retirer` — objet de la boutique (types : personnalisé (ticket), rôle permanent, rôle temporaire, booster d’XP, rôle perso et rôle perso pour un autre membre (formulaire : nom, couleur en mots ou en hex, image)) · `modifier` — nom, prix ou description (admin)'],
      ['/config → Boutique', 'Titre, description et couleur de la boutique (admin)'],
      ['/history-shop', 'Historique des achats de la boutique, ou ceux d’un membre (admin)'],
    ],
  },
  {
    key: 'casino',
    emoji: '🎰',
    name: 'Casino',
    summary: 'Commandes « . » : banque, livret, bourse, work, mine, vols, blackjack, poker, roulette…',
    about:
      'Le casino se joue avec des commandes qui commencent par un **point**, écrites dans le chat (ex : `.balance`). ' +
      '`.help` les liste toutes, `.help <commande>` explique l’une d’elles. On joue avec des **ximicoins** 🪙, une monnaie à part de l’argent ' +
      'des niveaux (les ximicoins ne servent pas dans `/shop`, et l’argent ne sert pas au casino). On mise les ximicoins de sa **poche** (`500`, `2k`, `all`) ; ' +
      'la poche peut se faire voler, la **banque** et le **livret A** sont à l’abri. Classements : `/top coins`, `/top poche`, `/top réputation`.',
    lines: [
      ['.help', 'La liste des commandes du casino, et `.help <commande>` pour les détails'],
      ['.balance · .dep · .with · .livret', 'Poche, banque et livret A d’un membre · déposer (on garde 💰 200 en poche) · retirer · livret A (1 % d’intérêts par jour, plafond 25 000, historique)'],
      ['.shop · .buy', 'Boutique du casino : bâtiments qui rapportent toutes les 2 h (Bar 2 000 → +100 … Mairie 8 000 → +600), anti-rob (3 h, 🪙 3 000), wagon (🪙 1 500, débloque `.mine` et `.wagon`), canne à pêche (🪙 1 500, débloque `.fish`)'],
      ['.daily · .work · .slut · .gift · .roue', 'Daily (100, +10 par jour de série jusqu’à 200) · petit boulot (1 h) · soirée à risque (1 h) · trois cartes, une seule cache le gros lot (2 h) · roue de la fortune (une fois par jour : ximicoins, XP, booster… ou rien)'],
      ['.mine · .wagon', 'Avec un wagon : miner des minerais (1 h), qui vont dans le wagon · voir le wagon et tout revendre'],
      ['.fish', 'Avec une canne à pêche : pêcher un poisson (1 h), revendu aussitôt — du poisson doré au requin… ou une vieille botte'],
      ['.rob · .antivol', 'Voler la poche d’un membre (45 %, amende sinon, 1 h) · acheter l’anti-rob de la boutique (3 h de protection)'],
      ['.pay · .trade · .rep', 'Donner des ximicoins · acheter un objet à un membre (il accepte avec un bouton, noté dans les logs) · +1 de réputation à un membre ou une team (1 par jour)'],
      ['.team', '`creer` (🪙 500) `inviter` `quitter` `expulser` `dissoudre` `info` · `deposer` `retirer` (coffre commun) · `acheter soldats|cadenas` · `attaquer <nom>` (piller le coffre d’une autre team, toutes les 2 h ; chaque cadenas bloque une attaque)'],
      ['.activity', 'Lance Poker Night, l’activité casino de Discord, dans ton salon vocal'],
      ['.bj · .poker · .roulette · .slots · .pf', 'Blackjack et poker (les cartes arrivent en GIF), roulette, machine à sous, pile ou face (avec un GIF qui tourne jusqu’au résultat) — bouton 🔁 Rejouer'],
      ['.mines · .hilo · .crash · .course', 'Démineur (encaisse avant la bombe) · carte plus haute ou plus basse · multiplicateur qui monte jusqu’au crash · course de chevaux en GIF (×4,75)'],
      ['.gratter · .tour · .plinko', 'Ticket à gratter (trois symboles identiques, jusqu’à ×100) · monter une tour de 8 étages sans tomber dans un piège (facile, moyen, difficile ; encaisse quand tu veux) · bille qui tombe dans une case, en GIF (risque faible, moyen ou élevé, jusqu’à ×29)'],
      ['.bourse', 'Actions fictives dont le cours change chaque heure : `acheter` avec ta poche, `vendre` quand ça a monté (2 % de frais) — à l’abri des vols'],
      ['.loterie · .braquage', 'Tickets à 🪙 100, tirage de toute la cagnotte chaque dimanche à minuit · braquage de la banque à plusieurs (60 s pour rejoindre, 3 h entre deux)'],
      ['Happy hour', 'Chaque jour, 1 h au hasard entre 15 h et 22 h : les gains de `.work`, `.slut`, `.gift`, `.fish` et du `.wagon` sont doublés (annoncée dans le salon du casino)'],
      ['/duel', 'Morpion, puissance 4, pierre-feuille-ciseaux ou pile ou face contre un membre ou contre le bot (sans membre), avec une mise en ximicoins : le gagnant remporte tout'],
    ],
  },
  {
    key: 'fun',
    emoji: '🎮',
    name: 'Mini-jeux & fun',
    summary: 'Duels, pendu, devinettes, tu préfères, drapeaux, quiz, comptage, love calc, citations, GIF',
    about: 'De quoi animer le serveur : duels entre membres, jeux dans un salon, votes, pourcentages d’amour et citations en image.',
    lines: [
      ['/duel', 'Morpion, puissance 4, pierre-feuille-ciseaux (2 manches gagnantes) ou pile ou face contre un membre, ou contre le bot si tu ne choisis personne ; mise facultative en ximicoins : le gagnant remporte tout'],
      ['📖 · +citation', 'Livre des citations : réagis 📖 sous un message mémorable pour l’ajouter · `+citation` (au hasard, en image) · `+citation <n>` · `+citation @membre` · `+citation top` · `+citation supprimer <n>` (staff)'],
      ['+avent', 'Calendrier de l’Avent du 1er au 24 décembre : une case par jour (coins, argent, boosters d’XP), gros bonus le 24 pour ceux qui ont tout ouvert'],
      ['/pokemon', '`activer` (salon, génération) — salon « Quel est ce Pokémon ? » sans fin : le premier qui écrit le nom gagne un point, le Pokémon est dévoilé avec sa description du Pokédex · ❓ indice ⏭️ passer 👑 classement 📕 Pokédex ✨ brillants (1 chance sur 64) · `desactiver`'],
      ['+pendu · +devine · +emoji · +pokemon · +flag', 'Jeux dans le salon, lancés par n’importe qui : pendu (6 vies) · nombre mystère de 1 à 1 000 · jeu ou animé en emojis · silhouette d’un Pokémon (`+pokemon 1` à `9` : une génération) · pays d’un drapeau — indice en cours de partie, ximicoins pour le gagnant (5 victoires récompensées par jour)'],
      ['+undercover', 'Jeu de l’imposteur (3 à 12 joueurs) : un mot secret chacun en MP, celui des undercovers est proche ; décrivez-le sans le dire (les joueurs n’écrivent qu’à leur tour), puis votez pour éliminer un suspect — ximicoins pour l’équipe gagnante'],
      ['+lg', 'Loup-garou (5 à 16 joueurs, rôles en MP) : loups, voyante, sorcière, chasseur, Cupidon (deux amoureux qui meurent ensemble) et villageois ; la nuit, les joueurs ne peuvent plus écrire (les loups se parlent dans leur fil privé), les morts jamais et tout le monde clique sur 🌙 Agir, le jour on débat puis on vote — ximicoins pour l’équipe gagnante'],
      ['+jeux top · +duel top', 'Classements : victoires aux jeux du chat (`+jeux top`, ou `+jeux top <jeu>` : pendu, devine, emoji, pokemon, flag, undercover, loupgarou) et duels gagnés entre membres (`+duel top`)'],
      ['/tu-preferes', 'Dilemme « Tu préfères… » pour une durée (ex : `15m`) : options A/B au hasard ou choisies, vote, pourcentages à la fin'],
      ['/guessflag', '`activer` `desactiver` — jeu « Devine le drapeau » dans un salon (indices, passer, classement ; mauvaises réponses marquées ❌ puis supprimées après 2 s, toutes notées dans #logs-drapeau)'],
      ['/quiz', '`activer` `desactiver` `question` — quiz dans un salon (culture générale, jeux vidéo et animés, 30 min pour répondre) : chaque bonne réponse gagne de l’argent et 🪙 500 ximicoins (classement dans `/top`) · `qui-a-dit` — à qui est ce vieux message ? · `question-du-jour` — une question ouverte chaque jour, avec un fil pour les réponses'],
      ['/lovecalc · ^^lc ^^hc ^^fc', 'Pourcentage d’amour, de haine ou d’amitié : `/lovecalc type membre membre2 prenom` (vide = un membre au hasard), ou `^^lc` (amour), `^^hc` (haine), `^^fc` (amitié) suivi de `random`, `@membre` ou `@membre1 @membre2`'],
      ['@Kayoshi (en réponse)', 'Réponds à un message en mentionnant le bot : citation en image (boutons : thème clair, couleur, gras, serif, supprimer)'],
      ['Applications → Quote', 'Appui long (ou clic droit) sur un message → Applications → Quote : la même citation en image, aussi en MP avec le bot installé sur ton compte'],
      ['kayo hug · pat · bonk…', '59 actions avec un GIF d’anime : `kayo <action> @membre` (câlin, caresse, bisou, gifle, bonk, danse…) — `kayo actions` pour la liste (`hana` marche aussi)'],
      ['/gif', 'Transformer une image (fichier ou lien) en GIF, pour l’ajouter à tes GIF favoris'],
      ['kayo pp · kayo banner', 'Photo de profil ou bannière d’un membre (ou la tienne) ; `server` pour celles du serveur (`hana` marche aussi)'],
      ['/config → Coiffeur', 'Répondre « feur » quand un message finit par « quoi »'],
      ['/config → Compteur', 'Panneau avec les boutons Activer (choix du salon), Désactiver et Voir — salon de comptage : 1, 2, 3… à tour de rôle, sans fin (une erreur est refusée, le compteur ne recommence jamais)'],
    ],
  },
  {
    key: 'family',
    emoji: '💍',
    name: 'Famille',
    summary: 'Mariages, adoptions, arbre généalogique',
    about:
      'Mariages (autant qu’on veut) et adoptions virtuels, avec l’accord de l’autre membre. L’arbre de /family montre conjoints, ' +
      'parent et enfants, y compris ceux des conjoints. La famille est commune à Hanami et à l’ancien serveur.',
    lines: [
      ['/marry · /divorce', 'Demander un membre en mariage (il doit accepter, sans limite de conjoints) / annuler un de ses mariages (`/divorce tous` : divorcer de tous ses conjoints d’un coup, après confirmation)'],
      ['/adopt · /family', 'Adopter un membre (il doit accepter) / voir son arbre généalogique en image'],
      ['/renier · /fuguer', 'Renier un de ses enfants adoptés / fuguer : quitter son parent adoptif'],
    ],
  },
  {
    key: 'communication',
    emoji: '📢',
    name: 'Annonces, embeds & giveaways',
    summary: 'Annonces, embeds, role-react, giveaways, /say',
    about: 'Pour publier au nom du bot : annonces, embeds personnalisés (avec boutons de rôles), giveaways et messages sauvegardés.',
    lines: [
      ['/announce', 'Publier une annonce dans un salon précis'],
      ['/embed', 'Créer un embed (aperçu modifiable, images en lien ou en fichier) : envoi, 🔗 boutons lien, boutons sous l’embed ou dedans (format cadre 🖼️), role-react (boutons ou sélecteur de rôle), partenariat (un membre mentionné dans le salon partenariat reçoit le rôle Partenaire, et le message est supprimé s’il quitte le serveur), ou bienvenue / départ'],
      ['/modifierembed', 'Modifier ou renvoyer (📨) un embed existant (embeds de /embed, partenariat, bienvenue / départ, panneau de tickets et ses motifs, qu’on peut réorganiser) ; 🎚️ Système de niveaux : image de fond, couleur (hex ou mot) et message de salaire'],
      ['/gw', '`start` `end` `reroll` `retirer-participant` · `salon-gagnants` (salon où tous les gagnants sont notés, créé si besoin) — giveaways : argent (crédité automatiquement aux gagnants), prix personnalisé (ex : Nitro) et/ou rôle à gagner (`role_gagne`, donné automatiquement)'],
      ['@Kayoshi part (en réponse)', 'Réponds à une pub de partenariat (dans un ticket…) avec `@Kayoshi part` : son texte et ses images sont recopiés dans le salon partenariat en mentionnant son auteur, puis l’embed partenariat est envoyé à ton nom (`[@]` = toi, +1 partenariat pour toi) ; la même pub n’est publiée qu’une fois par salon — réservé à ceux qui peuvent écrire dans ce salon'],
      ['@Kayoshi cmd', 'DM de masse (aussi `kayoshi cmd`), réservé au **propriétaire du serveur** et aux membres qu’il autorise (`@Kayoshi cmd @membre` · `retirer @membre` · `autorisés`, aussi par 50.nn et l0un4tik sur les serveurs de laysox_off) — sur Hanami, aussi le rôle Crown. Panneau : token du bot qui envoie (**obligatoire au-delà de 5 membres** : jusqu’à 5, Kayoshi envoie lui-même), message et/ou embed, cible (un rôle, des IDs, ou les membres en ligne / absents / ne pas déranger / hors ligne), IDs à ignorer — un DM toutes les 1,5 à 2 s, MP fermés ignorés, bouton ⏹️ et récapitulatif'],
      ['/say', 'Faire parler le bot (les membres mentionnés sont notifiés)'],
      ['/save', '`emplacement` (save1 à save5, avec aperçu) · `action` : enregistrer un message ou envoyer celui enregistré'],
      ['/profilbot', '`modifier` `reinitialiser` — photo, bannière et bio du bot sur ce serveur uniquement ; `partout` (photo, bannière, pseudo et bio sur tous les serveurs) et `statut` (texte, type d’activité, pastille), réservés à laysox_off, 50.nn et l0un4tik ; chaque changement est noté dans #logs-profil (qui et quoi)'],
    ],
  },
  {
    key: 'systems',
    emoji: '⚙️',
    name: 'Salons & systèmes',
    summary: 'Logs, sécurité (anti-spam, anti-nuke, anti-bot…), vocaux, confessions, bump, stats, sauvegardes',
    about: 'Les systèmes automatiques du serveur : logs, protections, salons vocaux temporaires, confessions anonymes et rappel de bump. ' +
      'Tous les réglages du bot sont dans **/config** : un panneau avec un bouton par système (vert = activé), puis ses actions (activer, désactiver, salon…).',
    lines: [
      ['/config', 'Panneau de configuration : un bouton par système (niveaux, accueil, boost, tickets, sécurité, sport…), vert quand il est activé ; un clic montre ses actions et demande ce qu’il faut (salon, rôle, texte) (Gérer le serveur)'],
      ['+cmd on · +cmd off', 'Installe toutes les commandes slash du bot sur **ce serveur seulement** (ou les retire) ; `+cmd` dit si elles sont actives (réservé à laysox_off, 50.nn et l0un4tik)'],
      ['/config → Sport', 'Deux salons, un message par match ⚽ (compétitions de clubs au choix, et matchs des équipes nationales choisies : Maroc, France…) ou par combat 🥊 UFC, avec une image club vs club / combattant vs combattant : annoncé la veille (2 jours avant pour l’UFC), score en direct, puis remplacé par le résultat'],
      ['/config → Logs', 'Salon des logs du serveur (les logs vocaux vont dans #voc-logs, créé automatiquement à côté)'],
      ['/config → Sécurité', 'Panneau des protections, chacune à activer et régler : anti-mention, anti-spam, anti-spam multi-salons (mute ou ban), anti-invite (avertissement), anti-liens, anti-everyone, anti-nuke, anti-vanity-URL, anti-modification du serveur, anti-ban de masse, anti-déco vocaux, anti-bot (bot expulsé, celui qui l’a ajouté derank) — jamais contre le propriétaire et les membres de confiance (admin)'],
      ['/config → Anti-liens', 'Blocage des liens (par salon et par rôle) — 2 liens interdits en 1 min = mute 3 h ; aussi les webhooks et les applications externes ; si les rôles bloqués ont été supprimés, tout le monde est filtré (sauf les administrateurs)'],
      ['/config → Anti-spam', '`activer` `desactiver` `voir` — anti-spam (seuil, mute, rôles exemptés, salons ignorés ; le multi-salons se règle dans `/config → Sécurité`)'],
      ['/config → Message GIF', 'Message envoyé quand un membre poste un GIF sans la perm image (+ 4 rôles ignorés)'],
      ['/one-message', '`activer` `desactiver` `liste` — messages supprimés automatiquement'],
      ['/config → Vocaux temporaires', 'Salons vocaux temporaires (Join to Create)'],
      ['/join', 'Faire rejoindre un salon vocal au bot (il y reste, même vide)'],
      ['/config → Classement', 'Salon du classement des membres les plus actifs de la semaine (nouveau message chaque semaine, l’ancien est supprimé)'],
      ['/config → Boost', 'Message quand quelqu’un boost le serveur (envoyé 10 s après, re-boosts compris)'],
      ['/config → Confessions', 'Confessions anonymes (texte et/ou image, réponses dans un fil, MP à l’auteur) + salon de logs pour le staff'],
      ['/config → Rappel de bump → Rappel', 'Activer / désactiver le rappel de bump Disboard (2 h après chaque /bump)'],
      ['/config → Rappel de bump → Messages', 'Message de rappel, rôle à mentionner, message après avoir bump'],
      ['/recreate · +recreate', 'Supprimer un salon et le recréer à l’identique, après confirmation (`+recreate` ou `+recreate #salon`) ; les réglages du bot qui visaient le salon suivent le nouveau'],
      ['/config → Salons de stats', 'Panneau : salons vocaux verrouillés en haut du serveur dont le nom affiche un chiffre à jour (membres, en ligne, en vocal, boosts), toutes les 10 min ; bouton « Choisir les emojis » pour changer l’emoji de chaque salon'],
      ['/backup', '`creer` `liste` `telecharger` `restaurer` — sauvegarde des rôles, salons et permissions (automatique chaque jour) ; la restauration recrée seulement ce qui manque, rien n’est supprimé (admin)'],
      ['/config → Anti-nuke', '`voir` `activer` `desactiver` `ajouter` `retirer` — suppressions de salons / rôles, bans ou expulsions en masse (en moins d’une minute) : rôles retirés, propriétaire prévenu ; un rôle créé avec des permissions de staff est supprimé, un rôle qui en reçoit les perd ; raid à plusieurs comptes (plus de 5 salons ou rôles supprimés en 1 min) : tous sanctionnés et lockdown ; membres de confiance jamais visés (réglages : propriétaire et co-propriétaires)'],
    ],
  },
  {
    key: 'utils',
    emoji: '🧰',
    name: 'Infos & utilitaires',
    summary: 'Stats en image, infos membre / serveur, emojis',
    about: 'Statistiques d’activité, fiches d’infos et outils pratiques.',
    lines: [
      ['+recap', 'Ton mois en image (ou celui d’un membre) : messages, vocal, rangs, jours actifs, salon préféré, jour record, meilleur ami et graphique — `+recap dernier` pour le mois précédent'],
      ['+heures', 'Carte des heures les plus actives du serveur (jour × heure, 4 dernières semaines) : pic, heure et jour les plus actifs'],
      ['+meilleurami', 'Top 5 des membres avec qui tu échanges le plus (ou un membre) : réponses et mentions dans les deux sens, 30 derniers jours'],
      ['+graph', 'Courbe d’activité du serveur en image : messages et heures de vocal jour par jour, total, moyenne et record (`+graph 7`, `14` ou `30` jours, 30 par défaut)'],
      ['s?u s?t s?m s?v', 'Stats en image (14 derniers jours) : `s?u` les tiennes ou celles d’un membre, `s?t` le top, `s?m` les messages, `s?v` le vocal'],
      ['+vc', 'Statistiques du serveur avec sa photo : membres, en ligne, en vocal, en stream, actifs (en vocal, ni mute ni en sourdine) et mute (bots compris dans les chiffres du vocal)'],
      ['/serverinfo', 'Statistiques du serveur'],
      ['/userinfo', 'Fiche d’un membre : niveau, argent, ximicoins (poche, banque, livret), réputation, team, famille, activité et dernier message, invitations, quiz, avertissements, rôles, venues d’avant et anciens rôles'],
      ['/pseudo', 'Envoyer le pseudo d’un membre'],
      ['/copyemoji', 'Copier des emojis d’un autre serveur sur celui-ci'],
      ['/emoji', '`rename` `delete` `image` — renommer, supprimer un emoji du serveur, ou envoyer son image'],
      ['/ping', 'Latence du bot'],
      ['/help', 'Ce menu'],
    ],
  },
];

// Les 15 dernières commandes ajoutées, la plus récente en premier (page d'accueil).
// À mettre à jour à chaque nouvelle commande : l'ajouter en tête et retirer la dernière.
const RECENT = [
  ['/argent', 'voir son argent et ses ximicoins (remplace /money)'],
  ['Applications → Quote', 'citation en image d’un message, même en MP'],
  ['+cmd on', 'toutes les commandes slash sur ce serveur seulement'],
  ['/recreate · +recreate', 'recréer un salon (ancien /reset)'],
  ['+close · +reopen · +delete', 'fermer, rouvrir ou supprimer un ticket'],
  ['+lg', 'loup-garou à plusieurs'],
  ['/pay', 'donner de l’argent à un membre'],
  ['kayo pat · bonk…', '59 actions avec un GIF d’anime'],
  ['+undercover', 'jeu de l’imposteur à plusieurs'],
  ['/gw salon-gagnants', 'tous les gagnants des giveaways'],
  ['/config → Sport', 'résultats foot et UFC dans deux salons'],
  ['/config → Sécurité', 'protections du serveur et anti-bot'],
  ['@Kayoshi cmd', 'DM de masse (propriétaire et membres autorisés)'],
  ['@Kayoshi part', 'recopier une pub dans le salon partenariat'],
  ['+jeux top', 'classement des jeux du chat'],
];

// Les 10 dernières commandes modifiées, la plus récente en premier (page d'accueil).
// À mettre à jour à chaque changement d'une commande existante : l'ajouter (ou la remonter) en tête.
const RECENT_CHANGES = [
  ['/niveau', 'en image, fond et couleur au choix (/modifierembed)'],
  ['.bj · .poker · .plinko · .course', 'en GIF'],
  ['Ximicoins', 'nouveau nom des coins du casino'],
  ['/shop', 'rôle perso : un formulaire (nom, couleur, image) crée le rôle, aussi pour un autre membre'],
  ['.roue · .roulette · .slots · .pf', 'un GIF tourne jusqu’au résultat'],
  ['/profilbot', '`partout` et `statut` : profil et statut du bot sur tous les serveurs (gérants du bot)'],
  ['/config → Anti-liens', 'webhooks et applications externes filtrés ; rôles bloqués supprimés : tout le monde filtré'],
  ['@Kayoshi cmd', 'sans token jusqu’à 5 membres, cible « hors ligne », 50.nn et l0un4tik donnent ou retirent l’accès'],
  ['+vc', 'nouvel embed : membres, en ligne, vocal, stream, actifs et mute'],
  ['+hide · +lock · +lockdown', 'agissent sur @everyone (plus sur le rôle Membre)'],
];

const HOME = 'home';
export const HELP_MENU_ID = 'help_menu';

function homeEmbed() {
  return new EmbedBuilder()
    .setColor(Colors.role)
    .setTitle('📖 Aide de Kayoshi')
    .setDescription(
      'Choisis une catégorie dans le menu ci-dessous pour voir son fonctionnement et toutes ses commandes.\n\n' +
        CATEGORIES.map((c) => `${c.emoji} **${c.name}** — ${c.summary}`).join('\n'),
    )
    .addFields(
      { name: '🆕 Dernières commandes ajoutées', value: RECENT.map(([name, desc]) => `**${name}** — ${desc}`).join('\n') },
      { name: '🔧 Dernières commandes modifiées', value: RECENT_CHANGES.map(([name, desc]) => `**${name}** — ${desc}`).join('\n') },
    )
    .setFooter({ text: 'Astuce : tape « / » dans le champ de message pour voir les options de chaque commande.' });
}

// Pour les tests : commandes de la liste des nouveautés.
export const recentEntries = () => [...RECENT, ...RECENT_CHANGES].map(([name]) => name);

function categoryEmbed(cat) {
  const commands = cat.lines.map(([name, desc]) => `**${name}** — ${desc}`).join('\n');
  return new EmbedBuilder()
    .setColor(Colors.role)
    .setTitle(`${cat.emoji} ${cat.name}`)
    .setDescription(`${cat.about}\n\n${commands}`)
    .setFooter({ text: `${cat.lines.length} entrée(s) · change de catégorie avec le menu ci-dessous` });
}

function menu(selected) {
  const select = new StringSelectMenuBuilder().setCustomId(HELP_MENU_ID).setPlaceholder('📂 Choisis une catégorie…');
  select.addOptions(
    new StringSelectMenuOptionBuilder().setLabel('Accueil').setValue(HOME).setEmoji('🏠').setDescription('Vue d’ensemble des catégories').setDefault(selected === HOME),
    ...CATEGORIES.map((c) =>
      new StringSelectMenuOptionBuilder().setLabel(c.name).setValue(c.key).setEmoji(c.emoji).setDescription(c.summary).setDefault(selected === c.key),
    ),
  );
  return new ActionRowBuilder().addComponents(select);
}

// Contenu du message d'aide pour une catégorie (ou l'accueil).
export function helpMessage(key = HOME) {
  const cat = CATEGORIES.find((c) => c.key === key);
  return { embeds: [cat ? categoryEmbed(cat) : homeEmbed()], components: [menu(cat ? cat.key : HOME)] };
}

// Choix dans le menu : le message d'aide (éphémère) est remplacé par la catégorie choisie.
export async function handleHelpInteraction(interaction) {
  await interaction.update(helpMessage(interaction.values[0]));
}

// Pour les tests : noms de toutes les entrées.
export const helpEntries = () => CATEGORIES.flatMap((c) => c.lines.map(([name]) => name));

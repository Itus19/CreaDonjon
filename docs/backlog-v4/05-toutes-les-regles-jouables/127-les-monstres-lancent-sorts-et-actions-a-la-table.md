# ☑ V4-127 — Les monstres lancent leurs sorts et leurs actions à sauvegarde par le moteur, à la table · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (10 décembre 2026) : à la table, les monstres et les PNJ lancent leurs sorts et leurs actions par le moteur, comme en solo. Une fois le ticket fait, le MJ lance depuis le suivi d'initiative un sort de l'incantation d'un monstre ou une action à sauvegarde (Souffle, Toile) : le serveur tire les dés (règle 8), les cibles font leur sauvegarde, les dégâts et les états s'appliquent, et l'usage se décompte. Un personnage qui a Contresort reçoit l'offre sous sa ligne (V4-109, esquisse A).

**Ce qui existe.** À la table, seules les attaques d'un monstre passent par le moteur (`monster_action` dans `resolveTargetedRoll`) ; une action à sauvegarde n'affiche que son DD, et l'action « Incantation » rien. En solo, le moteur sait déjà lancer ces sorts (`resoudreSortDePnj`, `incantationDuPnj`, `npcSpellCasting.ts`) et ces actions (`actionsDeSauvegarde.ts`), avec leurs usages.

**À faire.**
- Esquisses de l'écran du MJ d'abord, puis le choix de l'auteur.
- Un chemin serveur commun solo et table pour le sort d'un monstre (cibles, sauvegardes, dégâts, usage, concentration) et pour une action à sauvegarde (recharge 5-6, usages par jour).
- L'offre de Contresort au personnage à portée (`reactionsDuPj`, événement `spell_cast`), sous sa ligne ; le sort attend sa réponse.

**Critères d'acceptation**
- [x] Le MJ lance un sort de l'incantation d'un monstre du catalogue et d'un PNJ du wiki ; les sauvegardes et les dégâts sont tirés par le serveur et appliqués.
- [x] Le Souffle d'un dragon se joue à la table, avec sa recharge.
- [x] Un personnage qui a Contresort à portée reçoit l'offre ; s'il contre et que le monstre rate sa sauvegarde, le sort se dissipe.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-104, V4-109.

**Ce qui a été fait** (10 décembre 2026, esquisse A choisie par l'auteur).
- Service `src/server/services/monstresALaTable.ts` : `lancerPourUnMonstre` (MJ seul, route `POST …/combats/[combatId]/monster-cast`, schéma `monsterCastSchema`). Sort de l'incantation : `incantationDuPnj`, `chargerSortsDesPnj`, `resoudreSortDePnj` (le chemin du solo), sauvegarde de chaque cible par sa fiche (PJ, monstre du catalogue, PNJ du wiki), ses états et l'Esquive, dégâts typés avec défenses par `applyResolvedEffects`, usage `spell:<clé>` et concentration sur la ligne. Un sort que le moteur ne sait pas jouer dépense son usage et laisse l'effet au MJ. Action à sauvegarde : `npcSaveActionFromAction`, `resoudreSauvegardePnj`, dégâts et états, recharge 5-6 ou « x/jour » décomptés (`creatureResourcesFrom`) ; sans mention, à volonté.
- Contresort d'un personnage : sort de niveau 1 ou plus, à composantes ; pour chaque PJ ennemi du lanceur, `reactionsDuPj` (événement `spell_cast`) ; l'offre se pose sous sa ligne et la demande attend sur celle du monstre (`sort_de_monstre_en_attente`). `repondreReactionALaTable` aiguille vers `repondreContresortDuPj` : réaction et emplacement du PJ, sauvegarde de Constitution du monstre (`contrerLeSortDUnPnj`, extrait de `soloReactions.ts` dans `contresortDuPj.ts`, partagé solo/table) ; contré, rien n'est dépensé côté monstre (règles 2024) ; sinon le sort part, rejoué sans se suspendre.
- Écran : `RangeesLancer` (rangée « Lancer ▸ », cibles à cocher sous la rangée, résultat sous la rangée) dans `ActionsMonstre` et, pour un PNJ du wiki à bloc de stats, `ActionsPersonnage` ; `lancablesDeMonstre` (lib/ui/initiative.ts). Section `lancer-monstre` de la planche OutilsMJ.
- Tests : `monstresALaTable.test.ts` (6), `lancablesDeMonstre` (2).
- Limites levées à la demande de l'auteur (10 décembre, même PR) : la joueuse répond elle-même au Contresort (lectures et écritures signées ; migration `20261210130000`, fonction `engine_set_participant_usage` pour l'usage et la concentration du monstre) ; la première cible cochée entraîne celles que la zone prend sur le plan (`ciblesCocheesDOffice`, `zoneDuSort`) ; l'état qu'impose un sort se pose sur les cibles qui ratent (`resoudreSortDePnj` rend `ratees`) ; le 1d4 de Bénédiction s'ajoute à la sauvegarde d'une cible.
- Suite (PR suivante) : l'état d'un sort de concentration ou à sauvegarde répétée (Immobilisation de personne) est tenu chez chaque cible par un effet qui dure (source `participant:<monstre>`) : la sauvegarde se rejoue à la bascule de tour, et la concentration rompue ou remplacée d'une créature (`patchCombatParticipant`) emporte ses effets.
- Reste : sans jetons posés sur le plan, les cibles d'une zone se cochent à la main (le moteur ne sait pas où sont les créatures).

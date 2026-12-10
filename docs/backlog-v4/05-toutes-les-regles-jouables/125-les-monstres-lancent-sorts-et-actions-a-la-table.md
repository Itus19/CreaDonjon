# ☐ V4-125 — Les monstres lancent leurs sorts et leurs actions à sauvegarde par le moteur, à la table · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (10 décembre 2026) : à la table, les monstres et les PNJ lancent leurs sorts et leurs actions par le moteur, comme en solo. Une fois le ticket fait, le MJ lance depuis le suivi d'initiative un sort de l'incantation d'un monstre ou une action à sauvegarde (Souffle, Toile) : le serveur tire les dés (règle 8), les cibles font leur sauvegarde, les dégâts et les états s'appliquent, et l'usage se décompte. Un personnage qui a Contresort reçoit l'offre sous sa ligne (V4-109, esquisse A).

**Ce qui existe.** À la table, seules les attaques d'un monstre passent par le moteur (`monster_action` dans `resolveTargetedRoll`) ; une action à sauvegarde n'affiche que son DD, et l'action « Incantation » rien. En solo, le moteur sait déjà lancer ces sorts (`resoudreSortDePnj`, `incantationDuPnj`, `npcSpellCasting.ts`) et ces actions (`actionsDeSauvegarde.ts`), avec leurs usages.

**À faire.**
- Esquisses de l'écran du MJ d'abord, puis le choix de l'auteur.
- Un chemin serveur commun solo et table pour le sort d'un monstre (cibles, sauvegardes, dégâts, usage, concentration) et pour une action à sauvegarde (recharge 5-6, usages par jour).
- L'offre de Contresort au personnage à portée (`reactionsDuPj`, événement `spell_cast`), sous sa ligne ; le sort attend sa réponse.

**Critères d'acceptation**
- [ ] Le MJ lance un sort de l'incantation d'un monstre du catalogue et d'un PNJ du wiki ; les sauvegardes et les dégâts sont tirés par le serveur et appliqués.
- [ ] Le Souffle d'un dragon se joue à la table, avec sa recharge.
- [ ] Un personnage qui a Contresort à portée reçoit l'offre ; s'il contre et que le monstre rate sa sauvegarde, le sort se dissipe.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-104, V4-109.

**Ce qui a été fait** (à remplir à la clôture).

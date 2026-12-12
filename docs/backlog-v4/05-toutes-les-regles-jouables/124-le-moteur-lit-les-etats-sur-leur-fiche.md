# ☑ V4-124 — Le moteur lit les états sur leur fiche · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, un état joué en solo ou à la table suit ce que dit sa fiche du ruleset, et non une table écrite dans le code. Un ruleset maison qui change l'effet d'un état, ou qui en crée un, est joué tel quel.

**Ce qui existe.** Depuis V4-56, la fiche d'un état porte son effet qui dure dans `condition_effects.effect` (briques D8 à D10 de V4-105), et l'import SRD le remplit depuis `SRD_CONDITION_EFFECTS`. Le moteur, lui, lit encore cette constante : `profilDEtats` (`src/core/rules/etats.ts`) accepte déjà des `definitions`, mais ses appelants (une quinzaine, côté solo, table et PNJ) ne les passent pas.

**À faire.**
- Charger une fois par requête les effets d'états du ruleset actif (une seule lecture des fiches `condition`, aucune par tour en plus : `docs/QUOTAS.md`).
- Les passer à `profilDEtats` et aux fonctions qui en dépendent, chez chaque appelant ; `SRD_CONDITION_EFFECTS` ne sert plus que de repli quand la fiche n'a pas d'`effect`, et ce repli se signale.
- Un état maison inconnu de la constante est joué depuis sa fiche.

**Critères d'acceptation**
- [x] Un test montre qu'une surcharge de l'effet d'un état dans une variante change le jet en solo et à la table.
- [x] Un état maison avec `effect` est joué sans ligne de code.
- [x] Aucune lecture de base en plus par tour.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (le champ `effect` sur la fiche), V4-105.

**Ce qui a été fait** (12 décembre 2026).
- **Noyau** (`src/core/rules/etats.ts`) : le profil d'états garde ses `definitions`, et tout ce qui en découle les relit là (`situationDAttaque`, `raisonsDeSauvegarde`, `testSelonEtats`, `empecheDAgir`, `empoignadeRompue`). `definitionsDesFiches` fait les définitions d'un ruleset à partir de ses fiches et rend les `replis` ; `cleDansLesDefinitions` reconnaît un état maison par sa clé ou son nom ; `nomDEtat` le nomme. La couverture compte jouable un état maison écrit en briques (`condition_effects` rejoint `COVERAGE_DATA_BLOCK_TYPES`).
- **Serveur** (`src/server/services/definitionsDEtats.ts`) : `definitionsDEtatsDeLaCampagne` / `definitionsDEtatsDuRuleset` lisent les fiches `condition` de la chaîne (base, surcharges, versions maison, `add_entry`), une fois par ruleset, gardées 5 minutes en mémoire du processus : un tour n'ajoute aucune lecture tant que l'instance est chaude. Un repli sur le SRD s'écrit dans les journaux du serveur (`[V4-124]`).
- **Appelants** : solo (tour des PNJ, sorts, lutte, actions communes, plan, peur), table (sorts de zone, zones, monstres, initiative, réactions, attaques d'opportunité, se tenir prêt, compte de tour), jets de PNJ et du personnage. Un état lié à sa source se reconnaît à sa fiche (D10), plus à une liste de trois clés.
- **Tests** : `etatsDesFiches.test.ts` (noyau), `definitionsDEtats.test.ts` (chargement, cache), et une variante qui change le jet en solo (`npcChecks.test.ts`) et à la table (`sortDeZoneALaTable.test.ts`).
- **Limites comblées** (à la demande de l'auteur, même PR) : une écriture des règles par l'app fait avancer l'époque des règles (`src/server/repos/epoqueDesRegles.ts`), et la mémoire se relit au tour suivant ; un état désactivé par une variante n'est plus joué, pas même d'après le SRD ; le menu « par qui ? » s'ouvre aussi pour un état maison dont la fiche porte un lien à la source (`listEtatsASource`, `demandeUneSource` avec les définitions) ; les modificateurs en situation (`situation.ts`) lisent les états inclus sur la fiche.
- **Ce qui reste** : une autre instance du serveur, ou un import par script, ne voit une fiche modifiée qu'après 5 minutes au plus.

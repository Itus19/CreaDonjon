# ☐ V4-121 — Le moteur lit les états sur leur fiche · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, un état joué en solo ou à la table suit ce que dit sa fiche du ruleset, et non une table écrite dans le code. Un ruleset maison qui change l'effet d'un état, ou qui en crée un, est joué tel quel.

**Ce qui existe.** Depuis V4-56, la fiche d'un état porte son effet qui dure dans `condition_effects.effect` (briques D8 à D10 de V4-105), et l'import SRD le remplit depuis `SRD_CONDITION_EFFECTS`. Le moteur, lui, lit encore cette constante : `profilDEtats` (`src/core/rules/etats.ts`) accepte déjà des `definitions`, mais ses appelants (une quinzaine, côté solo, table et PNJ) ne les passent pas.

**À faire.**
- Charger une fois par requête les effets d'états du ruleset actif (une seule lecture des fiches `condition`, aucune par tour en plus : `docs/QUOTAS.md`).
- Les passer à `profilDEtats` et aux fonctions qui en dépendent, chez chaque appelant ; `SRD_CONDITION_EFFECTS` ne sert plus que de repli quand la fiche n'a pas d'`effect`, et ce repli se signale.
- Un état maison inconnu de la constante est joué depuis sa fiche.

**Critères d'acceptation**
- [ ] Un test montre qu'une surcharge de l'effet d'un état dans une variante change le jet en solo et à la table.
- [ ] Un état maison avec `effect` est joué sans ligne de code.
- [ ] Aucune lecture de base en plus par tour.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (le champ `effect` sur la fiche), V4-105.

**Ce qui a été fait** (à remplir à la clôture).

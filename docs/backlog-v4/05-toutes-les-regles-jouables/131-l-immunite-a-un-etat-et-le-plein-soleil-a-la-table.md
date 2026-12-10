# ☐ V4-131 — L'immunité à un état donnée par une règle, le plein soleil à la table · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-106 (10 décembre) a laissé de ses briques E6 et E7. Une règle peut aujourd'hui donner l'avantage contre un état (Résistance naine, Brave), pas l'immunité : l'Aura de dévotion (Paladin 7 : « vous et vos alliés dans l'aura êtes immunisés contre l'état Charmé ») et l'Aura de courage attendent. Et le plein soleil (Sensibilité au soleil, 5 monstres du SRD) se lit en solo d'après la météo du lieu, jamais à la table : l'éclairage du combat (`bright`) ne dit pas s'il fait soleil.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (E6, E7), `src/core/rules/situation.ts`, `src/core/rules/targetRestriction.ts` (les immunités d'état des monstres).
- **Noyau, tests d'abord** : une cible de modificateur `immune_condition.<clé>` (catalogue fermé, `modifierTargets.ts`), lue par la fiche comme les défenses aux dégâts, portée aussi par une aura (`zAura`) ; l'état n'est jamais posé sur un porteur immunisé (`apply_condition`), en solo comme à la table.
- **Table** : le plein soleil du combat. C'est de l'interface (un réglage du MJ près de l'éclairage) : **esquisses d'abord**, et le choix de l'auteur.

**Critères d'acceptation**
- [ ] Un allié dans l'Aura de dévotion d'un paladin de niveau 7 ne devient pas Charmé, en solo et à la table.
- [ ] Un kobold attaque avec le désavantage en plein soleil à la table, selon l'esquisse choisie.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-106.

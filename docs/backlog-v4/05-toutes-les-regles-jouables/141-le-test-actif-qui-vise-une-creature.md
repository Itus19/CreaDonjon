# ☑ V4-141 — Le test actif qui vise une créature : chercher, pister · `M` · sans modèle IA · Modèle conseillé : Opus

> **Absorbé par [V4-173](173-le-rodeur-complet.md)** (12 décembre) : ses critères y sont repris.

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-107 (10 décembre) a laissé de la Marque du chasseur. La rôdeuse a l'Avantage aux tests de Sagesse (Perception ou Survie) pour trouver sa proie. Le moteur le lit sur la Perception passive contre la proie cachée (+5, `passiveEnSituation`), mais un test actif ne vise personne : à la table, un test de compétence part sans cible, et le solo choisit la compétence d'après la phrase sans dire qui est cherché. Une fois le ticket fait, un test actif de Perception (chercher une créature cachée) ou de Survie (pister) peut viser une créature, et les modificateurs en situation de la fiche (`target_bears_effect`, marques) y jouent comme sur une attaque.

**À faire.**
- **Lire d'abord** : `src/core/rules/situation.ts` (`jetEnSituation`, `passiveEnSituation`), `src/server/services/checkRolls.ts`, `src/server/services/combatPerception.ts`, ADR 0159.
- **Noyau, tests d'abord** : un test de compétence peut porter une cible ; ses faits (marques posées par celle qui teste, états de la cible) passent à `jetEnSituation` pour `skill.<compétence>` et `check.<carac>`.
- **Table** : choisir la créature cherchée au moment du test. C'est de l'interface : **esquisses d'abord**, et le choix de l'auteur.
- **Solo** : le moteur lit dans la phrase la créature cherchée ou pistée quand elle est nommée ou présente.
- Un test de Perception réussi contre une créature Cachée la révèle (comme la Perception passive aujourd'hui).

**Critères d'acceptation**
- [ ] À la table, une rôdeuse qui cherche la proie de sa Marque fait son test de Perception avec l'Avantage, selon l'esquisse choisie ; contre une autre créature, sans.
- [ ] En solo, « je piste le loup que j'ai marqué » donne un test de Survie avec l'Avantage.
- [ ] La lacune de la Marque du chasseur disparaît de `docs/couverture-srd.md` (la Marque passe « jouable »).
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-107.

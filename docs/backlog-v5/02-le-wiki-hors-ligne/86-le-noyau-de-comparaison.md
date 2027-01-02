# ☐ V5-86 — Le noyau de comparaison : ce qui monte, ce qui descend, ce qui demande · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Toute la difficulté du wiki hors ligne tient dans une fonction : trois listes d'unités entrent (le repère, la machine, la table), un plan sort. Elle doit exister et être prouvée cas par cas avant qu'aucun écran ni aucune requête ne s'en serve. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- `src/core/wikiHorsLigne/` (règle 19 : rien de `next`, `react`, `@supabase`), **tests d'abord** : `empreinte.ts` (JSON canonique, même méthode que `empreinteDeFiche`), `unites.ts`, `comparer.ts`, `arbitrer.ts` (spec §4, §5, §6.2).
- Les genres d'unité : en-tête de fiche champ par champ (§4.1), bloc avec contenu et visibilité ensemble et ordre à part (§4.2), ligne entière (§4.3), relation par clé naturelle (§4.4), naissance seule pour les images et les révisions mécaniques (§4.5, §4.6).
- Le tableau du §5.1 en entier, les dépendances (une unité attend l'arbitrage de celle dont elle dépend), les signalements (doublon possible, relation vers une fiche à la corbeille).
- `appliquerLesChoix(plan, choix)` : « garder les deux » prend la plus fermée des deux visibilités (W7) ; la présélection suit l'ADR 0141, point 3.
- Invariants W2, W3, W5, W7, W9, W10.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Un test par case du tableau du §5.1, pour chaque genre d'unité.
- [ ] Rejouer la comparaison après avoir appliqué un plan ne rend que des convergences (W9).
- [ ] Une ligne inconnue du registre et absente d'un côté n'est jamais rendue comme supprimée (W3).
- [ ] Une fiche verrouillée modifiée sur la machine ne produit aucune montée (W10).
- [ ] `npm run test:core` passe ; le dossier n'importe rien d'interdit.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).

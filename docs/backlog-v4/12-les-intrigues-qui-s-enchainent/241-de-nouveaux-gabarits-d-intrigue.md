# ☑ V4-241 — De nouveaux gabarits d'intrigue : le meurtre, l'adultère, la dette de sang · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le catalogue compte vingt gabarits, et aucun meurtre franc : seulement l'empoisonnement lent et la disparition. Une fois le ticket fait, il en compte une quarantaine, pour que les chaînes ne tournent pas en rond sur une partie de 100 à 300 heures.

**À faire.**
- **Lignes directrices (Fable, faites le 22 décembre : `specs/intrigues.md` §18.3)** : la liste des nouveaux gabarits, leurs rôles, motifs, étapes, indices et issues, dans `specs/intrigues.md`. Au moins : meurtre (prémédité, de colère), adultère découvert, usurpation d'identité, faux héritier, incendie criminel, enlèvement contre rançon, corruption d'un juge, duel, désertion, pacte avec une puissance, détournement d'un bien commun, lynchage, évasion d'un prisonnier.
- Chaque gabarit dit quels torts ses issues écrivent (V4-235), et lesquels sont des gabarits de suite (V4-236).
- En données dans `gabarits.ts`, tests d'abord (`gabarits.test.ts`) : chaque gabarit trouve preneur dans le vivier d'essai et va jusqu'à chacune de ses issues.
- Les libellés par défaut (nom, indices) en français, épicènes, pour jouer sans IA.
- Les contenus durs : un fait dur existe toujours dans la simulation et se dit selon les réglages de contenu de la partie (`recit.ts`) ; seuls les gabarits de cruauté (`hard`) ne sont pas tirés quand « thèmes durs » est coupé (ADR 0184, point 11 ; choix 4 de l'auteur).

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §18.1 (champ `hard`) et la table « Au catalogue » du §18.3 : seize gabarits, avec leurs motifs, rôles, étapes, lieux d'indices et torts d'issue. Les cinq gabarits de suite sont à V4-236, les sept de maison à V4-239.

*L'écriture.* Chaque ligne de la table devient un gabarit complet dans `gabarits.ts` : trois à cinq étapes avec leurs durées (une à quatre semaines chacune par défaut), un à deux indices par étape au lieu indiqué, les effets d'attitude et de régime bornés à ±30 comme les vingt premiers. Les torts que les états ne disent pas s'écrivent par l'effet `wrong` (V4-235) ; avant V4-235, laisser ces effets de côté et les ajouter ensuite.

*Le contenu dur.* Un meurtre d'intrigue existe quel que soit le réglage de violence et se dit sobrement (ADR 0184, point 11). Seul `lynchage` porte `hard: "durs"` dans cette liste ; `chooseIntrigue` reçoit les réglages de contenu et l'écarte quand « thèmes durs » est coupé. Aucun gabarit ne met en scène un enfant comme victime d'une violence.

*Le vivier d'essai.* Compléter `vivierEssai.ts` de ce qui manque pour que chaque gabarit trouve preneur : un juge, un prisonnier, un couple marié, une personne absente.

*Pièges.* `temoin_genant` et `dette_de_sang` lisent des torts existants : sans tort dans la ville, ils ne trouvent pas preneur, et c'est voulu. Garder les poids proches de dix : un gabarit mortel ne doit pas dominer le tirage.

*Tests en plus.* Aucun gabarit n'a deux issues qui tuent. La part des gabarits dont une issue tue reste sous un tiers du catalogue.

**Sous-tâches Haiku** : compter les gabarits par motif et par issue, et signaler les motifs peu servis.

**Critères d'acceptation**
- [x] Au moins trente-cinq gabarits, dont un meurtre, chacun distribué et mené à terme dans les tests.
- [x] Chaque motif de la liste fermée sert au moins deux gabarits.
- [x] Un gabarit dur n'est jamais tiré quand son réglage est coupé (test).

**Dépend de.** V4-235 pour les torts ; peut commencer avant, les torts s'ajoutant ensuite.

**Ce qui a été fait** (25 décembre 2026, sans migration).
- `gabarits.ts` : les seize gabarits du §18.3, soit trente-six tirés au sort (quarante et un avec les cinq de suite). Chaque étape a un ou deux indices. `gabarits.test.ts` les distribue tous et les mène à leurs deux issues, dans `VIVIER_DES_GABARITS` (`vivierEssai.ts`, à part du vivier de base dont dépendent les réglages de la germination).
- Le langage (`template.ts`, `casting.ts`, `progress.ts`) : le champ `hard`, les conditions `absent`, `knows_wrong_of` et `wronged`, les effets `release` et `reveal` (table du §18.1). Le rattrapage donne au tirage les gens hors jeu et les torts vivants avec leurs porteurs.
- Les thèmes durs : `chooseIntrigue` et `castChapter` (fil rouge) lisent `recit.themes_durs`, transmis par `intrigues.ts` ; seul `lynchage` en dépend.
- La germination (`germination.ts`) : deux freins de plus, l'alternance et le quart (§18.2), pour tenir les cibles avec un catalogue dont presque chaque issue écrit un tort.
- `disparition` déjouée rend la personne disparue, qui restait introuvable même sauvée.
- Aucun enfant du wiki ne tient plus de rôle dans une intrigue.
- Laissé aux tickets voisins : la menace qu'un pacte peut faire naître (V4-240), les sept gabarits de maison (V4-239).

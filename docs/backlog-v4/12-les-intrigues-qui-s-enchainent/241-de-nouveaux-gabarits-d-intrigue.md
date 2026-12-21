# ☐ V4-241 — De nouveaux gabarits d'intrigue : le meurtre, l'adultère, la dette de sang · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le catalogue compte vingt gabarits, et aucun meurtre franc : seulement l'empoisonnement lent et la disparition. Une fois le ticket fait, il en compte une quarantaine, pour que les chaînes ne tournent pas en rond sur une partie de 100 à 300 heures.

**À faire.**
- **Lignes directrices d'abord (Fable)** : la liste des nouveaux gabarits, leurs rôles, motifs, étapes, indices et issues, dans `specs/intrigues.md`. Au moins : meurtre (prémédité, de colère), adultère découvert, usurpation d'identité, faux héritier, incendie criminel, enlèvement contre rançon, corruption d'un juge, duel, désertion, pacte avec une puissance, détournement d'un bien commun, lynchage, évasion d'un prisonnier.
- Chaque gabarit dit quels torts ses issues écrivent (V4-235), et lesquels sont des gabarits de suite (V4-236).
- En données dans `gabarits.ts`, tests d'abord (`gabarits.test.ts`) : chaque gabarit trouve preneur dans le vivier d'essai et va jusqu'à chacune de ses issues.
- Les libellés par défaut (nom, indices) en français, épicènes, pour jouer sans IA.
- Les contenus durs (meurtre, enlèvement) respectent les réglages de contenu mature de la partie (`recit.ts`) : sans le réglage, le gabarit n'est pas tiré.

**Sous-tâches Haiku** : compter les gabarits par motif et par issue, et signaler les motifs peu servis.

**Critères d'acceptation**
- [ ] Au moins trente-cinq gabarits, dont un meurtre, chacun distribué et mené à terme dans les tests.
- [ ] Chaque motif de la liste fermée sert au moins deux gabarits.
- [ ] Un gabarit dur n'est jamais tiré quand son réglage est coupé (test).

**Dépend de.** V4-235 pour les torts ; peut commencer avant, les torts s'ajoutant ensuite.

**Ce qui a été fait** (à remplir à la clôture).

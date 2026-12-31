# ☑ V5-25 — Naître : dons, tares, origine et foyer, dans le noyau · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Ce qu'une personne est avant de jouer (§5). Une fois le ticket fait, le noyau sait bâtir une entité sans classe d'après un âge, une origine, un foyer et un budget.

**À faire.**
- Le budget (cinq dons, quatre tares, 6 points rendus au plus) ; un don ne donne jamais de niveau ; les dons de lignée passent par l'hérédité des traits (thème 06).
- L'origine vient du foyer, pas du sang ; deux foyers successifs ; les trois temps de la création ; les heures de départ d'après l'âge.
- Ce que le monde fournit pour un lieu et une année de naissance : métiers présents, langue, foi, régime, magie, guerres et épidémies, familles (§5.2). Prodige se tire, ne s'achète pas.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un budget dépassé est refusé avec la raison en mots (test).
- [x] Une enfant adoptée prend l'origine de sa famille d'adoption et l'espèce de ses parents de sang (test).
- [x] Dans une ville sans école de magie, l'origine École de magie n'est pas offerte (test).

**Dépend de.** V5-20, V4-416.

**Ce qui a été fait.** (31 décembre 2026, sans migration)
- Deux sortes de fiches, `gift` et `origin`, ajoutées au ruleset comme les compétences ; leurs listes restent des données (V5-23). L'espèce cite ses dons (`species_traits.gifts`).
- `src/core/rules/dons.ts` : le budget et ses refus en mots, les dons de lignée, ceux que le sort donne, et ce qu'ils changent (vitesse d'apprentissage, sources, plafonds, journée, voisine, points de vie, longévité).
- `src/core/rules/naitre.ts` : l'âge, le foyer (ou deux), l'origine, l'apprentissage et les heures libres donnent les heures de pratique ; l'espèce vient du sang. Chiffres dans la spec §5.3.
- `src/core/worldgen/terreDeNaissance.ts` : ce que la page de la ville offre (métiers, langue, foi, lettres, rang, servitude, école de magie) et ce qu'elle a subi pendant l'enfance.
- En jeu : le bloc `character` garde les dons et le foyer (`gifts`, `upbringing`), la fiche et le journal de pratique les lisent. Un don est aussi une aptitude : ses modificateurs passent par le vocabulaire commun.
- Reste à d'autres tickets : les écrans et le choix des parents parmi les pages du wiki (V5-26, V5-52), les réglages du budget et des heures (V5-37), la rouille de la Mémoire courte et la longévité (V5-28), la naissance des PNJ (V5-47).
- Non joué ici : les tests d'intégration contre la base.

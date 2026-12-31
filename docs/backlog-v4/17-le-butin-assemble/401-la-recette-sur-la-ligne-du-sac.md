# ☑ V4-401 — Un objet a une matière et une facture, et ça se sent en jeu · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Deux épées longues sont aujourd'hui la même fiche. Une fois le ticket fait, une ligne du sac peut porter une recette (`made`) : une matière et une facture qui changent ses chiffres, sa valeur et ce qu'elle peut porter.

**À faire.**
- `src/core/schemas/blocks/inventory.ts` : le champ `made` (spec §2), exclu avec `magic`.
- `data/butin/matieres.json` et son schéma Zod (spec §3) ; la matière par défaut d'une base vient de `economie/objets.ts`.
- `src/core/butin/` : `factureDuJet`, `capaciteDe`, `valeurDe`, et `objetAssemble(ligne, tables)` qui rend modificateurs et ressources dans le vocabulaire commun (ADR 0152). Les traits de facture du §4.2.
- Le bonus de facture ne se cumule pas avec un bonus magique de même cible.
- Brancher la lecture dans la feuille (`characterSheet()`), en solo et à la table. Règle 16 : rien de dérivé gardé. Tests d'abord.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une ligne sans `made` se lit comme avant (test).
- [x] Une épée longue d'acier de facture fine donne +1 à l'attaque, et vaut 7,5 fois la même épée en fer de facture courante : acier × 1,5, fine × 5 (test).
- [x] Un objet grossier d'os se brise sur un 1 naturel (test).
- [x] La facture + un bonus magique d'attaque : le meilleur seul compte (test).
- [x] `made` et `magic` ensemble sont refusés par le schéma (test).

**Dépend de.** rien ; ADR 0218 acceptée.

**Ce qui a été fait** (31 décembre 2026, sans migration).
- **La recette** : `src/core/butin/recette.ts` (`made` sur la ligne du sac), refusée avec `magic` et sans base du ruleset.
- **Les tables** : `data/butin/matieres.json` (les douze matières de la conception, et les trois courantes : bois, cuir, étoffe) et `traits-de-facture.json` (douze traits), validées au chargement par `src/core/butin/tables.ts`, qui déduit aussi la famille et la matière courante d'une base.
- **L'objet lu** : `src/core/butin/objetAssemble.ts`. Tout se recalcule : modificateurs, capacité, valeur, poids, casse. `armeDuSac` est le seul chemin pour lire l'arme d'une ligne : la feuille, le tour solo, la table et l'écran passent par lui.
- **Le non-cumul** : un modificateur de facture porte `craft` ; `leMeilleurSeul` (`sheet.ts`) écarte le plus petit des deux bonus. Une pénalité compte toujours. La facture ne rend pas une arme magique.
- **La casse** : une matière fragile ou une facture grossière cède sur un 1 naturel, sauf acier, mithral, adamantium, fer d'étoile et trait « renforcée ». L'arme quitte le sac (`casseDArme.ts`) à l'attaque du tour solo, à celle de la table et à l'attaque en réaction ; « Annuler ce tour » la rend.
- **L'adamantium** : cible `critical_against.never` ; un critique subi devient un coup normal, en solo et à la table.
- **Le reste** : la revente et le prêt suivent la valeur, l'encombrement le poids, la fouille « dissimulée », l'armure « vite mise », l'oxydeur ne ronge que le fer et l'acier, une ligne assemblée ne s'empile pas.
- **Le nom** : « Épée longue (acier, facture fine) » en attendant V4-405.

**Choix maison** : « acérée » compte un 1 comme un 2 (au lieu de relancer) ; « équilibrée » se lance à 6 m sans portée longue ; un bois, un cuir ou une étoffe courants ont une capacité de 2.

**Reste, porté par d'autres tickets** : aucun objet assemblé n'entre encore au sac par le jeu (V4-404, V4-408) ; l'argent contre les métamorphes attend de savoir dire qu'une cible a changé de forme ; la défense d'un reste de bête vient avec V4-404 ; un coup critique d'un sort de PNJ n'est pas arrêté par l'adamantium.

# ☐ V4-401 — Un objet a une matière et une facture, et ça se sent en jeu · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [ ] Une ligne sans `made` se lit comme avant (test).
- [ ] Une épée longue d'acier de facture fine donne +1 à l'attaque, et vaut 7,5 fois la même épée en fer de facture courante : acier × 1,5, fine × 5 (test).
- [ ] Un objet grossier d'os se brise sur un 1 naturel (test).
- [ ] La facture + un bonus magique d'attaque : le meilleur seul compte (test).
- [ ] `made` et `magic` ensemble sont refusés par le schéma (test).

**Dépend de.** rien ; ADR 0218 acceptée.

**Ce qui a été fait** (à remplir à la clôture).

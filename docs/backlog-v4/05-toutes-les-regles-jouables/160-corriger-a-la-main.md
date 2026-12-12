# ☐ V4-160 — Corriger à la main en combat : PV, épuisement, inspiration, CA, tour · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le MJ doit pouvoir corriger un chiffre sans déclencher de règle, pour un monstre comme pour un PJ.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Les flèches ▲▼ du volet (V4-157) écrivent PV, épuisement et inspiration par les routes existantes de l'état de jeu ; chaque correction s'écrit au journal du combat avec « à la main ».
- Le bouton « ··· » ouvre les corrections rares : PV temporaires, rang d'initiative, rendre l'action, l'action bonus, la réaction ou le mouvement (budget du tour), et la CA.
- CA : elle n'est jamais stockée pour un PJ (règle 16). La correction est un écart temporaire porté par la ligne de combat, lu par la résolution d'une attaque, effacé à la fin du combat. Vérifier `docs/SCHEMA.md` (§ combats) : si une colonne manque, s'arrêter et proposer la migration à l'auteur avec son SQL complet.
- Une correction ne lance ni concentration, ni réaction, ni déclencheur.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Baisser les PV d'un PJ par la flèche se voit sur sa fiche et au journal, sans jet de concentration.
- [ ] Rendre l'action d'une créature lui permet de rejouer un bouton d'action ce tour.
- [ ] Une CA corrigée de +2 change le verdict d'une attaque et disparaît à la fin du combat.
- [ ] Une joueuse ne peut corriger que ce que Règles actives lui ouvre (test RLS ou de service).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-157.

**Ce qui a été fait** (à remplir à la clôture).

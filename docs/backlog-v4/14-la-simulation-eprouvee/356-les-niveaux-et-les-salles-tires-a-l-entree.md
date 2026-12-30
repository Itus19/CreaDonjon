# ☐ V4-356 — Les niveaux et les salles tirés à l'entrée (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner une profondeur aux lieux d'aventure, d'après la conception [V4-291](291-concevoir-les-donjons-profonds.md) (`specs/histoire-du-monde.md` §32.2, §32.3, ADR 0210).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `profondeurDe(lieu, histoire, reglages)` : la table par genre, plafonnée par le réglage ; déduite, jamais gardée.
2. `niveauDe(lieu, rang)` : un graphe de cinq à neuf salles à graine fixe (une entrée, une descente, une boucle dès six salles, une seconde descente dès sept). Le niveau 1 garde les pièces fixes d'aujourd'hui.
3. Les vingt bâtisseurs, en données ; le contenu d'une salle d'après les trois questions ; les cinq rôles posés sur le graphe.
4. Les écarts, gardés avec la partie : leur format, leur relecture. **S'arrêter et demander** si cela exige un changement de schéma.
5. Le plan de chaque salle reste celui de l'ADR 0130 : ne rien doubler.
6. **Mesurer** le temps de tirage d'un niveau et l'écrire ici.

À ne pas faire : tirer un niveau avant qu'on y entre ; garder un niveau ; toucher aux sept valeurs gardées par lieu.

**Critères d'acceptation**
- [ ] En réglage `plats`, un lieu est exactement celui d'aujourd'hui.
- [ ] Deux entrées dans le même niveau donnent le même graphe ; les écarts s'y reposent.
- [ ] Le temps de tirage est mesuré et écrit.

**Dépend de.** V4-43 (fait). À lire avec V5-10.

**Ce qui a été fait** (à remplir à la clôture).

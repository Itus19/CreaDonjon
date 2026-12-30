# ☐ V4-299 — Le volet « Mes charges » et les écrans de gestion : biens, commerce, personnes, compagnie · `L` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un volet liste ce que le personnage tient ; chaque fonction ouvre son écran, qui n'existe que si on la tient. On y lit les comptes de la saison, on y prend les décisions, on y délègue.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Le rail de jeu et ses volets (option B du 26 novembre), l'écran de l'atelier (V4-212), les puces « Engager / Congédier » et le liseré « à gages » (V4-97), l'écran de réputation. À réutiliser depuis le catalogue (`docs/CHARTE-UI.md` §9).

**Travail.**
- **Esquisses d'abord** : trois propositions par écran, un exemple simple et un exemple chargé ; le fil prend celle qu'il recommande, l'auteur corrige après (autonomie du 27 décembre).
- Les écrans : propriétaire (biens, loyers, locataires), commerce (production, prix, stocks, comptes), personnes (qui, gages, humeur, talent), compagnie (membres, contrats, parts), corps (guilde, temple, école).
- Sur chacun : le compte de la saison, les décisions possibles, « confier à… » et la consigne (V4-297).
- Rien n'apparaît tant qu'aucune fonction n'est tenue. Une mécanique prend l'une des sept formes de la grammaire (ADR 0179).
- La planche du catalogue suit chaque élément nouveau.

**Critères d'acceptation.**
- [ ] Un personnage sans fonction ne voit rien de neuf.
- [ ] Chaque chiffre affiché se retrouve dans le compte du moteur ; l'écran ne calcule rien.
- [ ] Aucun émoji ; textes épicènes dans `messages/`.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.15 (esquisse A du volet « Mes charges »). ADR 0213.

**Dépend de.** V4-294 à 297.

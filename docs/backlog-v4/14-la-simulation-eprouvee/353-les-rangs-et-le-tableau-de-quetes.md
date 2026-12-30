# ☐ V4-353 — Les rangs et le tableau de quêtes (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner un rang aux quêtes et aux gens, et tirer le tableau du monde (`specs/societes.md` §11.5, §11.6).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `RANGS` en données (sept clés, trois jeux de libellés dans `messages/`), points, seuils, épreuves.
2. `rangDeLaQuete(fait)` d'après le facteur de puissance ou le DD ; les étapes d'une menace donnent E, D, C, B.
3. `rangDe(personnage)` **déduit** des faits au journal de la partie ; `rangDuPnj` tiré à graine fixe ; `rangDeLaCompagnie` (le deuxième plus haut).
4. `tableauDe(maison)` : vue calculée, douze genres, chacun bâti sur une quête existante (`construireQueteProposee`), avec son commanditaire et sa bourse (V4-351).
5. Deux vérifications d'étape nouvelles : `band_broken`, `convoy_arrived`. **S'arrêter et demander** si le bloc de quête doit changer de version.
6. Caution, échec, abandon, mise à l'épreuve, plaque brisée ; ce que chaque rang ouvre, selon le statut.

À ne pas faire : garder un rang ; un générateur de quêtes hors du monde ; laisser un modèle fixer un rang ou une somme.

**Critères d'acceptation**
- [ ] Chaque affiche d'un tableau cite le fait dont elle sort ; un monde sans menace ni route a un tableau presque vide.
- [ ] Le rang du personnage se recalcule du journal ; annuler un tour le fait redescendre.
- [ ] Une quête de rang C n'est pas donnée à une compagnie de rang E.

**Dépend de.** V4-352, V4-351.

**Ce qui a été fait** (à remplir à la clôture).

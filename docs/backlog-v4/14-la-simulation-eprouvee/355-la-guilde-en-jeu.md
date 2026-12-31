# ☐ V4-355 — La guilde en jeu : la salle, le tableau, la plaque et l'onglet « Guilde » (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Montrer la guilde : ses lieux dans la ville, le tableau qu'on lit sur place, le rang et la compagnie (`specs/societes.md` §11.4, §11.10).

**Lignes directrices** (Fable, 30 décembre). Les règles viennent de V4-352 à V4-354.
1. Les lieux (panneau, comptoir, salle) dans le plan de la ville ; la page de faction.
2. Le tableau : un objet du lieu, lu par un geste, affiché comme une carte de choix.
3. L'onglet « Guilde » du volet « Réputation » (esquisse A de la spec) : rang, progression, quêtes, compagnie. La loyauté se dit en une phrase, jamais en chiffre.
4. Le réglage `guilde` : l'écran est fait (V4-277, V4-352) ; reste ce que `mercenary` change en jeu (spec §11.3).
5. Les trois jeux de libellés de rang.
6. Là où le pouvoir interdit la guilde (`statutDansLEtat`, V4-352), l'histoire a fermé la maison : ce qu'il en reste se lit ici, un panneau sous le manteau (spec §11.2).
7. Laissé par V4-353 : appliquer `droitsDuRang` (la porte sans taxe, le crédit au coffre, le lit à la salle, le rachat des dépouilles), et le choix du jeu de libellés.
8. Laissé par V4-354 : l'onglet montre `scene.compagnies` (nom, qui mène, partage, caisse, membres et leur place) ; la loyauté se dit par `marcheDeLaLoyaute`. Les gestes de phrase existent : un bouton envoie la phrase, il ne refait pas la règle.

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour. Jamais d'émoji.

**Critères d'acceptation**
- [ ] On s'inscrit, on lit un tableau, on prend et on rend une affiche, on voit son rang monter.
- [ ] En réglage `none`, aucun de ces écrans n'apparaît.

**Dépend de.** V4-353, V4-354.

**Ce qui a été fait** (à remplir à la clôture).

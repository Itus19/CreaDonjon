# ☑ V4-300 — L'écran de gouvernement, le même de la maison au royaume · `L` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un écran lisible pour décider quand on tient un pouvoir : les règles en vigueur et celles qu'on peut prendre, les groupes et ce que chacun en pense, l'effet attendu avant de trancher, le trésor, les crises. L'auteur cite Democracy 4 pour la lisibilité. Le même écran sert à toutes les échelles : seul change le nombre de leviers et de groupes.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). L'onglet du régime d'une ville et ses jauges côté MJ ; les cartes de fait et de cause du journal. Aucun écran où le personnage décide.

**Travail.**
- **Esquisses d'abord**, trois propositions : par exemple le graphe (politiques reliées aux groupes, à la Democracy 4), le tableau (une ligne par levier, colonnes par groupe), le conseil (des personnes qui présentent chacune un dossier, à la Suzerain).
- L'écran lit V4-298 et rien d'autre : nos lois, nos groupes, nos effets sourcés. Aucun coefficient propre à l'écran.
- Ce qu'on ne peut pas décider seul se voit : qui doit voter, qui peut bloquer, combien de voix manquent.
- Les échelles : chef de famille, patron, maître de guilde, magistrat de ville, seigneur, souverain, siège dans une ligue (V4-279).
- Côté MJ humain, le même écran en lecture pour suivre ce que décident les PNJ au pouvoir.

**Critères d'acceptation.**
- [x] Le même composant rend un atelier de six personnes et un État de huit groupes.
- [x] L'effet annoncé avant la décision est celui que le moteur applique (test).
- [x] Lisible à 1388 × 794, l'écran de l'auteur.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.10, §12.15 (esquisse « le tableau »). ADR 0213.

**Dépend de.** V4-298 ; V4-299 pour l'accès.

**Ce qui a été fait** (31 décembre).
- **« Peser les décisions »**, dans l'écran d'une charge du volet « Mes charges », ouvre le tableau (esquisse B, retenue par V4-292) : une ligne par règle en vigueur ou possible, une colonne par groupe ou par personne, une colonne pour le risque, une pour l'argent de la saison. Au-dessus : le trésor, comment la loi se prend, ce qui presse. Le bouton d'une ligne joue la même phrase que la carte.
- **Le même composant à toutes les échelles** (`TableauDuPouvoir.tsx`) : une équipe de six personnes, un temple, un conseil, un trône. Huit colonnes de groupes au plus, les plus nombreux et les plus concernés d'abord.
- **L'effet annoncé est celui du moteur** : `tableau.ts` n'a pas de coefficient, il compare l'état d'aujourd'hui à l'état d'après par les fonctions que le jeu applique (`effetDeLaLoi`, `ceQuePeseLaSaison`, `risqueDesDecisions`, le compte de la saison). Les tests prennent chaque décision et relisent le tableau.
- **Ce qu'on ne décide pas seul** : les voix pour, celles qu'il faut, et qui bloque.
- **Côté MJ**, « Qui gouverne ici », dans le panneau de la scène : le même tableau en lecture, avec les groupes qui se cachent. Côté personnage, ces groupes ne quittent jamais le serveur.

**Choix maison.** Un signe (− −, −, ·, +, + +) plutôt qu'un pourcentage : les effets du §2.7 sont des sens, pas des mesures. Les réglages puis huit lois d'abord, celles qu'on demande en tête ; « Tout montrer » donne le reste. Le risque se lit comme le reste : + veut dire une saison plus sûre.

**Limites.** Le siège dans une ligue (V4-279) n'a pas de tableau : le personnage ne peut pas encore en tenir un. Loin de sa ville, pas de tableau. Le MJ voit le pouvoir du lieu de la scène, pas toutes les villes du monde. Une fonction simple (un bien, un commerce) n'a que la colonne du risque et celle de l'argent. Regardé à 1388 × 794 avec des données d'essai ; pas encore joué dans une vraie partie.

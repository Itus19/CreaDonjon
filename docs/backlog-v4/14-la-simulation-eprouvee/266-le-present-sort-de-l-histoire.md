# ☐ V4-266 — Un monde généré vit son histoire sans convergence (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-265 : pour une carte générée, la convergence ne tourne pas, et le présent du monde est celui que l'histoire a produit.

**Lignes directrices** (Fable, 30 décembre ; `specs/histoire-du-monde.md` §34, ADR 0214 ; option A, sous réserve du choix de l'auteur).
1. **Compter d'abord**, sur Anteau, les événements de règlement des dix dernières années et les écrire ici : c'est ce que l'on retire.
2. Le drapeau `presentLibre` du monde abstrait, écrit à la création, jamais changé. Absent : rien ne change (test à l'octet près sur le journal d'Anteau).
3. Au présent libre : `convergence` est sautée, et `population`, `politique`, `guerres` ne lisent plus la fenêtre. Aucun autre taux ne bouge.
4. Le présent est l'état final de la simulation : maîtres, capitales, populations, peuples, fois. La carte du présent se dessine par `carteADate` à l'année du présent ; les pages du wiki naissent de ce présent.
5. Les sept invariants du §34.5, joués dans les deux modes ; le garde-fou du pire monde (trois essais déterministes, puis la convergence, et le dire).
6. Une carte importée ne reçoit jamais le drapeau.

**À faire.** Au minimum : un drapeau du monde abstrait (`presentLibre`), la couche `convergence` sautée, le présent écrit par l'histoire (maîtres, capitales, populations), la carte redessinée d'après lui, le banc de cohérence joué dans les deux modes.

**Critères d'acceptation**
- [ ] Une carte importée garde exactement son histoire d'avant (même journal, test).
- [ ] Une carte générée : aucun événement de règlement dans les dix dernières années, et les fourchettes du banc tenues.
- [ ] La carte affichée montre les frontières de l'histoire.

**Dépend de.** V4-265 et le choix de l'auteur.

**Ce qui a été fait** (à remplir à la clôture).

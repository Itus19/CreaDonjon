# ☑ V3.2-227 — Bêtes et monstres de la route, à la mesure du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une rencontre hostile hors des villes oppose des créatures du SRD qui vivent dans ce terrain, en nombre choisi par le budget de rencontre, et ouvre le combat.

**À faire.**
- Table `src/core/voyage/faune.ts` : terrain → créatures du SRD (le SRD n'a pas d'habitat ; la table est du contenu maison, revu par l'auteur).
- Composition par `encounterBudget` / `encounterCost` (difficulté faible à modérée, plus selon le réglage), tirage à graine fixe.
- Distance de rencontre du SRD par terrain ; surprise selon les règles 2024 (ADR 0121) ; le combat s'ouvre comme une attaque.
- Une bête peut aussi passer sans attaquer (moral, but « survivre »).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un personnage de niveau 1 en forêt ne croise jamais une rencontre au-delà du budget « élevé ».
- [x] La même rencontre se rejoue à l'identique à graine égale.
- [x] Le combat s'ouvre avec la surprise quand le personnage ne remarque pas les créatures.

**Dépend de.** V3.2-226.

**Ce qui a été fait.** 7 décembre 2026, PR 196. `src/core/voyage/rencontre.ts` : table `FAUNE` par terrain (clés et PX du SRD 2024, contenu maison à faire relire par l'auteur), brigands, difficulté tirée selon le réglage des routes, composition par `encounterBudget` et `generateRandomEncounter` (une espèce par bête, huit au plus), distance du SRD. `src/server/services/embuscade.ts` : les créatures naissent comme pages avec leur fiche `statblock` (MJ), entrent dans la scène (loin au-delà de 18 m), puis le combat s'ouvre contre le personnage, surprise si leur meilleure Discrétion bat sa Perception passive, initiatives du serveur, but « vaincre » (bête) ou « piller » (brigands). `turnLoop` l'appelle après le changement de lieu ; `playTurn` ne fait jouer que les plus rapides au premier round (`embuscade`). Tests : `rencontre.test.ts`, `embuscade.test.ts`. Écart : les brigands se montrent sans attaquer ; ce qu'ils font d'abord attend le choix de l'auteur.

# ☐ V3.2-227 — Bêtes et monstres de la route, à la mesure du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une rencontre hostile hors des villes oppose des créatures du SRD qui vivent dans ce terrain, en nombre choisi par le budget de rencontre, et ouvre le combat.

**À faire.**
- Table `src/core/voyage/faune.ts` : terrain → créatures du SRD (le SRD n'a pas d'habitat ; la table est du contenu maison, revu par l'auteur).
- Composition par `encounterBudget` / `encounterCost` (difficulté faible à modérée, plus selon le réglage), tirage à graine fixe.
- Distance de rencontre du SRD par terrain ; surprise selon les règles 2024 (ADR 0121) ; le combat s'ouvre comme une attaque.
- Une bête peut aussi passer sans attaquer (moral, but « survivre »).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un personnage de niveau 1 en forêt ne croise jamais une rencontre au-delà du budget « élevé ».
- [ ] La même rencontre se rejoue à l'identique à graine égale.
- [ ] Le combat s'ouvre avec la surprise quand le personnage ne remarque pas les créatures.

**Dépend de.** V3.2-226.

**Ce qui a été fait** (à remplir à la clôture).

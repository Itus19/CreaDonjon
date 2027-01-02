# ☑ V5-32 — Les recettes : découvrir, nommer, affiner, enseigner · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, un sort réussi une première fois devient une recette nommée et une page du wiki de la partie (§7.5).

**À faire.**
- Le jet de découverte ; la recette comme fiche de sort du ruleset **de la partie** (copie par monde, ADR 0106), au nom de qui l'a trouvée.
- Affiner par l'étude ; enseigner et apprendre une recette (V5-29) ; le parchemin.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une composition réussie crée une fiche de sort au nom du personnage, jouable ensuite sans jet (test).
- [x] Un échec de découverte coûte les points et tire un contrecoup (test).

**Dépend de.** V5-31.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- **Lancer.** Quand la magie vient du monde, un sort connu se paie en points en solo, sans emplacement ni préparation (`src/server/services/magieDuMonde.ts`). Son DD et son attaque viennent des compétences qu'il engage. Au-dessus du plafond, un jet de Volonté décide ; brisé, les points sont perdus et le contrecoup frappe. Se tenir prêt paie aussi en points. La barre d'action dit le coût et ce qui reste.
- **Découvrir.** `POST /api/entities/[id]/actions/compose-spell` (`src/server/services/recettes.ts`) : Volonté si l'on force, puis Arcanes contre 10 + coût. Réussi, une fiche de sort s'écrit dans le ruleset de la partie, au nom de qui l'a trouvée, et entre dans ses sorts connus.
- **Étudier.** « J'étudie Boule de feu avec Odile pendant dix jours » : auprès d'une personne qui le sait, dans un parchemin, ou seul·e pour affiner. Il faut 4 heures par point de coût pour l'apprendre, 12 pour l'affiner d'un point, 36 de deux *(chiffres maison)*.
- **Parchemin.** Sans classes, aucune liste ne le ferme ; si son coût dépasse les Arcanes de qui le lit, un jet décide.
- La source `monde` du domaine `magie` s'ouvre à la création d'une partie, pour un jeu à compétences et sans classes.

**Limites**
- ~~Découvrir n'a pas encore d'écran ; l'essai n'avance pas l'horloge.~~ L'atelier est V5-33 ; depuis le 2 janvier 2027, chercher prend une heure par point, huit au plus.
- Seule la personne qui tient les règles de la partie peut y inscrire un sort neuf.
- Un PNJ n'enseigne un sort que s'il a des heures d'étude ; il en aura avec les recettes nées de l'histoire (V5-38).
- Un parchemin ne dit pas encore sa langue : il se lit sans elle.
- Jamais essayé contre la vraie base.

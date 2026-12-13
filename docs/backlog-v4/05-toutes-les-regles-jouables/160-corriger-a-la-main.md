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

**Ce qui a été fait.**

*Premier temps, le serveur (12 décembre 2026).* Le ticket reste ouvert pour l'écran (Sonnet : flèches ▲▼ et « ··· » du volet), qui attend V4-157 et V4-158.
- Noyau : `src/core/rules/correctionsALaMain.ts`. `zCorrection` (PV, PV temporaires, initiative, CA, épuisement, inspiration, ou rendre l'action, l'action bonus, la réaction, le mouvement), `rendreAuTour` (jamais plus qu'un tour neuf ; l'action rendue rouvre l'action Attaque), `decrireCorrection` (« À la main : PV de Mirelle, 9 → 3. »).
- Route MJ `POST /api/campaigns/[c]/combats/[combat]/participants/[p]/correction`, service `corrigerALaMain`. Aucune règle jouée : pas de jet de concentration, pas de réaction, pas de déclencheur. Le journal du combat porte `by_hand: true` et la phrase « À la main… ».
- CA : écrite sur la ligne de combat seulement, jamais sur la fiche d'un PJ (règle 16) ; c'est celle que lit la résolution d'une attaque, et elle disparaît avec le combat. **Aucune colonne ajoutée** : `combat_participants.ac` existe déjà et ne vit que le temps du combat. « Annuler » rend maintenant aussi la CA.
- Épuisement, inspiration : l'état de jeu d'un PJ seulement (une créature n'en a pas).
- Une joueuse ne peut pas écrire une ligne de combat (RLS) ; elle corrige sa fiche par les routes de la fiche, que « Règles actives » ouvre ou ferme (`sheetActionAccess`, déjà en place).
- Tests : `correctionsALaMain.test.ts` (noyau) ; `targetedRoll.integration.test.ts` (CA +2 qui change le verdict puis annulée, PV d'un PJ concentré baissés sans jet, action rendue, refus pour une joueuse).

*Second temps, l'écran (13 décembre 2026).* Pour le MJ, en combat : les flèches ▲▼ du volet (PV, épuisement et inspiration d'un PJ, PV d'un monstre) passent par la route de correction, en valeur absolue bornée ; le journal dit « À la main » et aucune règle ne joue. Le bouton « ··· » déplie la section de la maquette : CA du combat, PV temporaires, rang d'initiative (valeurs de la ligne de combat), et « Rendre l'action / l'action bonus / la réaction / le mouvement ». Côté joueuse, rien ne change : les routes de la fiche, ouvertes par « Règles actives ». `corrigerALaMain` (`lib/ui/initiativeApi.ts`), logique pure dans `lib/ui/voletDeCombat.ts` (tests), `relire` ajouté au contexte de `FicheJouableSolo`. Contrôle à l'écran : V4-166.

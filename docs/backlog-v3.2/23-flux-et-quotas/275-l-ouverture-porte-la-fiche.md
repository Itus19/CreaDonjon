# ☑ V3.2-275 — L'écran solo s'ouvre avec la fiche déjà remplie · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 : la page du solo calcule déjà le contexte du personnage (47 requêtes), puis le navigateur redemande `/sheet` (45 requêtes, 2,9 s) et `resolved-ruleset` (30, 2,4 s) après l'affichage : 61 % des ≈ 196 requêtes d'une ouverture refont le même travail. Une fois le ticket fait, la page porte la fiche et le ruleset résolu de départ (`docs/CABLAGE.md` C1), et ces deux chargements ne partent plus à l'ouverture.

**À faire.**
- `app/m/[worldSlug]/joueur/solo/page.tsx` passe la fiche jouable et le ruleset résolu initiaux aux composants (`FicheJouableSolo`, chargeur par lots de `lib/chargement/`) ; les relectures après un geste restent.
- Même filtrage serveur que les routes (règle 5) ; mettre à jour le cliquet `lib/cablage.test.ts` et le schéma `docs/FLUX.md` §3.

**Critères d'acceptation**
- [ ] À l'ouverture, ni `/sheet` ni `resolved-ruleset` ne partent du navigateur (pilote `MESURE_ECRANS=solo`).
- [ ] Après un geste, la fiche se relit toujours (test existant de V3.2-245).
- [ ] Mesure rejouée : requêtes et écran stable avant/après.

**Dépend de.** Plus simple après V3.2-274.

**Ce qui a été fait** La page solo calcule le contexte du personnage une fois (`resolveCharacterActionContext`) et le donne à la barre d'intention (V3.2-274) et à `chargerFicheAvecPage` (nouveau paramètre `ctx`, jamais recalculé). La promesse (fiche dérivée + ruleset résolu) part sans être attendue ; `FicheJouableSolo` l'adopte par `useAmorcerFicheAvecPage` et sa première lecture passe par `chargerFicheCalculee` (le jeu à distance, qui n'amorce rien, appelle la route comme avant). Mêmes droits que les routes (client Supabase de l'appelant). Relectures après un geste inchangées. Cliquet `lib/cablage.test.ts` inchangé (aucun fichier chargeur de plus). **Reste à mesurer par l'auteur** (écran et base en ligne) : `MESURE_ECRANS=solo`, requêtes et écran stable avant/après (voir « à vérifier par l'auteur », fin de `docs/BACKLOG_V4.md`).

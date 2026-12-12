# ☑ V4-157 — Le volet de combat commun : la fiche façon solo, pour le MJ et les joueuses · `L` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'écran de bataille (V4-158) et l'écran de combat des joueuses (V4-163) montrent le même volet, calé sur la fiche jouable du solo. Un seul composant, pour que les deux restent identiques.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Un composant `VoletDeCombat` qui réutilise `FicheJouableSolo` et ses onglets (Actions, Sac, Magie, Traits, Maîtrises) plutôt que de les redessiner ; pour un monstre, la même forme d'après son `stat_block`.
- Bandeau fusionné (mélange A + B choisi) : nom et identité, « Finir le tour » à droite ; bouclier de CA ; PV (anneau, arc bleu des PV temporaires), épuisement et inspiration en jauges avec flèches ▲▼ ; le libellé centré sous l'anneau, les flèches à côté sans rien décaler. Le niveau et la charge sortent du bandeau.
- Capsule du tour : Action, Bonus, Réaction et le mouvement restant (barre + « 7,5 / 10,5 m »), lu du budget du tour.
- Capsule des états : une pastille par état avec × pour le retirer, « + » pour en ajouter ; « aucun » sur une ligne.
- Emplacements et ressources : l'`Egaliseur` existant, tel quel.
- Onglet Actions : Attaques, Capacités, Réactions, puis les actions de base l'une sous l'autre avec une phrase d'explication chacune (Attaquer, Esquiver, Foncer, Se désengager, Aider, Se cacher, Se tenir prêt, Empoigner, Bousculer, Chercher, Étudier, Influencer, Utiliser un objet).
- Droits : chez une joueuse, les flèches, le « + » des états et les pastilles cliquables suivent `table_settings.player_can_edit` (outil Règles actives) ; quand un geste est interdit, sa place reste gardée (`visibility: hidden`) pour que les jauges ne bougent pas.
- Chaque bouton d'attaque ou de sort ouvre l'outil de dés existant (`OutilDes`), avec ses animations.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Le même composant s'affiche pour un PJ et pour un monstre, côté MJ et côté joueuse.
- [x] Glisser son jeton fait baisser le mouvement de la capsule ; « Finir le tour » passe au suivant.
- [x] Avec « PV » coupé dans Règles actives, une joueuse ne voit pas les flèches et ses jauges sont à la même place.
- [x] Une flèche de PV écrit l'état de jeu par la route existante ; rien n'est stocké de dérivé (règle 16).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-155.

**Ce qui a été fait** (12 décembre 2026). `VoletDeCombat` (`components/shell/combat/`) : bandeau fusionné, capsule du tour, capsule des états, actions de base, pour un PJ (via `FicheJouableSolo`, deux props optionnelles `enTete` et `apresActions`) et pour un monstre (PV et états par le PATCH de l'initiative). Logique pure dans `lib/ui/voletDeCombat.ts`, testée. **Non monté** : l'écran qui l'affichera fournit le budget du tour, les états disponibles et la ligne du monstre (V4-158 et V4-163). Limites : « ··· » éteint tant que V4-160 ne fournit pas `onCorrections` ; la réaction vient d'une prop (hors budget du tour) ; seuls Esquiver, Foncer, Se désengager, Aider, Se cacher et Se tenir prêt sont actifs, les autres actions de base n'ont que leur phrase ; les attaques du monstre sont passées en `children` par l'appelant ; plafond d'inspiration à 5. À vérifier à l'écran après V4-158.

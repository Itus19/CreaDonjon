# ☑ V3.2-60 — Le volet d'une personne : portrait, état, humeur · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 5 décembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Clic sur un visage du rail : le volet montre cette personne. En tête, l'anneau-jauge de 116 px avec le portrait du wiki dedans (initiales sinon), le nom pour la table, puis l'état physique (indemne vert, blessé jaune, en sang rouge, à terre gris, jamais les PV), les conditions visibles et l'humeur visible.
- Lien vers sa page du wiki (dans le volet, V3.2-57).

**Critères d'acceptation**
- [x] Mabelle indemne : pastille verte, aucun chiffre de PV dans la réponse du serveur (`src/core/rules/etatVisible.test.ts` ; la scène n'envoie que le mot).

**Première étape** (retour de l'auteur, 27 novembre : un clic sur un visage ouvrait la liste Présents). Un visage du rail, ou une carte de Présents, ouvre `VoletPersonne.tsx` : anneau d'attitude perçue de 116 px avec les initiales, nom, distance, humeur de scène, « Envers toi » en mots, puis la page du wiki en entier (vue joueur). Second clic sur le même visage : le volet se ferme. La scène porte désormais le slug de chaque présent (`loadSceneView`). **Reste** : portrait dans l'anneau, état physique et conditions, barres continues (V3.2-61), fiche et psyché découvertes (V3.2-62, 63).

**Fait le 5 décembre.** Le portrait du wiki dans le cercle intérieur de l'anneau (les initiales dessous, en repli). L'état visible en pastilles : la blessure en un mot (`etatVisible`, mêmes seuils que la vue du combat) et les conditions du SRD qu'on voit (pas Invisible, pas les marqueurs internes), puis l'humeur de scène. La scène solo lit pour cela deux choses de plus, groupées : les portraits des présents et la dernière ligne de combat de chacun dans la partie (`listLatestCombatLinesForEntities`). Les PV restent au serveur.

**Écarts.** Hors combat, la blessure est celle du dernier combat de la partie : rien ne soigne encore un PNJ après coup (un repos, un soin), il reste « en sang » tant qu'un autre combat ne le reprend pas. Sans combat passé : indemne. Une fiche de personnage blessée hors combat (état de jeu) n'est pas lue ici.

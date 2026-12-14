# ☑ V4-187 — La Bourrasque : une ligne de vent qui part du lanceur, repousse et disperse les gaz · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-181 (13 décembre, PR 379) a laissé : Bourrasque n'est pas jouable, et c'est elle qui disperse les nuages (Nappe de brouillard, Nuage nauséabond, Brume mortelle : « à moins qu'un vent fort la disperse »).

**À faire.**
- **Lire d'abord** : `docs/adr/0172-le-mur-est-une-zone-qui-dure.md` (gaz `scene.gas`, `wall.repels_gas`), `src/core/rules/zones.ts`.
- **Une nouvelle forme de zone** : une ligne de 18 m sur 3 m qui part du porteur dans une direction choisie (aujourd'hui, une ligne n'est qu'un mur) ; la direction se change par une action Bonus.
- **Esquisses d'abord** (règle de l'auteur) : comment on choisit la direction sur le plan, à la table et au téléphone ; en solo, vers la cible nommée.
- Sauvegarde de Force à la pose et à la fin du tour dans la ligne : repoussé de 4,50 m le long de la ligne (brique C11).
- Se déplacer vers le lanceur dans la ligne coûte le double.
- Un gaz que la ligne touche est dispersé : son sort prend fin (Brume mortelle, Nappe de brouillard, Nuage nauséabond).

**Critères d'acceptation**
- [x] Une Brume mortelle touchée par la Bourrasque prend fin.
- [x] Une créature qui finit son tour dans la ligne et rate sa sauvegarde est repoussée de 4,50 m.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-181.

**Ce qui a été fait** (13 décembre, dans la PR 379, sur le choix de l'auteur « Esquisses de Bourrasque d'abord », puis esquisse A : une touche vers où souffler)
- **Noyau** (`zones.ts`, `effectVocabulary.ts`) : une zone `aimed` (une ligne qui part de son porteur, nulle part tant qu'on ne l'a pas dirigée), son angle figé `aim`, `wind {disperses_gas, headwind}`, et le coup `push {metres}` (repoussé le long de la ligne sur un échec). `directionDeLaLigne`, `boutDeLaLigne`, `angleVers`, `repousseeLeLongDeLaLigne`, `gazDisperses` ; `coutDuPas` compte double le pas vers le porteur dans la ligne.
- **Table** : sur le plan, « Diriger : Bourrasque » puis une touche ; l'aperçu en pointillés suit le doigt ou la souris. Ensuite, « Tourner le vent (action Bonus) » refait la touche et dépense l'action Bonus de la personne qui joue (le MJ tourne sans compter). Route `combats/[id]/vent`, service `dirigerLeVent.ts`. Les gaz touchés prennent fin (leur objet de sort quitte le plan), y compris quand le porteur se déplace. La poussée s'annonce au journal (« repoussé de 4,5 m le long de la ligne ») et la table place le jeton (règle V4-147).
- **Solo** : au lancer, le moteur dirige le vent vers la cible nommée, sinon vers l'adversaire le plus proche (`dirigerLeVentEnSolo`) ; les jetons repoussés bougent ; le vent contraire double le coût des pas du personnage.
- **Données** : `gust-of-wind` dans `playable-2024.json` (ligne 18 × 3 m, sauvegarde de Force à l'apparition et à la fin du tour, poussée 4,5 m) ; les nuages n'ont plus d'écart « Bourrasque ».
- **Tests** : noyau (`mursEtSilence.test.ts`), plan (`planCombat.test.ts`, `ligneDeVent`), intégration (la Nappe de brouillard dispersée, le jeton qui ne bouge pas à la table).

**Compléter d'abord** (choix de l'auteur, 13 décembre, 21 h UTC) : en solo, « je tourne le vent vers l'ogre » se lit sans modèle (`lireTournerLeVent`, lexique `TOURNER_LE_VENT_FR`, `tournerLeVentSolo`) et coûte l'action Bonus ; sans cible nommée, le vent va vers l'adversaire le plus proche ; l'action Bonus déjà prise, il garde sa direction. Les PNJ paient le vent contraire dans leurs pas (`ventsContraires`, terrain de `moveToward`).

**Deuxième « Compléter d'abord »** (21 h 23 UTC) : le vent éteint les flammes nues du plan de la pièce en solo. Une chandelle et un chandelier portent une lumière `open` (`spaceTemplates.ts`) ; une lanterne, un réverbère ou un âtre, non. `flammesSoufflees` (noyau) trouve celles dont le centre est dans la ligne ; une nouvelle retouche de plan `snuff` (bloc « Plans des pièces », comme `break`) garde le meuble sans sa lumière, et la lumière du plan la perd dès la lecture suivante. Elle joue quand le vent est dirigé ou tourné et quand le personnage qui le porte se déplace (`souffleDuVent.ts`, `retouchesDuPlan.ts` partagé avec le détail de la pièce). Aucune migration : la retouche vit dans le JSON du bloc.

**Troisième « Compléter d'abord »** (21 h 43 UTC ; esquisse A choisie le 14 décembre : la pastille de flamme dans le Sac) : les lumières qu'on allume. Torche, bougie, lampe, lanterne à capuchon et lanterne sourde du SRD (`src/core/rules/lumieres.ts`) : allumée, une lumière est un effet qui dure sur la personne qui la porte, lié à sa ligne du sac (`item:<id>`) ; la vue lit sa lumière ; elle brûle 1 h (6 h pour une lampe ou une lanterne). Allumer demande une boîte d'allume-feu et coûte l'action Bonus en combat ; le capuchon d'une lanterne se baisse (1,50 m de lumière faible) pour une action Bonus. Une flamme nue (étiquette `open_flame` : torche, bougie, lampe) s'éteint quand la Bourrasque passe sur qui la porte (dirigée, tournée, ou quand son porteur se déplace) ; une lanterne, non. Sur l'écran, la pastille « Allumer » / « Allumée · 54 min ✕ » du Sac (route `actions/lumiere`, service `lumieresPortees.ts`), la même au solo, à l'écran de bataille et au téléphone ; en solo, « j'allume ma torche », « je souffle la bougie », « je baisse le capuchon » (`lireGesteDeLumiere`).

**Quatrième « Compléter d'abord »** (14 décembre ; esquisse A choisie : une touche vers où éclairer). L'huile se compte : allumer une lampe ou une lanterne prend une flasque au sac (`oil`, ou `oil-flask` des fiches SRD 5.1 ; refus « il faut une flasque d'huile », la pastille le dit). Une torche ou une bougie arrivée au bout de son heure quitte le sac (`ligneConsumee`, lue par `effectExpiry` ; l'écriture du sac passe par la feuille `sacEcriture.ts`). La lanterne sourde éclaire en cône : son effet porte un `faisceau` (vive, faible, `vers`) au lieu de modificateurs de fiche ; la vue (`lightAt`, `planLight`) n'éclaire que le cône une fois tournée, en rond avant. Sur le plan, « Tourner la lanterne : Ilse », puis une touche (route `actions/lanterne`, service `tournerLaLanterne`, sans action), pour qui la porte et le MJ ; en solo, « je tourne ma lanterne vers le gobelin / vers le nord / derrière moi », et sinon le cône suit le sens du dernier pas (`lanterneAuPas.ts`).

**Reste à la main.** Éteindre ne coûte rien ; une créature qui entre dans la ligne d'elle-même garde sa torche jusqu'au prochain souffle ; seules les lumières du SRD s'allument (pas un objet maison) ; les créatures sans fiche de personnage ne portent pas de lumière ; à la table, la lanterne ne suit pas le glissé du jeton (on la tourne d'une touche).

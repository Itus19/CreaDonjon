# ☑ V3.2-78 — Fin de partie, et continuer dans le même monde · `M` · **avec modèle IA** (l'épilogue) · Modèle conseillé : Opus — **étapes 1 et 2 codées (ADR 0124, 0130), « Recommencer à neuf » le 6 décembre ; le temps qui passe part en V3.2-158**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur (28 novembre) : « un écran de game over, de fin de jeu », « garder le monde dans lequel ils ont évolué, puis jouer un autre personnage, un descendant, par exemple s'ils avaient un enfant ».
- Aujourd'hui, à la mort (ADR 0123), la barre du tour se ferme sur une phrase et c'est tout.

**Ce que l'écran de fin propose** (l'auteur les veut toutes, 28 novembre ; ordre en trois étapes, ADR 0124 : 1-3 d'abord, puis 4-6 après la copie du monde par partie, puis 7 après la simulation d'histoire)
1. **L'épilogue** : l'IA raconte la fin d'après le journal (la mort, ce que le personnage laisse), le moteur fournit les faits (règle 8).
2. **La chronique** : une page relisible de la vie du personnage (lieux vus, personnes rencontrées, quêtes, la cause de la mort), tirée du journal, sans IA.
3. **Annuler la mort** : « Annuler ce tour » existe déjà ; l'écran le propose franchement (« revenir avant le coup fatal »), pour qui ne veut pas d'une mort définitive.
4. **Un nouveau personnage, même monde** : le monde garde la trace du mort (sa page devient celle d'un défunt, une tombe, les PNJ s'en souviennent par leurs liens).
5. **Un héritier ou une héritière** : enfant, frère ou sœur, apprenti·e. Hérite d'une part des biens (maison, objets laissés), et de relations amorties (les liens envers le défunt passent, atténués, au parent).
6. **Reprendre un compagnon** : un PNJ allié (but « défendre ») devient le personnage joué, avec une fiche complète tirée de sa fiche allégée.
7. **Le temps qui passe** : avant de reprendre, sauter des mois ou des années ; le monde vit sans le personnage (la simulation d'histoire, V4, ADR 0109), et le nouveau personnage arrive dans un monde changé.
8. **Recommencer à neuf** : un monde neuf, quand chaque partie aura le sien (projet à part).

**Étape 1, fait.** `chroniqueDuJournal` (`src/core/rules/chronique.ts`, testée) lit la vie du personnage dans le journal : jours, lieux, personnes, combats, moments marquants, sans ce qu'une annulation a défait. `lireFinDePartie` et `obtenirEpilogue` (`src/server/services/soloFin.ts`) ; routes `GET /api/campaigns/[id]/solo/fin` et `POST …/fin/epilogue` (l'épilogue est écrit une fois par l'IA, `soloEpilogue.ts`, puis gardé au journal). `EcranDeFin.tsx` recouvre la partie quand le personnage est mort, avec les chiffres de l'accueil (histogramme, titres) limités à ce personnage, les pièces, les combats gagnés et les découvertes. « Revenir avant le coup fatal » annule le dernier tour. Vérifié sur une copie locale, avec un faux fournisseur d'IA.

**Étape 2, la relève (ADR 0130).** L'héritage, choisi par l'auteur le 29 novembre : l'héritier ou l'héritière reçoit tout ce qui reste au défunt (bourse, objets, dettes), et les sentiments des PNJ envers le défunt passent à moitié.
- [x] *2a, fait le 29 novembre* — « Nouveau personnage, même monde ». `passerLaMain` (`soloReleve.ts`, testé) : combat clos, « A trouvé la mort le jour N, à tel lieu. » sur la page du défunt, scène gardée (lieu, heure) mais vidée et marquée `releve`, session fermée (fil neuf), découvertes oubliées, défunt lâché. Route `POST /api/campaigns/[id]/solo/releve`. L'ouverture repart de la scène marquée : arrivée le lendemain à l'heure de l'accroche. Bouton actif à l'écran de fin, confirmé en place.
- [x] *2b, fait le 29 novembre* — Reprendre un compagnon. `compagnonsPossibles` (présent, vivant, ami à 40 ou plus, ou qui défendait le défunt) ; l'écran de fin propose un bouton par compagnon ; la relève garde la scène et le savoir, ouvre un fil neuf sur « X reprend la route », fait du compagnon un PJ ouvert, puis l'assistant écrit sa fiche complète sur sa page (son inventaire gardé s'il n'en choisit pas) et ramène à la partie.
- [x] *2c, fait le 5 décembre* — L'héritier ou l'héritière. `heritiersPossibles` (enfant, frère ou sœur, apprenti·e du wiki, vivant) et `fusionnerHeritage` (`src/core/rules/heritage.ts`, testés) ; l'écran de fin propose un bouton par parent, puis « créer ton enfant / ton frère ou ta sœur / ton apprenti·e ». La relève suit le chemin du nouveau personnage (oubli, fil neuf, création, ouverture le lendemain) mais garde l'ardoise et marque la scène `heritage`. À l'ouverture, `recevoirHeritage` (`soloHeritage.ts`) écrit le lien d'un héritier créé, remet tout l'inventaire et la bourse du défunt (objets rangés, non équipés), transmet la moitié de chaque sentiment des PNJ envers le défunt (un souvenir par PNJ) et fait connaître le défunt ; la narration d'ouverture en reçoit les faits.

**Dépend de.** La copie du monde par partie (projet à part) pour 4 à 7 sans toucher au monde d'une autre partie ; la généalogie (`src/core/genealogy`) pour l'héritier ; la création de personnage solo pour 4 à 6.

**Hors périmètre.** La mort d'un compagnon ; la mort en partie à MJ humain (c'est le MJ qui décide).

**Ce qui a été fait** (clôture le 6 décembre 2026).
- Étapes 1 et 2 : ci-dessus (PR #68, #110, #112, #114).
- Point 8, « Recommencer à neuf » : chaque partie a maintenant son monde (ADR 0126). Le bouton est actif à l'écran de fin (`EcranDeFin.tsx`) : il ouvre « Nouvelle partie » avec le monde d'origine de la partie (`table_settings.source_world_id`, rendu par `lireFinDePartie`) déjà choisi, donc une copie fraîche de ce monde ; sans monde d'origine, l'écran s'ouvre sans choix. La page vérifie l'identifiant (Zod) et qu'il désigne un monde de la personne. La partie finie n'est pas touchée. Planche `ecran-de-fin` mise à jour.
- Point 7, « Laisser passer des années » : reste éteint, il attend la simulation d'histoire (V4). Détaché en **V3.2-158**.
- À vérifier à l'écran : dans « À vérifier par l'auteur ».

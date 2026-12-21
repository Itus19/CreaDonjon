# ☐ V4-63 — L'éditeur de fiche unique : créer et modifier ses règles, toutes familles · `L` · sans modèle IA · Modèle conseillé : Opus (noyau et route ; lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut créer ses propres règles : sorts, dons, sous-classes, objets, créatures, puis ses classes. Il a choisi (9 décembre) de restructurer d'abord toutes les fiches (V4-55 à V4-60), et de bâtir l'outil ensuite, « pour le faire au mieux » : toutes les formes sont alors connues, et l'outil se fait une fois. Aujourd'hui il y a cinq formulaires et un éditeur de briques (`components/rules/`), et rien pour une espèce, un objet magique, une classe ou une créature. Une fois le ticket fait :
- un seul éditeur crée et modifie une fiche de n'importe quelle famille, dans la variante d'un monde ;
- ce qu'une règle fait se saisit avec les briques communes, sans JSON ;
- les cinq anciens formulaires ont disparu.

**À faire.**
- **Lire d'abord** : `specs/editeur-de-fiche.md` §4 (la forme de l'éditeur et ses lignes directrices), §5 et §6 ; ce que chaque ticket de V4-55 à V4-60 a listé dans « Ce qui a été fait » pour l'éditeur ; `.claude/rules/interface.md` ; `docs/CHARTE-UI.md` §9.
- **Esquisses d'abord**, et le choix de l'auteur avant tout code d'écran : la coquille (identité, blocs, aperçu, état jouable), l'ajout d'une brique d'effet, la saisie d'une portée, d'une zone et d'une durée.
- **La coquille et le registre d'éditeurs de bloc** : sortir les pièces de `PlayableBricksEditor` sans changer leur comportement ; un champ de saisie par primitive.
- **Une route d'enregistrement et un constructeur pur** dans le noyau, à la place des `homebrew*.ts` (tests d'abord). Créer écrit dans la variante active ; modifier une fiche héritée écrit une surcharge par bloc ; jamais dans l'officielle, vérifié par le serveur (règle 18).
- **Brancher les familles une à une**, dans l'ordre : sorts ; dons, aptitudes et états ; sous-classes ; espèces et historiques ; objets ; créatures ; puis la classe entière, en dernier. À chaque famille branchée, son ancien formulaire et sa route sont supprimés.
- **Garder** les citations de passages (V3.1-132) et le bouton « Proposer depuis le texte » (V3.2-270) ; l'éditeur marche sans modèle d'IA.
- Dire ce que l'éditeur consomme (`docs/QUOTAS.md`) ; mettre le catalogue à jour.

**Découpage conseillé** : une PR pour la coquille et les sorts, puis une PR par famille. Si le ticket se révèle trop gros, il se coupe par famille aux numéros libres suivants.

**Sous-tâches Haiku** : reporter les libellés dans `messages/` ; mettre à jour les planches du catalogue ; vérifier qu'aucun texte hors SRD n'entre dans Git.

**Critères d'acceptation**
- [x] L'auteur a choisi les esquisses.
- [ ] L'éditeur crée, sans JSON, un sort jouable avec au moins deux briques différentes, un don avec un prérequis, une sous-classe dont les aptitudes apparaissent au bon niveau à la création de personnage, un objet magique à charges qui lance un sort, et une créature avec une action.
- [ ] Il modifie une fiche du SRD en surcharge dans la variante du monde ; l'officielle est intacte, et le serveur refuse d'y écrire.
- [ ] L'aperçu est le vrai rendu de la fiche.
- [ ] Les cinq formulaires `CreateHomebrew*Form` et leurs routes sont supprimés.
- [ ] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-55 à V4-60 (toutes les fiches restructurées) et V4-61.

**Ce qui a été fait.**

*Esquisses* (`/mnt/project-files/editeur-de-fiche/esquisses.html`, hors dépôt) : l'auteur a choisi le 20 décembre 2026 la coquille A (deux colonnes, aperçu réel à droite, onglets « Écrire » / « Aperçu » au téléphone), l'ajout B (« Ajouter ▸ » déplie une palette en six familles, une ligne d'aide par brique) et la saisie B (pastilles, distances courantes, petit dessin de zone à l'échelle).

*PR 1, la coquille et les sorts* :
- Noyau : `src/core/rules/editeurDeFiche.ts` (tests d'abord) — `construireFiche` valide nom, type, blocs (schéma de chaque type, doublons, blocs requis) ; `planDeSurcharge` calcule les surcharges bloc par bloc d'une fiche héritée (`add_block`, `replace_block`, `remove_block`, rien pour un bloc identique). `DEFAULT_BLOCK_DISPLAY` passe dans le noyau (`blockDisplay.ts`).
- Une route : `GET` et `PUT /api/worlds/[slug]/rules/sheet` (Zod strict, MJ du monde seulement, variante active seulement : 409 sur une base officielle, règle 18) et son service `src/server/services/editeurDeFiche.ts` (créer par `importRulesetEntries`, modifier une fiche maison par `replaceHomebrewEntry`, surcharger une fiche héritée par `upsert_ruleset_override`). Coût : relire ≈ 6 requêtes au clic « Modifier », enregistrer ≈ 8 à 12, aucun sondage.
- Écran : `components/rules/editeur/` (coquille, registre des éditeurs de bloc, pastilles de portée, de zone avec dessin, de durée ; éditeurs des blocs Incantation, Effets, Montée en puissance, Description), `briques/PaletteBriques.tsx`, et la brique « Attaque » (portée, source, bonus, « Si elle touche » / « Si elle rate »). L'aperçu est `RuleEntryView` en mode `apercu`, appliqué au brouillon.
- Les effets d'un sort se relisent comme une activation du brouillon de briques et se réécrivent par le même code (`lib/ui/effetsDeSort.ts`) ; contrôle sur les 86 sorts du SRD qui ont des briques (PR 2, avec le jet de refus d'un effet appliqué) : 83 se réécrivent à l'identique, 3 gardent un champ que l'éditeur ne saisit pas encore (instantané de test). Le bloc n'est réécrit que si l'on touche à ses briques. Les citations des briques d'un sort vivent dans `effects.passages`, validées contre les chemins des briques (`effectBrickPaths`, qui suit aussi les branches d'une attaque).
- « Proposer depuis le texte » marche pour un sort : la proposition du modèle remplit les effets en brouillon, l'enregistrement la marque appliquée, « Annuler » la classe.
- Branché : « Créer un sort… » (page et fenêtre) et « Modifier » d'un sort, maison ou hérité (surcharge dans la variante). Supprimés : `CreateHomebrewSpellForm.tsx`, `POST /api/rulesets/[id]/spells`, `homebrewSpell.ts`, `createHomebrewSpell`, `createHomebrewSpellSchema`, `spellFormValues`. Le parseur de formules accepte un nombre négatif (`-1`).
- Catalogue : section `editeur-de-fiche` (OutilsMJ), ligne de la planche 9 dans `CHARTE-UI.md` §9.

*PR 2, les dons, aptitudes et états* :
- Éditeurs de bloc : catégorie de don et reprise (`feat`), prérequis en conditions lisibles par le moteur (`prerequisites` v2 : niveau, caractéristique « ou » une autre, capacité, formation d'armure, niveau de classe, autre don, texte), effets chiffrés (`modifiers`), déclencheurs (`triggers`, repris de l'ancien formulaire, les déclencheurs composés au bac à sable se gardent), effets d'un état (`condition_effects`).
- La carte « Ce que la règle fait » reprend le corps de l'éditeur de briques sans changer son comportement (`CorpsBriques`, extrait de `PlayableBricksEditor`) ; elle tient ensemble ressources, utilisations, lacunes, échecs forcés, et les auras et retouches de `modifiers` (`modifiersFusionnes` : chaque carte réécrit sa part, les armes accordées se gardent). « Proposer depuis le texte » la remplit.
- Une fiche du SRD s'ouvre dans la langue de la personne : la traduction est posée sur la base avant les surcharges, comme sur la page, et un bloc traduit inchangé ne s'écrit pas en surcharge (`resolveEntryBlocksInRuleset(…, locale)`).
- Branché : « Créer un don ou une aptitude… » (page et fenêtre) et « Modifier » d'une aptitude ou d'un état, maison ou hérité. Supprimés : `CreateHomebrewFeatureForm.tsx`, `featureFormValues`, `lib/ui/modificateursFiche.ts`. Les routes génériques d'import et de remplacement d'entrée restent tant que les autres formulaires les utilisent.
- Ce que le moteur joue d'un état (`condition_effects.effect`, ajouté sur « Compléter d'abord » de Gab, 21 décembre) : « + Faire jouer cet état par le moteur », puis en pastilles les états inclus, les interdits (D8), les attaques contre la créature et le coup critique, les sauvegardes changées (D9), le lien à la source (D10) et les effets chiffrés (`EffetDEtat.tsx`, `lib/ui/effetDEtat.ts`). Les champs sans éditeur (niveaux de l'Épuisement, zone…) se gardent tels quels ; les 15 états du SRD se réécrivent à l'identique (test).
- « Créer un état » (page `regles/nouvel-etat`, fenêtre, et les deux menus « Nouvelle règle ») ouvre l'éditeur sur une fiche d'état vide.
- Test contre la vraie base : un don avec un prérequis, un état joué par le moteur, une fiche du SRD lue en français sans surcharge écrite.

*PR 3, les sous-classes* :
- Éditeurs de bloc : aptitudes par niveau de classe (`subclass_features` v2) — une aptitude déjà écrite se cite (niveau, lien vers sa fiche, où l'on saisit sa mécanique), une aptitude nouvelle s'écrit sur place (nom, texte) et devient sa propre fiche `feature` à l'enregistrement (`<sous-classe>-<nom>`, ADR 0155) ; colonnes propres et leurs valeurs par niveau (une colonne déjà écrite garde sa clé) ; incantation de sous-classe (`subclass_spellcasting`, table reprise de l'ancien formulaire, `lib/ui/incantationSousClasse.ts`) ; sorts accordés (`granted_spells`) sur la fiche d'une aptitude.
- La classe se choisit à la création (au-dessus des cartes) et ne change plus ; la sous-classe créée s'inscrit dans le `subclass_slot` de sa classe (`inscrireSousClasseDansSaClasse`, même écriture qu'avant). Route : `parentClassKey` en plus ; le serveur fait des aptitudes nouvelles des fiches avant d'écrire la sous-classe (`nouvellesAptitudesDe`, `clesDesNouvellesAptitudes`, `avecAptitudesNommees`, `erreursDesAptitudes`, noyau pur).
- Différence avec l'ancien formulaire : le texte d'une aptitude déjà écrite ne se modifie plus depuis la sous-classe, mais sur sa propre fiche (une fiche par aptitude, ADR 0155).
- Branché : « Créer une sous-classe » (page et fenêtre) et « Modifier » d'une sous-classe, maison ou héritée. Supprimés : `CreateHomebrewSubclassForm.tsx`, `POST /api/rulesets/[rulesetId]/subclasses`, `createHomebrewSubclass`, `buildHomebrewSubclassEntry`, `subclassFormValues`, `createHomebrewSubclassSchema` ; `homebrewSubclass.ts` ne garde que `subclassSlotWrite`.
- Test contre la vraie base : une sous-classe de guerrier créée avec une aptitude nouvelle, inscrite dans sa classe, puis complétée d'une seconde aptitude.

*PR 4, les espèces et les historiques* :
- Éditeurs de bloc : identité d'une espèce ou d'un lignage (`species_traits` : lignage de, type de créature, tailles au choix en pastilles avec leur fourchette, vitesse, longévité) et ses traits, cités ou nouveaux comme les aptitudes d'une sous-classe (un trait nouveau devient sa fiche `<espèce>-<nom>`) ; historique (`background` : trois caractéristiques, don d'origine cherché dans les règles du monde, compétences, outil, équipement A / B avec objets cherchés et or ; un objet « au choix » d'une catégorie du SRD se garde).
- Le noyau des aptitudes nouvelles vaut pour les deux blocs qui citent des aptitudes (`subclass_features`, `species_traits`). Le serveur refuse un historique dont le don n'existe pas dans la chaîne. L'aperçu pose les noms des aptitudes, traits, don et objets cités d'après la liste des règles du monde (`blocPourApercu`), sans rien écrire.
- Branché : « Créer un historique » (page et fenêtre), « Créer une espèce ou un lignage » (nouveau, page `regles/nouvelle-espece`, fenêtre et menus) et « Modifier » d'une espèce ou d'un historique, maison ou hérité. Supprimés : `CreateHomebrewBackgroundForm.tsx`, `backgroundFormValues`.
- Test contre la vraie base : une espèce avec un trait nouveau, un historique refusé sans don puis créé avec un don du SRD.

*PR 5, les objets* :
- Éditeurs de bloc : arme (`weapon` : catégorie et attaque en pastilles, dés de dégâts avec les courants d'un clic, type, dégâts à deux mains, propriétés et botte lues dans les règles du monde, portée en mètres, poids en kilos, prix) ; armure (`armor` : catégorie, CA de base ou bonus du bouclier, Dextérité et son plafond, Force minimale, Discrétion) ; objet (`item_properties`, bloc unique des objets : catégorie, poids, prix, lot ; pour un objet magique la rareté, l'harmonisation avec ce que le moteur juge — classes, lanceur de sorts — et ce que la fiche reçoit à l'obtention ; la capacité d'une monture). Les charges d'un objet sont une ressource, « Lance un sort » une utilisation, ses bonus des modificateurs (ADR 0157) : tout cela se saisit dans « Ce que la règle fait » et « Effets chiffrés ».
- « Décrire l'arme » garde l'assistance du modèle de l'ancien formulaire (V1-F2, `POST …/rules/weapons/propose`) : la proposition remplit le bloc, chaque champ rempli est signalé, rien ne s'écrit avant « Enregistrer » ; le type de dégâts écrit en français est ramené à la clé du moteur (`cleDeTypeDeDegats`).
- Deux pertes réparées à l'aller-retour des briques (un objet du SRD rouvert puis enregistré sans rien toucher perdait des données) : « Lancer un sort » garde son niveau, son DD et son attaque fixes (désormais saisissables) et les champs du Parchemin de sort ; « Seulement si… » garde et saisit « avec cet objet / avec un autre objet » (`this_item`, `other_item`). Test : les 36 objets de `data/srd/objets-2024.json` font l'aller-retour.
- Branché : « Créer une arme » (page et fenêtre), « Créer un objet » (nouveau : objet, objet magique, armure ou monture, page `regles/nouvel-objet`, fenêtre et menus) et « Modifier » de toute fiche d'objet, maison ou héritée. Supprimés : `CreateHomebrewWeaponForm.tsx`, `POST /api/worlds/[worldSlug]/rules/weapons`, `createHomebrewWeapon`, `createHomebrewWeaponSchema`, `weaponFormValues`, `HomebrewEditForm.tsx`, `useHomebrewEntryForEdit.ts`, `DescriptionTextarea.tsx` (plus aucun formulaire ne s'en servait) et le test d'intégration de l'ancienne route.
- Test contre la vraie base : une arme de jet créée, une baguette qui lance un sort sur ses charges avec un DD fixe, relue intacte.

*PR 6, les créatures* :
- Éditeurs de bloc : bloc de stats (`stat_block` : taille en pastilles, type et sous-type comme le SRD les écrit, alignement, CA, PV, dés de vie, FP dont le bonus de maîtrise suit, vitesses en mètres et vol stationnaire, caractéristiques, sauvegardes et compétences maîtrisées avec le bonus proposé, vulnérabilités, résistances, immunités aux dégâts et aux états en pastilles, sens réécrits en mètres, langues) ; traits (nom, texte, usage borné) ; actions et actions légendaires (nom, texte, coût — les réactions sont des actions au coût « réaction » —, usage : recharge ou x par jour, allonge et portée en mètres, ce que l'action fait en briques comme les effets d'un sort, multiattaque par pas « n attaques parmi… », incantation et ses sorts, déplacement donné, actions communes qu'elle fait prendre, « sans effet en combat » ; utilisations légendaires par round).
- Rien ne se réécrit tant qu'on n'y touche pas : les effets d'une action ne sont relus par les briques qu'une fois ouverts ; une action ne pose pas d'effet qui dure (refusé avec un message plutôt que perdu). Les champs que les cartes ne montrent pas se gardent (formules d'une créature convoquée, bonus et dégâts lus à l'import, variantes d'une multiattaque).
- Test : les effets des 510 actions du SRD 2024, tels que l'import les lit, font l'aller-retour dans les briques (`lib/ui/creatureEditeur.test.ts`).
- Branché : « Créer une créature » (nouveau : page `regles/nouvelle-creature`, fenêtre et menus) et « Modifier » de toute créature, maison ou héritée. Aucun ancien formulaire à supprimer (les créatures ne s'écrivaient qu'à l'import).
- Test contre la vraie base : une créature créée avec une attaque et une multiattaque ; le Gobelin guerrier du SRD rouvert puis enregistré sans changement n'écrit aucune surcharge.

Reste pour la PR suivante : la classe entière.

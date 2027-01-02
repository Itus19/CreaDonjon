# Sommaire des planches du catalogue

Généré par `node scripts/catalogue/sommaire.mjs` (V3.2-153) : **ne pas éditer à la main**, relancer le script après avoir ajouté, renommé ou supprimé une section.

**Lire une section, jamais une planche entière** : `npm run catalogue:section -- <Planche> <identifiant>` l'affiche seule, avec ses numéros de ligne ; on la modifie ensuite à ces lignes.

## Controles.dc.html (52 Ko, 6 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `boutons` | Boutons | Recettes de docs/CHARTE-UI.md §3 | 18 |
| `champs` | Champ de saisie | Recette CHARTE-UI §3 « Champ de saisie » | 3 |
| `dates` | Date et heure (natif) | Natif — pas de composant | 3 |
| `liste` | Liste déroulante | components/shared/Dropdown.tsx | 8 |
| `case` | Case à cocher | components/shared/Checkbox.tsx | 5 |
| `interrupteur` | Interrupteur | OutilDes.tsx (pas de composant partagé) | 3 |

## Ecrans.dc.html (124 Ko, 14 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `grille` | Grille de disponibilités (cases) | AvailabilityGrid.tsx | 4 |
| `curseur` | Curseur de plage horaire | components/shell/scheduling/TimeRangeSlider.tsx | 2 |
| `curseur-natif` | Curseur natif (range) | PersonnalisationPanel.tsx · PersonalityPoleSliders.tsx · MusicBlockEditor.tsx · ImageBlockEditor.tsx | 2 |
| `compteur` | Compteur ▲▼ | components/shared/Stepper.tsx | 3 |
| `des` | Outil de dés unique | components/shell/OutilDes.tsx · DiceRollPanel.tsx | 22 |
| `barres` | Barres de progression | CharacterSheetHeader.tsx · InventoryPanel.tsx | 2 |
| `frise-du-calcul` | Frise du calcul de l'histoire | components/shared/FriseDuCalcul.tsx | 8 |
| `chargement` | Chargement | WikiFicheSkeleton.tsx · SqueletteEcran.tsx · EntityTree.tsx | 2 |
| `texte` | Texte d'une fiche | app/globals.css (.rich-text-content, .entity-title, .block-title, .mech) · blocks/TextBlockEditor.tsx | 4 |
| `regle-centre` | Règle au centre (V3.1-94) | components/rules/RuleEntryView.tsx · LienRegle.tsx · ModifiedBlockBadge.tsx · RuleRefsPanel.tsx · lib/ui/regleEcran.ts | 9 |
| `fiche-sans-classe` | Fiche des règles sans classes (V5-49) | components/rules/FicheSansClasse.tsx · layouts/ProgressionTable.tsx · src/i18n/fichesSansClasseFr.ts | 6 |
| `nouvelle-partie` | Nouvelle partie et réglages de la partie (V3.2-91, 105, 113) | app/nouvelle-partie/NouvellePartie.tsx · components/solo/nouvellePartie/Lancement.tsx · components/solo/nouvellePartie/MondeNeuf.tsx · components/solo/nouvellePartie/EspecesDuMonde.tsx · components/solo/nouvellePartie/PeuplesDeLaCarte.tsx · ReglerLaCarte.tsx · components/solo/reglages/ReglagesPartie.tsx · ReglagesDuMonde.tsx · components/rules/ReglageHarmonisation.tsx | 40 |
| `ouverture` | Scène d'ouverture | ChoixOuverture.tsx | 2 |
| `depart-solo` | Départ d'une partie solo : étapes et personnages tirés | PlayerShell.tsx (CoquilleSoloHorsJeu) · ChooseCharacterScreen.tsx · ContenuCartePersonnageTire.tsx · V3.2-205, 206 | 6 |

## Fiche.dc.html (231 Ko, 30 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `bouclier` | Bouclier de CA et badges de statistique | CharacterSheetHeader.tsx (StatBadge) · FicheJouableEnTete.tsx (Bouclier) · RangeeChiffree.tsx | 6 |
| `caracs` | Caractéristiques et sauvegardes | PlayableCharacterSheet.tsx | 9 |
| `competences` | Compétences et pastilles de maîtrise | PlayableCharacterSheet.tsx | 5 |
| `jets` | Boutons de jet | InventoryPanel.tsx (ActionButton) · ActionsTab.tsx | 10 |
| `fiche-courte` | Fiche courte d'une règle | components/rules/FicheCourte.tsx (BoutonInfo · FicheCourte) · V4-164 | 5 |
| `source-de-magie` | Source de magie (V4-134) | components/blocks/SourceDeMagie.tsx · MagicTab.tsx · lib/ui/sourceDeMagie.ts | 4 |
| `atelier-de-sorts` | Atelier de sorts, grimoire, foi et pacte (V5-33 à V5-35) | components/blocks/MagieDuMonde.tsx · ComposerUnSort.tsx · FoiDuPersonnage.tsx · PacteDuPersonnage.tsx · lib/ui/atelierDeMagieApi.ts | 5 |
| `competences-pratiquees` | Compétences pratiquées (V5-27) | components/blocks/CompetencesPratiquees.tsx | 2 |
| `choix-rouverts` | Choix rouverts par le repos | components/blocks/ChoixRouverts.tsx | 4 |
| `icones-des` | Icônes de dés | components/shared/DieIcon.tsx | 4 |
| `nom-table` | Nom pour la table (AG-12) | app/m/…/f/[entitySlug]/EditEntityForm.tsx (en-tête de la fiche, sous les alias) | 3 |
| `pastilles-du-lieu` | Pastilles du lieu (V4-196) | entities/PastillesDuLieu.tsx · EditEntityForm.tsx (en-tête d'une page de lieu, MJ seul) | 4 |
| `archetype-vie` | Archétype de vie (V3.2-37) | components/entities/psyche/PersonalityRadar.tsx, components/blocks/PersonalityBlockEditor.tsx | 3 |
| `emplacements` | Égaliseur : emplacements et ressources | Egaliseur.tsx | 5 |
| `objet` | Carte d'objet | InventoryPanel.tsx (ItemCard) | 15 |
| `objet-equipable` | Bloc « Objet équipable » (AG-19) | components/blocks/EquippableBlockEditor.tsx · rules/briques/ContexteBriques.tsx | 9 |
| `porte-monnaie` | Porte-monnaie | InventoryPanel.tsx · FicheJouableSac.tsx · lib/ui/monnaie.ts | 8 |
| `pastille-de-flamme` | Pastille de flamme | FicheJouableSac.tsx · lib/ui/lumieresDuSac.ts | 2 |
| `sac-sans-fond` | Sac sans fond dans l'onglet Sac (V4-196) | solo/FicheJouableSac.tsx (prop rangement) · FicheJouableSolo.tsx · /api/entities/[id]/actions/ranger | 5 |
| `carte-de-butin` | Carte de butin et fiche en strates (V4-406) | blocks/CarteDeButin.tsx · lib/ui/carteDeButin.ts · src/core/butin/vue.ts | 23 |
| `atelier` | Onglet Atelier : ouvrages et « Fabriquer » (V4-212) | blocks/AtelierTab.tsx · lib/ui/atelierApi.ts · /api/entities/[id]/actions/fabrication | 20 |
| `fiche-divers` | États, avertissement, barres PV/XP | CharacterSheetHeader.tsx | 3 |
| `mourant` | Jets contre la mort (0 PV) | components/blocks/BlocMourant.tsx · lib/ui/etatMourant.ts | 6 |
| `nom-de-regle` | Nom de règle | components/blocks/NomDeRegle.tsx · components/shared/FeuilleDuBas.tsx | 5 |
| `commande-e` | Jauge à commandes (CommandeE) | components/shared/CommandeE.tsx (CommandeE · CommandeESquelette) · CharacterSheetHeader.tsx (InspirationBadge) | 17 |
| `jet-monstre` | Bouton de jet de monstre | components/rules/MonsterRollButton.tsx | 2 |
| `identite` | Identité : prénom, nom, naissance | CharacterSheetHeader.tsx (NameFields · BirthFields) | 6 |
| `actions-jouables` | Onglet Actions — règles jouables (V3.1-131) | components/blocks/ActivationsPanel.tsx · lib/ui/activationFiche.ts | 17 |
| `actions-modifiees` | Actions modifiées : budget du tour, action bonus, sorts (V3.1-166) | components/shell/combat/CombatJoueur.tsx · components/blocks/ActivationsPanel.tsx | 5 |
| `valeurs-calculees` | Valeurs calculées : dés de bonus, sens, vitesses, maîtrises accordées (V3.1-157) | TuileCaracteristique.tsx · RangeeChiffree.tsx · ActionsTab.tsx · MasteriesTab.tsx · PlayableCharacterSheet.tsx · lib/ui/valeursCalculees.ts · lib/ui/modificateursFiche.ts | 6 |

## Main.dc.html (19 Ko, 1 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `fondations` | Fondations | src/styles/tokens.css · app/layout.tsx (polices) | 7 |

## Mecaniques.dc.html (60 Ko, 7 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `demande` | La demande | CarteDeDemande, PileDeDemandes, ListeDeDemandes, FenetreDeDemande · lib/ui/pileDeLaTable.ts · à la table (V4-203) · solo/OffreDuFil.tsx, QuestionVigilant.tsx, PastilleJet.tsx : en solo (V4-204) | 23 |
| `rangee` | La rangée d'action | RangeeDAction (le composant commun de toutes les rangées, V4-205 et V4-206) | 7 |
| `plan` | Le geste sur le plan | PlanCombat · combat/plan/BarreDuPlan · BandeauDePose · en solo PlanDeLaPiece et BarreDeVue | 3 |
| `capsule` | La capsule du tour | CapsuleDuTour (le même à la table et en solo, V4-207) | 4 |
| `option` | L'option au jet | OutilDes, pastilles de rangeesDePastilles, lues sur les fiches (useOptionsAuJet) | 3 |
| `pastille` | La pastille sur la créature | CapsuleDesEtats, OrdreDuTourCompact (déjà commun) | 3 |
| `outil-mj` | L'outil du MJ hors combat | PanneauDesAfflictions, PanneauDuMilieu, TrapsBlockEditor (déjà commun) | 4 |

## Navigation.dc.html (125 Ko, 12 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `onglets` | Onglets — pilule glissante | components/shared/Tabs.tsx · ADR 0034 | 6 |
| `puces` | Puces et étiquettes | Recette CHARTE-UI §3 « Puce » · InfoTags.tsx · CampaignDetail.tsx | 4 |
| `liens-entites` | Puces d'entité et relations | EntityChip.tsx · RelationsChips.tsx | 2 |
| `menu` | Menu d'actions ⋮ | components/shared/ActionsMenu.tsx | 5 |
| `bloc` | En-tête de bloc et visibilité | blocks/BlockCard.tsx · blocks/EntityBlocks.tsx (PaletteAjoutBloc) · shared/EyeIcon.tsx · shared/visibilityOptions.ts | 17 |
| `arbo` | Arborescence des entités | components/shell/EntityTree.tsx | 4 |
| `sommaire-regles` | Sommaire des règles dans le rail (AG-15) | components/rules/SommaireRegles.tsx (mode rail) · RulesSidebar.tsx · AddRuleMenu.tsx | 10 |
| `outils-mj-rail` | Outils du MJ et pastilles | components/shell/MjSidebar.tsx (MjToolLink) · Rail.tsx (ContenuLigne) | 5 |
| `cote` | De quel côté on est | components/shell/Rail.tsx (MentionDuCote) · Cote.tsx · V5-72 | 7 |
| `rail-repliable` | Rail repliable | components/shell/Rail.tsx · Sidebar.tsx · PlayerShell.tsx | 28 |
| `rail` | Rail du joueur | components/shell/PlayerShell.tsx · Rail.tsx | 20 |
| `palette` | Palette de commandes et radio | CommandPalette.tsx · RadioWidget.tsx | 4 |

## OutilsMJ.dc.html (435 Ko, 34 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `initiative` | Initiative | InitiativeTracker.tsx · initiative/ · combat/CombatJoueur.tsx · demandes/ · lib/ui/initiative.ts · lib/ui/combatJoueur.ts | 16 |
| `lancer-monstre` | Un monstre lance par le moteur | components/shell/initiative/RangeesLancer.tsx · initiative/ActionsParticipant.tsx · lib/ui/initiative.ts (lancablesDeMonstre) · lib/ui/monstreLancerApi.ts · V4-127 (esquisse A) · RangeeDegager.tsx · lib/ui/degagementApi.ts · V4-156 (esquisse A) | 5 |
| `actions-legendaires` | Créature légendaire à la table | components/shell/initiative/RangeesLegendaires.tsx · initiative/LigneParticipant.tsx · initiative/ActionsParticipant.tsx (legendairesDesDetails) · lib/ui/legendairesALaTable.ts · V4-115 (esquisse A ; antre, esquisse A) | 3 |
| `se-tenir-pret` | Se tenir prêt à la table | components/shell/combat/SeTenirPret.tsx · InitiativeTracker.tsx · initiative/LigneParticipant.tsx · CombatJoueur.tsx · lib/ui/pretsTable.ts · V4-67 (esquisse A) | 2 |
| `plan-combat` | Plan du combat | combat/PlanCombat.tsx · combat/plan/ · blocks/PoseZone.tsx · blocks/PoseTeleportation.tsx · lib/ui/planCombat.ts | 25 |
| `ecran-de-bataille` | Écran de bataille (V4-158) | combat/EcranDeBataille.tsx · combat/OrdreDuTourCompact.tsx · combat/ZoneAOnglets.tsx · shared/PoigneeVerticale.tsx · shared/Tabs.tsx · initiative/AnneauPv.tsx | 14 |
| `selecteur-allure` | Allure du jeton (V4-182) | combat/SelecteurDAllure.tsx · lib/ui/allureDuTour.ts · combat/VoletDeCombat.tsx | 8 |
| `table` | Outil Table | OutilTable.tsx · FeuilleToutelaTable.tsx · RangeeChiffree.tsx | 12 |
| `heures-de-pratique` | Heures de pratique et rituel | HeuresDeLaTable.tsx · RituelALaTable.tsx | 7 |
| `afflictions` | Afflictions | afflictions/ExposerAUneAffliction.tsx · afflictions/PanneauDesAfflictions.tsx · combat/VoletDeLaSelection.tsx · V4-94 | 5 |
| `milieu` | Milieu | milieu/PanneauDuMilieu.tsx · V4-92 | 4 |
| `table-aleatoire` | Table aléatoire | RandomTableBlockEditor.tsx · shared/DeAnime.tsx · lib/ui/tirageTable.ts · lib/ui/animationDe.ts | 8 |
| `quete` | Quête | QuestBlockEditor.tsx · quest/QuestLigne.tsx · PublicQuestBlock.tsx · lib/ui/quete.ts | 12 |
| `musique` | Musique | MusicBlockEditor.tsx · lib/ui/musique.ts | 15 |
| `creature` | Fiche de créature | CreatureSheet.tsx · BouclierCA.tsx · EtatsEnCours.tsx · TuileCaracteristique.tsx · lib/ui/creature.ts | 23 |
| `rencontres` | Rencontres : l'atelier et son budget | components/shell/EncounterBuilder.tsx · lib/ui/atelierRencontres.ts | 3 |
| `creation` | Assistant de création de personnage | CharacterCreatorWizard.tsx · characterCreator/* · lib/ui/cheminCreation.ts | 69 |
| `creation-sans-classe` | Liste de sorts | components/blocks/CreationSansClasse.tsx · creationSansClasse/ | 7 |
| `ecran-titre` | Écran-titre | app/login/EcranTitre.tsx · components/brand/CadreTitre.tsx · components/brand/LogoApp.tsx | 5 |
| `accueil` | Accueil et personnalisation | HomeShell.tsx · AccueilHaut.tsx · NouveauMonde.tsx · HomeScreen.tsx · BackgroundPicker.tsx · PersonnalisationPanel.tsx | 28 |
| `compte` | Compte | components/shell/PageCompte.tsx · AppInstalleeSection.tsx · ReglesDeLaTableSection.tsx | 10 |
| `choix-personnage` | Choix du personnage | app/m/[worldSlug]/joueur/ChooseCharacterScreen.tsx | 6 |
| `administration` | Administration | components/shell/PageAdministration.tsx | 29 |
| `probabilites` | Probabilités | components/shell/PartyProbabilityTable.tsx | 9 |
| `calendrier` | Calendrier du monde | components/shell/CalendarSettingsPanel.tsx · components/shell/calendrier/ | 9 |
| `generateurs` | Générateurs | components/shell/GeneratorToolPanel.tsx · components/shell/generateurs/ | 4 |
| `livre` | Livre de sessions | components/shell/sessionJournal/ · lib/ui/livreDeSessions.ts | 7 |
| `cahier` | Cahier (bloc-notes) | components/shell/notebook/ · lib/ui/cahier.ts | 4 |
| `publication` | Publication | PublicationPanel.tsx · ApercuVisiteur.tsx · ShareLinkPanel.tsx · lib/ui/publication.ts | 3 |
| `regles-actives` | Règles actives | ReglesActivesPanel.tsx · RulesetSelector.tsx · Interrupteur.tsx · lib/ui/reglesActives.ts | 11 |
| `editeur-briques` | Éditeur de briques | PlayableBricksEditor.tsx · briques/ · BriquesLecture.tsx · BadgeCouverture.tsx · ReglesNonJouables.tsx · AvertissementReglesNonJouables.tsx · lib/ui/briquesRegle.ts · ChampFormule.tsx · BriqueReaction.tsx · CurrencySystemEditor.tsx | 32 |
| `editeur-de-fiche` | Éditeur de fiche unique | components/rules/editeur/ (EditeurDeFiche.tsx · BlocDon.tsx · BlocPrerequis.tsx · BlocJouable.tsx · BlocModificateurs.tsx · BlocDeclencheurs.tsx · BlocEtat.tsx · BlocLangue.tsx · EffetDEtat.tsx · BlocAptitudesSousClasse.tsx · BlocIncantationSousClasse.tsx · BlocSortsAccordes.tsx · BlocEspece.tsx · BlocHistorique.tsx · BlocArme.tsx · BlocArmure.tsx · BlocObjet.tsx · ChampsObjet.tsx · BlocCreature.tsx · BlocTraitsCreature.tsx · BlocActionsCreature.tsx · UsageCreature.tsx · BlocBasesClasse.tsx · BlocProgressionClasse.tsx · BlocEmplacementSousClasse.tsx · BlocIncantationDeClasse.tsx · BlocEquipementDeClasse.tsx · Equipement.tsx · CreerUneFiche.tsx · CreerUnObjet.tsx · registre.tsx · Pastilles.tsx · ChampPortee.tsx · ChampZone.tsx · ChampDuree.tsx · Bloc*.tsx) · briques/PaletteBriques.tsx · lib/ui/editeurDeFiche.ts · lib/ui/effetsDeSort.ts · lib/ui/classeEditeur.ts | 17 |
| `calendrier-reel` | Calendrier réel | components/shell/scheduling/ | 8 |
| `journal` | Journal historique | components/shell/GmJournalPanel.tsx · components/shell/journal/ · DeletedEntitiesPanel.tsx | 7 |

## Solo.dc.html (305 Ko, 28 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `questionnaire-psyche` | Questionnaire de psyché | psyche/QuestionnairePsyche.tsx · IntimiteQuestions.tsx · SynthesePsyche.tsx · app/m/[worldSlug]/questionnaire/[entityId] | 10 |
| `agenda-mj` | Agenda du MJ (V3.2-32) | components/solo/AgendaMj.tsx (dans le panneau de scène ouvert) | 4 |
| `vies-mj` | Fils de vie du MJ (V4-361) | components/solo/ViesMj.tsx (dans le panneau de scène ouvert, sous l'agenda) | 2 |
| `jauges` | Jauges circulaires | FicheJouableEnTete.tsx (JaugeCirculaire) | 9 |
| `solo-fiche` | Fiche compacte du mode solo | FicheJouableEnTete.tsx | 6 |
| `fil` | Fil du mode solo | components/solo/Fil.tsx · components/solo/RecitEnCours.tsx (V4-18) · components/solo/CarteDuTableau.tsx (V4-355) | 13 |
| `pastille-jet` | Le jet demandé, dans le fil | components/solo/PastilleJet.tsx · shared/demande/CarteDeDemande.tsx · SoloScreen.tsx · shared/DeAnime.tsx (CarreDe) · V3.2-20, V3.2-24, V4-119, V4-204 | 11 |
| `barre-intention` | Barre d'intention « Que fais-tu ? » | IntentBar.tsx · SoloScreen.tsx · shared/BulleFlottante.tsx · Dropdown forme="pastille" · LigneDeVoyage.tsx · ATaireIci.tsx · Comptoir.tsx · ObjetsRares.tsx · QuestionDuTest.tsx · V3.2-230 · V4-86 · V4-88 · V4-102 · V4-25 | 56 |
| `echange` | Échange compris par le moteur | components/solo/IntentBar.tsx · V3.2-10 | 7 |
| `ailes` | Ailes d'ordinateur | SoloShell.tsx · BandeMonde.tsx · BandeFiche.tsx | 4 |
| `ronds-presents` | Ronds des présents | RondsPresents.tsx · ColonneMonde.tsx | 4 |
| `rail-de-jeu` | Rail de jeu et volet de consultation | PlayerShell.tsx · RailJeu.tsx · SoloShell.tsx · VoletLecture.tsx · ADR 0120 · V3.2-55 à 57 | 2 |
| `volet-combat` | Le combat dans le rail | RailJeu.tsx · VoletCombat.tsx · SoloShell.tsx · Fil.tsx · src/core/rules/combatSoloVue.ts · derouleCombat.ts · ADR 0120 §3 · V3.2-67, 68 | 5 |
| `volet-reputation` | Ta réputation | RailJeu.tsx · VoletReputation.tsx · CarteAGestes.tsx · TonLogis.tsx · OngletGuilde.tsx · ColonneMonde.tsx · V3.2-169, V4-271, V4-331, V4-334, V4-335, V4-339, V4-342, V4-345, V4-351, V4-355 | 43 |
| `volet-charges` | Mes charges | RailJeu.tsx · VoletCharges.tsx · CarteAGestes.tsx · useLectureDuVolet.ts · V4-299 | 7 |
| `conversation` | Parler à un présent : la liste des sujets | SujetsDeConversation.tsx · SoloScreen.tsx · VoletPersonne.tsx, ColonneMonde.tsx (« Parler ») · PastilleJet.tsx (hésitation) · ADR 0183 · V4-230 (esquisse A), V4-275 | 4 |
| `volet-personne` | Volet d'une personne | VoletPersonne.tsx · EnversToi.tsx · src/core/psyche/enversToi.ts · ADR 0120 · V3.2-60, 61 | 6 |
| `ecran-de-fin` | Écran de fin de partie | EcranDeFin.tsx · StatsJoueur.tsx (Histogramme) · ADR 0124, 0130 · V3.2-78 | 4 |
| `reglage-recit` | Réglage « Récit » | components/shell/RecitPanel.tsx · Gestion de campagne · V3.2-5 | 3 |
| `ligne-du-tour` | Ligne du tour et onglet « Changements » | components/solo/Fil.tsx (TurnSummaryRow) · AnnulerTour.tsx · OngletChangements.tsx · V3.2-27, ADR 0114 | 4 |
| `tableau-du-pouvoir` | Peser les décisions : le tableau d'un pouvoir | components/solo/TableauDuPouvoir.tsx · VoletCharges.tsx · PouvoirMj.tsx · V4-300 (esquisse B) | 37 |
| `carte-quete` | Carte d'une quête proposée | components/solo/CarteQuete.tsx · Fil.tsx · V3.2-94, ADR 0128 | 3 |
| `sans-recit` | Le cran du récit, et jouer sans récit | components/solo/LieuSansRecit.tsx · Fil.tsx · components/solo/reglages/CranDuRecit.tsx · ReglagesDeLaPlume.tsx · Choix.tsx · components/solo/CausesDuDetail.tsx · V4-225 (esquisses A et A), V4-17 (esquisse A), V4-309, V4-316 (esquisse A) | 15 |
| `sauvegarde-solo` | Onglet « Sauvegarde » d'une partie solo | components/solo/PanneauSauvegarde.tsx · components/shell/HomeScreen.tsx · DescendreSurLaMachine.tsx · PartiesDivergentes.tsx · VersionsGardees.tsx · app/descente · V3.2-240, ADR 0140 | 11 |
| `carte-du-monde` | Carte du monde | components/carte/CarteDuMonde.tsx · CarteDuMondeMj.tsx · components/solo/OngletCarte.tsx · components/carte/FilDesPaliers.tsx · components/carte/Contree.tsx · components/carte/PlanDeVille.tsx · components/carte/PiecesDuLieu.tsx · lib/carte/dessinCarte.ts · lib/carte/dessinContree.ts · V3.2-142, V3.2-132, V3.2-163, V5-12, V5-13, ADR 0133, ADR 0222 | 8 |
| `plan-de-la-piece` | Plan de la pièce | components/plan/PlanDeLaPiece.tsx · components/solo/OngletPlan.tsx · lib/plan/dessinPlan.ts · V3.2-140, V5-12 (dernier cran de l'onglet Carte), ADR 0133 | 3 |
| `reglette-des-niveaux` | La réglette des niveaux d'un donjon | components/solo/PanneauDuDonjon.tsx · src/i18n/vueDuDonjonFr.ts · V4-359 (esquisse A) | 5 |
| `solo-telephone` | Solo sur téléphone | PlayerShell.tsx · SoloScreen.tsx · QuetesTelephone.tsx · EtapesDeQuete.tsx | 4 |

## Surfaces.dc.html (61 Ko, 10 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `confirmation` | Fenêtre de confirmation | components/shared/ConfirmDialog.tsx | 7 |
| `fenetre-deplacement` | Fenêtre de déplacement | components/shell/combat/FenetreDeplacement.tsx | 3 |
| `surfaces` | Panneaux, cartes, état vide | Recettes CHARTE-UI §3 · EmptyState.tsx · Panel.tsx | 3 |
| `ascenseur` | Ascenseur (barre de défilement) | app/globals.css (::-webkit-scrollbar, .no-scrollbar) | 4 |
| `infobulle` | Info-bulle | AvailabilityGrid.tsx (pas de composant partagé) | 2 |
| `apercu` | Carte d'aperçu d'un renvoi | components/entities/public/RefPreviewLayer.tsx | 1 |
| `chat` | Bulles de discussion | components/shell/ChatPanel.tsx | 9 |
| `bandeaux` | Bandeaux et badges d'état | ViewAsBanner.tsx · ModifiedBlockBadge.tsx · MissingBlocksBanner.tsx | 2 |
| `volets` | Volets à onglets | components/shell/VoletsLayer.tsx · lib/ui/volets.ts | 12 |
| `pastille` | Pastille chrome | components/shell/ChromePill.tsx | 4 |

## Telephone.dc.html (95 Ko, 7 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `feuille-du-bas` | Feuille du bas (téléphone) | components/shared/FeuilleDuBas.tsx · lib/ui/feuilleDuBas.ts | 13 |
| `barre-flottante` | Barre flottante (téléphone) | components/shell/BarreFlottante.tsx · BarreTelephoneMj.tsx · PlayerShell.tsx | 15 |
| `accueil-lecteur` | Accueil du lecteur (téléphone) | components/shell/AccueilLecteur.tsx · components/shell/ListeRecents.tsx (liste et SectionRecemment) | 9 |
| `editeur-plein-ecran` | Éditeur plein écran (téléphone) | components/blocks/EditeurPleinEcran.tsx · EditEntityForm.tsx (crayon « Modifier la fiche ») | 16 |
| `combat-joueuse` | Combat de la joueuse (téléphone) | components/shell/combat/OrdreDuTourBande.tsx · ResumeDeMonPerso.tsx · FenetreTonTour.tsx · components/shell/BarreFlottante.tsx (prop pastille) · PlayerShell.tsx | 13 |
| `bataille-a-distance` | Bataille à distance (V4-165) | components/distance/VueMjDistance.tsx · VueJoueuseDistance.tsx · FilMele.tsx · SaisieMjDistance.tsx · SaisieJoueuseDistance.tsx · components/shell/combat/ZoneAOnglets.tsx · components/shell/combat/EcranDeCombatJoueuse.tsx (ligne « dernier message ») · components/shared/Tabs.tsx | 14 |
| `plan-montre` | Plan montré aux joueuses à distance (V4-174) | components/distance/InterrupteurPlan.tsx · components/shell/combat/EcranDeCombatJoueuse.tsx (bouton « Plan ») · components/shared/usePlanReplie.ts | 4 |

## WikiVisuel.dc.html (199 Ko, 25 sections)

| Identifiant | Titre | Composant | Ko |
|---|---|---|---|
| `carte` | Épingles et calques de carte | MapPinMarker.tsx · MapLayersPanel.tsx | 13 |
| `arbre` | Arbre généalogique et graphe des relations | FamilyTreeCard.tsx · FamilyTreeCanvas.tsx · RelationsGraphNodeCard.tsx · RelationsGraphCanvas.tsx | 17 |
| `radar` | Personnalité et Convictions | PoleRadar.tsx · PoleBars.tsx · PersonnaliteChamps.tsx · SouvenirsPsyche.tsx · blocks/WorldviewBlockEditor.tsx · lib/ui/psycheBloc.ts | 21 |
| `interets` | Centres d'intérêt et intimité | psyche/CentresInteret.tsx · lib/ui/centresInteret.ts · blocks/RegimeBlockEditor.tsx (normes, pouvoir) | 8 |
| `relation` | Bloc Relation | blocks/RelationshipBlockEditor.tsx · psyche/VueRelation.tsx · PortraitRelation.tsx · FilsPerles.tsx · lib/ui/relationFace.ts | 9 |
| `frise` | Frise chronologique | components/entities/timeline/TimelineAxis.tsx | 3 |
| `frise-monde` | Frise du monde (Chronologie, MJ) | components/shell/WorldTimelineView.tsx · components/shell/frise/ · lib/ui/frise.ts · app/m/[worldSlug]/joueur/chronologie/page.tsx | 10 |
| `encadre` | Bloc Encadré | blocks/InfoboxBlockEditor.tsx · lib/ui/encadre.ts | 7 |
| `tableau` | Bloc Tableau | blocks/CustomTableBlockEditor.tsx · lib/ui/tableauBloc.ts | 7 |
| `carte-tarifs` | Bloc Carte et tarifs | blocks/PriceListView.tsx · blocks/PriceListBlockEditor.tsx · lib/ui/carteTarifs.ts | 8 |
| `cours-connus` | Bloc Cours connus | blocks/KnownPricesView.tsx · src/core/schemas/blocks/knownPrices.ts | 2 |
| `nature` | Blocs Espèce et Trouvailles | blocks/NatureViews.tsx · blocks/PlanteDuSac.tsx · src/core/schemas/blocks/nature.ts | 12 |
| `langue` | Bloc Langue, et les langues d'une ville | blocks/LanguageView.tsx · src/core/schemas/blocks/language.ts · src/server/services/pagesDesLangues.ts | 6 |
| `pieces` | Bloc Pièces | blocks/RoomsView.tsx · blocks/RoomsBlockEditor.tsx · blocks/ImporterUnDonjon.tsx · src/core/rules/rooms.ts | 5 |
| `pieges` | Bloc Pièges (MJ seul) | blocks/TrapsBlockEditor.tsx · lib/ui/piegesApi.ts · lib/ui/piegesTexte.ts · combat/plan/CalquePieges.tsx et BarresDePeinture.tsx (outil « Pièges ») | 4 |
| `bloc-donjon` | Bloc Donjon (MJ seul) | blocks/DungeonBlockEditor.tsx · V4-359 | 3 |
| `magie-du-lieu` | Bloc Magie du lieu (MJ seul) | blocks/WorldMagicBlockEditor.tsx · lib/ui/magieDuLieuApi.ts · /api/campaigns/[id]/magie-du-lieu | 7 |
| `ville` | Bloc Ville | blocks/SettlementView.tsx · blocks/SettlementBlockEditor.tsx | 19 |
| `image` | Bloc Image et image dans le texte | blocks/ImageBlockEditor.tsx · entities/richtext/InlineImage.tsx · lib/ui/imageBloc.ts | 8 |
| `fiche-personnage-lecture` | Blocs de fiche en lecture | PublicFicheBlocks.tsx · V3.2-72 | 1 |
| `signes-distinctifs` | Signes distinctifs | entities/public/PublicDistinctiveMarks.tsx · V3.2-103 | 3 |
| `pnj-decouvert` | Fiche et équipement d'un PNJ, selon les découvertes | entities/public/PublicNpcView.tsx · V3.2-51 (ADR 0118) | 3 |
| `lois-connues` | Lois d'une ville, selon ce que le personnage en sait | entities/public/PublicLawsView.tsx · V4-47 · V4-49 · V4-87 | 3 |
| `ce-qui-lui-est-arrive` | Ce qui est arrivé à une personne | entities/public/PublicVieView.tsx · V4-361 | 2 |
| `chronologie` | Bloc Chronologie | blocks/TimelineBlockEditor.tsx · entities/timeline/AxeBande.tsx · lib/ui/axeBande.ts | 5 |

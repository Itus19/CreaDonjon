# Index des ADR

Une ligne par décision : numéro, titre, statut. **Cherche ici avant d'ouvrir un ADR** (`grep -i` sur un mot du sujet), puis n'ouvre que celui qui répond. Créé le 5 décembre 2026 (V3.2-151) pour éviter d'ouvrir les ADR au hasard des noms de fichiers.

**Pour l'allonger :** un nouvel ADR (gabarit `0000-template.md`) ajoute sa ligne en bas, avec le statut de son en-tête ; quand un ADR en remplace un autre, mets à jour le statut de l'ancien ici aussi.

| ADR | Titre | Statut |
|---|---|---|
| [0001](0001-nouveau-projet-supabase.md) | Nouveau projet Supabase dedie a la refonte | acceptee |
| [0002](0002-modele-visibilite.md) | Modèle de visibilité à deux colonnes | acceptée |
| [0003](0003-identifiants-anglais.md) | Identifiants techniques en anglais, français dans i18n | acceptée |
| [0004](0004-ast-formules.md) | Formules parsées une fois vers un AST, jamais évaluées via eval() | acceptée |
| [0005](0005-journal-ajout-seul.md) | Journal de session en ajout seul | acceptée |
| [0006](0006-fenetres-flottantes.md) | Fenêtres flottantes avec URL, en remplacement du panneau unique | acceptée — la partie « fenêtres flottant |
| [0007](0007-moteur-fiche-derivee.md) | Forme du moteur de fiche dérivée (Modifier, ResolvedRuleset, DerivedSheet) | acceptée |
| [0008](0008-campagne-entite-faction.md) | Lien entre une campagne et l'entité `faction` de son groupe de joueurs | acceptée |
| [0009](0009-viabilite-solo.md) | Verdict du spike de viabilité du solo (V2-S1) | acceptée |
| [0010](0010-couleurs-ecoles-de-magie.md) | Quatrième catégorie de couleur sémantique : les écoles de magie | acceptée |
| [0011](0011-fenetres-partagees-monde-regles.md) | Fenêtres flottantes partagées entre Monde et Règles | acceptée |
| [0012](0012-hebergement-vercel-supabase-gratuit.md) | Hébergement sur Vercel + Supabase (paliers gratuits), usage personnel | acceptée |
| [0013](0013-tables-psyche-pnj.md) | Tables de la psyché des PNJ (personnalité, attitudes, journal) | acceptée |
| [0014](0014-role-superadmin.md) | Rôle superadmin : fonction RLS dédiée, pas le client `service_role` | acceptée |
| [0015](0015-provisioning-comptes-invites.md) | Un deuxième trou confiné pour le client service-role, jamais l'élargissement du premier | acceptée |
| [0016](0016-voir-comme-changement-session-reel.md) | « Voir comme » : changement de session réel, jamais une superposition en lecture seule | acceptée |
| [0017](0017-cartes-modele-et-stockage.md) | Cartes (Lot I) : blocs propriétaires/référents, visibilité en ET, activation de `assets` | acceptée |
| [0018](0018-visibilite-publique-anonyme.md) | Un asset `public` doit rester lisible par un role Postgres `anon`, pas seulement par RLS | acceptée |
| [0019](0019-suppression-douce-vs-rls-select.md) | Une politique SELECT qui masque une ligne bloque sa propre suppression douce | acceptée |
| [0020](0020-charte-interface-normative.md) | Une charte d'interface normative, distincte de la spécification de design | acceptée |
| [0021](0021-pas-de-next-image-sur-les-images-d-entite.md) | Pas de `next/image` sur les images d'entité | acceptée |
| [0022](0022-lecteur-youtube-pilote.md) | Lecteur YouTube piloté : le fondu contre l'iframe bête | acceptée |
| [0023](0023-enregistrement-des-blocs.md) | Un contrôle discret enregistre son bloc immédiatement | acceptée |
| [0024](0024-droits-implicites-vs-octrois-explicites.md) | Un droit qu'aucun geste ne peut reprendre n'a pas sa place dans `can_edit_entity` | acceptée |
| [0025](0025-le-defilement-appartient-aux-fenetres.md) | Le défilement appartient aux fenêtres et aux barres latérales, jamais au document | acceptée |
| [0026](0026-deux-presentations-d-onglets.md) | Deux présentations d'onglets, distinguées par leur rôle et non par leur dessin | acceptée |
| [0027](0027-conditions-de-declencheur-hors-de-l-ast-numerique.md) | Les conditions de déclencheur ont leur propre type, hors de l'AST numérique | acceptée |
| [0028](0028-evenements-de-test-et-discrimination-des-evenements.md) | Les tests de caractéristique et de compétence deviennent des événements, et un événement peut dire lequel il est | acceptée |
| [0029](0029-un-declencheur-peut-accorder-du-budget-d-action.md) | Un déclencheur peut accorder du budget d'action | acceptée |
| [0030](0030-ecriture-du-ruleset-actif-reservee-au-createur.md) | Écrire dans le ruleset actif d'un monde ne devrait pas être réservé à son créateur | proposée |
| [0031](0031-comptes-tag-et-mots-de-passe-natifs.md) | Comptes « tag » à mot de passe natif, liens joueurs réutilisables, réinitialisation médiée | acceptée |
| [0032](0032-le-tag-visible-du-mj-de-la-campagne.md) | Le tag d'un compte devient visible du MJ de sa campagne | acceptée — amende l'ADR 0031 §3 |
| [0033](0033-un-catalogue-d-interface-visuel.md) | Un catalogue d'interface visuel, construit sur le vrai CSS | accepté |
| [0034](0034-la-pilule-glissante-remplace-le-classeur.md) | La pilule glissante remplace les intercalaires de classeur | accepté |
| [0035](0035-un-seul-outil-de-des.md) | Un seul outil de dés, par lequel passent tous les jets | accepté |
| [0036](0036-les-donnees-de-la-refonte-verre-mineral.md) | Les données sous la refonte « verre minéral » | accepté le 4 octobre 2026 |
| [0037](0037-une-page-partagee-devient-une-entite.md) | Une page de notes partagée avec la table devient sa propre entité | accepté le 5 octobre 2026 |
| [0038](0038-salon-de-table-et-jets-dans-le-chat.md) | Le salon de table et les jets dans le chat | accepté le 5 octobre 2026 |
| [0039](0039-nom-public-antre-nous.md) | Nom public « Antre Nous », nom technique CreaDonjon | accepté par l'auteur le 9 octobre 2026 |
| [0040](0040-l-initiative-se-ferme-aux-joueurs.md) | L'initiative se ferme aux joueurs, une vue filtrée la leur rouvre | acceptée |
| [0041](0041-ecritures-du-moteur-au-nom-d-un-joueur.md) | Les écritures du moteur au nom d'un joueur | acceptée le 10 octobre — **option B |
| [0042](0042-cibler-et-resoudre.md) | Cibler et résoudre : un cœur commun extrait du tour solo | acceptée |
| [0043](0043-ce-que-les-joueurs-modifient.md) | Ce que les joueurs modifient : la base ferme, le serveur règle | acceptée |
| [0044](0044-les-sauvegardes-demandees.md) | Les sauvegardes demandées à la cible | acceptée |
| [0045](0045-pacte-recharge-partielle-multiclassage.md) | Magie de pacte, recharge partielle, emplacements du multiclassé | acceptée |
| [0046](0046-regles-de-personnage-et-choix-generiques.md) | Les règles de personnage en données, et un seul mécanisme de choix | acceptée |
| [0047](0047-le-fond-par-defaut-du-wiki.md) | Le fond par défaut du wiki | acceptée |
| [0048](0048-les-donnees-de-la-chronologie.md) | Les données de la Chronologie du monde | acceptée |
| [0049](0049-rejoindre-sans-pj-et-lien-nominatif.md) | Rejoindre sans choisir de PJ, et le lien qui vise un PJ | acceptée |
| [0050](0050-effet-accorder-l-inspiration.md) | Un effet de déclencheur qui accorde l'inspiration, et les effets d'un repos appliqués | acceptée |
| [0051](0051-retour-de-voir-comme-par-jeton.md) | Le retour de « voir comme » reprend sa propre session, jamais un identifiant | acceptée |
| [0052](0052-agir-sur-le-compte-d-un-membre.md) | Agir sur le compte d'un autre : membre de la campagne, et compte « tag » seulement | acceptée |
| [0053](0053-repartition-par-modele.md) | Une session Opus qui délègue à Sonnet et à Haiku | acceptée |
| [0054](0054-graphify-essai.md) | Graphify : essayé, gardé comme outil d'audit ponctuel, pas en continu | acceptée |
| [0055](0055-conventions-de-cablage.md) | Conventions de câblage : une donnée, un chargement, au bon moment | acceptée |
| [0056](0056-donnees-de-la-fiche-avec-la-page.md) | Les données de la fiche partent avec la page (promesse en flux) | acceptée |
| [0057](0057-images-effacees-quand-plus-rien-ne-les-designe.md) | Une image est effacée quand plus rien ne la désigne | accepté |
| [0058](0058-un-monde-solo-se-copie-il-ne-se-convertit-pas.md) | Un monde solo se copie, il ne se convertit pas | accepté |
| [0059](0059-toute-regle-est-jouable-par-le-moteur.md) | Toute règle est jouable par le moteur | acceptée |
| [0060](0060-la-fondation-des-regles-jouables.md) | La fondation des règles jouables : activation, ressources déclarées, effets qui durent | acceptée |
| [0061](0061-l-identite-de-l-application.md) | L'identité de l'application : une ligne unique, lisible par tous | acceptée |
| [0062](0062-le-mot-de-passe-d-un-lien-reste-sur-le-serveur.md) | Le mot de passe d'un lien : une preuve signée, un hash qui ne sort pas | acceptée |
| [0063](0063-naissance-en-date-de-jeu.md) | La naissance se stocke en date de jeu, l'âge se dérive | acceptée |
| [0064](0064-attribution-des-jets-et-paliers-de-titres.md) | Chaque jet dit qui l'a lancé, pour quel personnage, et de quel genre | acceptée |
| [0065](0065-enregistrement-groupe-des-blocs.md) | L'éditeur plein écran enregistre ses blocs en une transaction | — |
| [0066](0066-fenetres-du-mj-en-deux-volets.md) | Les fenêtres du MJ en deux volets à onglets | acceptée |
| [0067](0067-mentions-dans-une-valeur-d-encadre.md) | Les mentions dans une valeur d'Encadré | acceptée |
| [0068](0068-chemin-de-creation-et-expertise.md) | Le chemin de création recalculé, et l'expertise comme choix | acceptée |
| [0069](0069-lecture-signee-du-combat.md) | Le moteur lit le combat au nom d'un joueur : lecture signée | acceptée |
| [0070](0070-journal-a-deux-versions.md) | Le journal de session à deux versions : les phrases pour tous, les chiffres pour le MJ | acceptée |
| [0071](0071-devoir-de-journal-page-a-l-assignation.md) | Le devoir de journal : la page naît à l'assignation, « Devoir fait » publie, le MJ valide | acceptée |
| [0072](0072-version-maison-d-une-regle-officielle.md) | La version maison d'une règle officielle : une copie sous la même clé | acceptée |
| [0073](0073-effets-actifs-par-instance-de-combat.md) | Les effets qui durent se rangent par instance de combat | acceptée |
| [0074](0074-les-valeurs-calculees.md) | Les valeurs calculées : modificateurs en formule et en dé, dés en formule, nouvelles cibles | acceptée |
| [0075](0075-intervenir-sur-un-jet.md) | Intervenir sur un jet : réactions, jet suspendu, une fois par tour | acceptée |
| [0076](0076-les-actions-modifiees.md) | Les actions modifiées : sorts jouables, économie d'action comptée, options de lancement | acceptée |
| [0077](0077-conditions-de-jeu-et-distances.md) | Les conditions de jeu et les distances réelles : plan, zones, auras, défenses, conditions d'équipement | acceptée |
| [0078](0078-le-modele-du-monde.md) | Le modèle du monde : qui voit qui, les formes, les invocations, les cas uniques | acceptée |
| [0079](0079-image-posee-dans-le-texte.md) | Une image se pose dans le texte, à n'importe quel endroit d'une phrase | acceptée |
| [0080](0080-plusieurs-demandes-de-disponibilites.md) | Plusieurs demandes de disponibilités ouvertes à la fois | acceptée |
| [0095](0095-pv-temporaires-et-regain-d-une-ressource.md) | PV temporaires, dé relu, et regain d'une ressource contre une autre dépense | accepté |
| [0096](0096-incantation-de-sous-classe-apres-un-sort-et-majeste.md) | Incantation d'une sous-classe, « après un sort lancé », sauvegarde de l'assaillant et échec d'office | acceptée |
| [0097](0097-sorts-de-sous-classe-et-sauvegardes-contre-vos-sorts.md) | Les sorts d'une sous-classe lanceuse, et les sauvegardes contre vos sorts | acceptée |
| [0098](0098-js-repete-et-sort-sans-activation.md) | Le JS répété en fin de tour, et « lancer un sort » qui n'a pas d'activation | acceptée |
| [0099](0099-sorts-a-sauvegarde-d-une-joueuse.md) | Les sorts à sauvegarde d'une joueuse | acceptée |
| [0100](0100-la-couverture-du-srd.md) | La couverture du SRD : ce que « jouable » veut dire, et le compte jusqu'à 100 % | acceptée |
| [0101](0101-le-jeton-porte-une-regle.md) | Le jeton porte une règle : valeurs figées, réaction d'une règle absente de la fiche, usage décompté | acceptée |
| [0102](0102-le-systeme-monetaire-en-donnees.md) | Le système monétaire en données | acceptée |
| [0103](0103-le-fournisseur-d-ia-de-chaque-compte.md) | Le fournisseur d'IA de chaque compte | acceptée |
| [0103](0103-le-jeu-a-distance.md) | Le jeu à distance | acceptée |
| [0104](0104-le-cap-du-mode-solo.md) | Le cap du mode solo | acceptée |
| [0105](0105-le-nom-pour-la-table.md) | Le nom pour la table | acceptée |
| [0106](0106-copie-de-ruleset-par-monde.md) | Un ruleset personnel choisi pour un monde en devient une copie | accepté |
| [0107](0107-objet-equipable.md) | Un artéfact agit sur la fiche par un bloc « Objet équipable » | accepté |
| [0108](0108-plusieurs-fournisseurs-ia.md) | Plusieurs fournisseurs d'IA par compte, un seul qui sert | acceptée |
| [0109](0109-la-generation-du-monde-demarre.md) | La génération du monde démarre | acceptée |
| [0110](0110-acheter-vendre-echanger-en-solo.md) | Acheter, vendre, échanger en solo : le moteur règle, le PNJ réagit | acceptée le 25 novembre 2026 |
| [0111](0111-l-attitude-percue.md) | L'attitude perçue : ce qu'un PNJ laisse voir | accepté |
| [0112](0112-l-horloge-suit-l-histoire.md) | L'horloge suit l'histoire : le joueur écrit une durée, ou l'IA la propose dans une liste fermée | acceptée le 25 novembre 2026 |
| [0113](0113-le-detecteur-de-sens.md) | Faut-il un jet ? L'IA classe la phrase dans une liste fermée, le moteur fixe le DD | acceptée le 26 novembre 2026 |
| [0114](0114-notes-du-monde-d-office-et-ligne-du-tour.md) | Les notes du monde s'écrivent d'office, la ligne du tour dit ce qui a changé | acceptée le 26 novembre 2026 |
| [0115](0115-la-vie-du-monde-se-calcule.md) | La vie du monde se calcule : routines déterministes, événements à deux niveaux de détail, régime qui règle leur visibilité | acceptée le 26 novembre 2026 |
| [0116](0116-la-meteo-se-calcule.md) | La météo se calcule : climat du lieu, saison du calendrier, perçu selon qu'on est dedans ou dehors | proposée |
| [0117](0117-en-solo-l-ia-sait-ce-que-sait-le-mj.md) | En solo, l'IA sait ce que sait le MJ, à part de ce que sait le personnage | acceptée le 26 novembre 2026 |
| [0118](0118-la-fiche-allegee-des-pnj-et-les-indices.md) | Une fiche allégée pour chaque PNJ, dévoilée par indices | acceptée le 26 novembre 2026 |
| [0119](0119-les-regles-du-guerrier-jouables.md) | Les règles d'un guerrier de niveau 3 rendues jouables | accepté · Fil « Rendre jouables les 7 rè |
| [0120](0120-l-ecran-de-jeu-rail-volet-et-personnes.md) | L'écran de jeu : rail de jeu, volet de consultation, volet d'une personne | acceptée le 27 novembre 2026 |
| [0121](0121-le-moteur-ouvre-un-combat-en-solo.md) | En solo, le moteur ouvre le combat, choisit les camps et joue les PNJ | acceptée le 27 novembre 2026 |
| [0122](0122-ce-que-les-pnj-savent-du-personnage.md) | Ce que les PNJ savent du personnage | acceptée le 28 novembre 2026 |
| [0122](0122-le-moral-et-le-but-des-pnj-en-combat.md) | Le moral et le but des PNJ en combat | acceptée le 28 novembre 2026 |
| [0123](0123-le-sort-de-qui-tombe-et-la-fin-de-partie.md) | Le sort de qui tombe, et la fin de la partie solo | acceptée le 28 novembre 2026 |
| [0124](0124-la-fin-de-partie-et-la-suite-dans-le-meme-monde.md) | La fin de partie, et la suite dans le même monde | acceptée le 28 novembre 2026 : l'auteur  |
| [0125](0125-l-oracle-des-actions-libres.md) | L'oracle des actions libres : l'IA classe la probabilité, le serveur lance le d20 | acceptée le 28 novembre 2026 |
| [0126](0126-un-monde-a-soi-pour-chaque-partie.md) | Un monde à soi pour chaque partie solo | acceptée le 29 novembre 2026 : l'auteur  |
| [0127](0127-les-intrigues-sont-des-gabarits-distribues-par-le-moteur.md) | Les intrigues sont des gabarits distribués par le moteur | acceptée le 29 novembre 2026 : l'auteur  |
| [0128](0128-les-quetes-du-solo.md) | Les quêtes du solo : proposées par le récit, tranchées par le moteur | acceptée |
| [0129](0129-le-recit-lie-les-fiches-connues.md) | Le récit lie les fiches que la personne qui joue connaît déjà | acceptée |
| [0130](0130-la-releve-apres-la-mort.md) | La relève : quelqu'un reprend après la mort, dans le même monde | acceptée |
| [0131](0131-la-facade-des-centres-d-interet.md) | La façade des centres d'intérêt est choisie par le moteur et écrite dans le bloc | accepté |
| [0132](0132-un-plan-par-espace-tire-a-la-demande.md) | Un plan en mètres pour chaque espace, tiré à la demande | proposée |
| [0133](0133-le-rendu-hybride-des-cartes.md) | Le rendu hybride des cartes : la carte du monde dessinée, les plans d'espace dessinés avec repli sur un caractère | accepté |
| [0134](0134-consignes-chargees-a-la-demande.md) | Les consignes de Claude se chargent à la demande | acceptée |
| [0135](0135-le-monde-vit-pendant-l-absence.md) | Le monde vit pendant l'absence : des années entre la mort et la relève | acceptée |
| [0136](0136-la-reputation-par-rumeurs-de-ville.md) | La réputation par rumeurs de ville et de faction, tirées à la rencontre | acceptée |
| [0138](0138-le-temps-d-une-partie-se-choisit-au-depart.md) | Le temps d'une partie se choisit au départ : calendrier, date et âge du monde | acceptée |
| [0137](0137-un-moteur-d-histoire-a-couches.md) | Un moteur d'histoire à couches, pas à pas annuel : passé libre, présent tenu | acceptée |
| [0139](0139-le-voyage-entre-deux-lieux.md) | Le voyage entre deux lieux : une route qui avance jusqu'au soir ou à l'imprévu | acceptée |
| [0140](0140-la-sauvegarde-de-partie-en-un-fichier.md) | La sauvegarde de partie en un fichier : la même app en local, la plus récente gagne | acceptée |
| [0141](0141-le-wiki-de-la-table-hors-ligne.md) | Le wiki de la table hors ligne : comparer bloc par bloc, arbitrer les vrais conflits | acceptée sur le principe |
| [0142](0142-l-app-s-installe-sur-le-poste-du-mj.md) | L'app s'installe sur le poste du MJ ; en ligne, la base et le portail des joueurs | acceptée |
| [0143](0143-la-dimension-des-embeddings.md) | La dimension des embeddings : 1024, bge-m3 en local, un modèle par monde | acceptée |
| [0144](0144-les-inconnus-de-la-scene.md) | Les inconnus de la scène : un titre vu, le vrai nom secret jusqu'au récit (figurants et fiches du wiki) | acceptée |
| [0145](0145-le-lexique-tranche-avant-le-classement.md) | Le lexique tranche d'abord ; le modèle ne classe que les phrases ambiguës, sans réflexion | acceptée |
| [0146](0146-le-resultat-du-tour-avant-le-recit.md) | Le résultat du tour avant le récit : une requête, deux temps (le tour, puis le récit) | acceptée |
| [0147](0147-le-dd-vient-de-la-chose-et-de-la-scene.md) | Le DD d'un jet vient de la chose visée (cachette, serrure, mur, porte), puis des conditions de la scène | acceptée |
| [0148](0148-le-moteur-prepare-l-ia-raconte.md) | Le moteur prépare, l'IA raconte : une IA conteuse en texte simple, à trois crans selon la machine | acceptée |
| [0149](0149-la-nature-en-reserves-par-contree.md) | La nature en réserves par contrée, sur les treize biomes ; l'espèce naît à la découverte | acceptée |
| [0150](0150-les-prix-suivent-la-rarete-des-denrees.md) | Les prix suivent la rareté des denrées, par familles ; les États peuvent les régler | acceptée |
| [0151](0151-le-tour-solo-en-plusieurs-gestes.md) | Le tour du personnage solo, en combat, est une suite de gestes, payés sur le budget de la table | proposée |
| [0152](0152-un-seul-vocabulaire-d-effets.md) | Un seul vocabulaire d'effets : celui des aptitudes, étendu ; le sort garde son bloc `effects` en version 2 ; relecture des blocs par version | acceptée |
| [0153](0153-la-fiche-de-don-et-ses-prerequis.md) | La fiche de don : un bloc d'identité `feat`, des prérequis en conditions (`prerequisites` v2), la hausse de caractéristique en brique de `choices` | proposée |
| [0154](0154-reagir-a-un-evenement.md) | Réagir à un événement hors jet, tomber à 0 PV, recharger à l'Initiative : un déclencheur `event`, des opérations fermées, la chute décidée une seule fois | proposée |
| [0155](0155-la-sous-classe-cite-ses-aptitudes.md) | La sous-classe cite ses aptitudes (fiches `feature`) ; sorts toujours préparés (`granted_spells`) et colonne propre en blocs | proposée |
| [0156](0156-le-lignage-est-une-fiche.md) | Le lignage est une fiche sous son espèce (`lineage_of`) ; taille (`size`) et vision dans le noir lues par le moteur | proposée |
| [0157](0157-l-objet-qui-lance-un-sort.md) | L'objet qui lance un sort : une activation `cast_spell` (niveau, DD et attaque en formules, sort inscrit `@inscribed`), l'harmonisation lisible (`attunement_by`), l'objet qui reçoit une base ou un sort (`receives`, `magic`, `spell`) | proposée |
| [0158](0158-le-modificateur-porte-sa-situation.md) | Le modificateur porte sa situation : une condition `if` du vocabulaire de `zCondition` (sauvegarde contre une source, avantage selon la situation), lue au jet, un fait inconnu est faux | proposée |
| [0159](0159-la-marque-et-le-jeton-sans-limite.md) | La marque est un effet qui dure posé avec sa source (`target_bears_effect`, `bears_effect`) ; filtre de cible commun (`zTargetFilter`) ; jeton sans limite et effet qui change de porteur (`transfer_effect`) | proposée |
| [0160](0160-la-fiche-de-creature.md) | La fiche de créature : `stat_block` v2 aux vitesses typées, l'action qui se joue (`id`, `play`), les actions bonus et réactions par leur coût, la traduction qui ne change que les mots, la fiche PNJ allégée comme vue | proposée |
| [0161](0161-entreprendre-une-action-est-un-evenement.md) | Entreprendre une action est un événement : `action_taken`, émis quand le compte du tour paie une action, une action Bonus ou une Réaction (Fusion avec l'ombre) | proposée |
| [0162](0162-la-zone-qui-dure.md) | La zone qui dure est une brique de l'effet qui dure (`zone`, ancrée sur le porteur ou l'objet du sort), comme l'effet de chaque tour (`periodic`) ; figées à la pose avec les nombres de la source | proposée |
| [0163](0163-le-chatiment-dans-la-fenetre-des-degats.md) | Le Châtiment dans la fenêtre des dégâts : `add_damage` doublé au critique et `extra_vs` selon le type de la cible, réaction qui coûte l'action Bonus ; l'immunité à un état portée par une aura | proposée |
| [0164](0164-la-forme-sauvage-porte-une-fiche-de-bete.md) | La Forme sauvage est un effet qui porte une fiche de bête : `form` sur l'effet, profil relu à chaque contexte (couche 7, `set` et `min`), attaques de la bête en armes de forme, fin vérifiée à la bascule de tour | proposée |
| [0165](0165-train-de-vie-gages-et-sorts-payants.md) | Train de vie, personnes à gages et sorts payants : chiffres dans `data/srd`, dû réglé toutes les sept nuits sans dette, gages payés chaque minuit, sorts vendus selon village, bourgade ou ville ; le geste par la phrase | proposée |
| [0166](0166-creatures-legendaires-et-degats-subis.md) | Les créatures légendaires : budget, verrous et Résistances dans `resources_used`, Résistance décidée dans `resolveEffect` ; la marque `subi:<type>` des dégâts subis (F5) lue par la Régénération | acceptée |
| [0167](0167-les-obstacles-du-plan-de-combat.md) | Les obstacles du plan de combat : `combats.obstacles` (cases de 1,50 m : mur, abri important, abri partiel, terrain difficile), validés par Zod, RLS de `combats` ; l'abri se recalcule à chaque attaque | proposée |
| [0168](0168-une-seule-reponse-a-une-offre.md) | Une seule réponse à une offre de réaction : `apply_engine_change` écrit le compte de tour seulement si la ligne porte encore la clé de l'offre (`expect_once`), prise avant tout jet, par le MJ comme par une joueuse | proposée |
| [0169](0169-reserve-de-soins-et-soins-renforces.md) | Réserve de soins partagée (`heal.pool`, `up_to_half`, filtre `bloodied`) et soins renforcés par la fiche (`heal.slot_bonus`, `self_on_others`, `max_dice`) ; l'Intervention divine vérifiée par le noyau et payée au lancer | proposée |
| [0170](0170-la-frappe-a-mains-nues-du-moine-est-une-arme.md) | La frappe à mains nues du moine est une arme de `armeDuPersonnage` (dé d'Arts martiaux sur la fiche, propriété `martial-arts` lue comme Finesse) ; le Déluge compté dans `turn_usage.once` ; les déclencheurs de fin de tour du personnage | proposée |
| [0171](0171-engloutir-et-se-fractionner.md) | Engloutir et se fractionner : lus dans le texte, marques `englouti_par:<ligne>` (abri total), `entrave_par_prise`, `taille:<taille>` ; la division ajoute une ligne de la même fiche, à la même initiative | proposée |
| [0172](0172-le-mur-est-une-zone-qui-dure.md) | Le mur est une zone qui dure (brique `wall` : ligne ou anneau, passage, vue, côté actif ; `hits[].where`), centrée sur son objet de sort et posée par deux touches ; le Silence donne `silenced` et Assourdi là où l'on se tient | proposée |
| [0173](0173-l-influence-classee-par-le-moteur.md) | L'Influence classée par le moteur : demande en liste fermée × attitude × but et état de combat (accordée, refusée ou test DD 15/Int, avantage/désavantage) ; effets simultanés : préférence posée d'avance par personnage (soins, dégâts, arrivée), soins d'abord par défaut | proposée |
| [0174](0174-l-objet-jete-ou-pose.md) | L'objet jeté ou posé est une activation de sa fiche (coût `consume_item` de lui-même), jouable tant qu'il est dans le sac ; marques `immobilise` et `pris-au-piege` ; `item_properties.damage` et `save` retirés, anciennes fiches relues | proposée |
| [0175](0175-le-lien-cavalier-monture.md) | Le lien cavalier-monture dans les états des lignes (`en_selle_sur`, `monture_de`), la monture contrôlée sans tour ; sous l'eau par marque `sous_l_eau` ou au contact du personnage plongé ; l'abri sans plan par les éléments de la pièce | acceptée |
| [0176](0176-la-mort-datee.md) | La mort datée par la base (déclencheurs `stamp_runtime_death`, `stamp_participant_zero_hp` : round du combat, heure de la scène) ; le malus du retour gardé en nombre, ses modificateurs déduits ; `engine_raise_dead` au nom d'une joueuse | proposée |
| [0177](0177-finir-son-tour-depuis-son-telephone.md) | Finir son tour depuis son téléphone : `end_own_turn` dépose une demande sur `combats.turn_end_request`, l'écran du MJ la passe par sa propre bascule ; réglage `player_can_end_turn` | proposée |
| [0178](0178-le-piege-qui-joue-au-pas.md) | Le piège du plan joue au pas, au nom de la personne qui bouge son jeton : `engine_read_combat_traps` et `engine_spring_trap`, demandes signées ; le moteur décide en TypeScript, la base n'applique que le piège déjà posé sur ce combat | acceptée |
| [0179](0179-une-grammaire-pour-les-mecaniques.md) | Une grammaire pour les mécaniques : sept formes d'interface (demande, rangée d'action, geste sur le plan, capsule du tour, option au jet, pastille sur la créature, outil du MJ), la brique choisit la forme, des esquisses seulement quand aucune ne convient ; convergence de l'existant après les règles jouables | acceptée |
| [0180](0180-infliger-et-imposer-sont-des-evenements.md) | Infliger des dégâts (`damage_dealt`, enfin produit) et imposer une sauvegarde (`forced_save`, nouveau) sont des événements, émis à l'application des effets et au sort à sauvegarde (Voile psychique) | proposée |
| [0181](0181-un-editeur-de-fiche-une-route.md) | Un éditeur de fiche unique (coquille + registre d'éditeurs de bloc), une route `PUT /api/worlds/[slug]/rules/sheet` validée par le schéma de chaque bloc, une surcharge par bloc changé pour une fiche héritée (`planDeSurcharge`) ; chaque famille branchée perd son ancien formulaire | acceptée |
| [0182](0182-les-flux-restent-des-agregats-le-jeu-revient-par-des-faits.md) | Les flux restent des agrégats par lien et par année, matérialisés près du personnage (trois tiroirs : recalculé, gardé, matérialisé) ; le jeu revient dans la simulation par une liste fermée de faits qui pèsent, appliqués au pas annuel suivant ; une seule source par mesure entre l'histoire et le régime d'une ville | proposée |
| [0183](0183-la-conversation-par-sujets.md) | La conversation par sujets : sujets déduits (cercles de savoir du PNJ × noms connus du personnage), trois couches par sujet, quatre issues fermées (dit vrai, refuse, ment, ne sait pas) d'après l'attitude ressentie, l'hésitation jouée par l'Influence, réplique par gabarit, phrase tapée lue par le lexique ; un seul chemin aux quatre crans ; aucune table nouvelle | proposée |
| [0184](0184-le-tort-relie-deux-histoires.md) | Le tort relie deux histoires : un fait daté écrit par le moteur seul (nature, victime, auteur, qui le sait, cause), gardé dans un bloc `wrongs` de la ville, sans migration ; sept réponses fermées d'après la psyché, la riposte ne dépasse pas le tort ; un acte du personnage est une conséquence, hors du réglage de destinée ; cinq freins d'amortissement ; familles calculées à graine fixe, menaces dans un module voisin | acceptée |
| [0185](0185-les-prix-d-ici-pour-qui-ne-voit-pas-la-carte.md) | Les prix d'ici pour qui ne voit pas la carte du monde : calculés dans `publicShare.ts` avec la clé service, après relecture du lieu sous la RLS de la personne ; seules les offres sortent, jamais la carte ni la raison d'un écart |
| [0186](0186-le-negoce-souvenirs-dates-et-ventes-recentes.md) | Le négoce : un bloc `known_prices` par ville garde des souvenirs datés (vus ou entendus), la scène garde les ventes récentes et le marchandage du jour, aucun prix n'est stocké ; une rumeur se tait plutôt que de parler d'un monde qui a changé | acceptée |
| [0187](0187-le-poste-n-a-aucun-secret.md) | Le poste n'a aucun secret : clés d'IA dans un fichier chiffré avec une clé propre à la machine, signatures du moteur demandées au portail (qui ne signe que pour qui administre le monde), comptes et partages renvoyés au portail | acceptée |
| [0190](0190-l-option-au-jet.md) | L'option au jet : le bloc `roll_options` d'une fiche dit à quel jet une règle propose quelque chose et ce que cocher demande, un geste du moteur (liste fermée) ou une activation de la même fiche ; le serveur revérifie tout ; aucun nom de classe dans l'interface, aucune migration, un réimport | acceptée |
| [0188](0188-l-installateur.md) | L'installateur : electron-builder dans `poste/`, le serveur de l'app dans un processus fils d'Electron avec un environnement fermé, l'âge de la base lu par des témoins (dernières tables et colonnes) sans migration, `cle-machine` confiée à Windows, la clé publique de la base dans le dépôt | acceptée |
| [0189](0189-les-mises-a-jour-du-poste.md) | Les mises à jour du poste : electron-updater, une étiquette `vX.Y.Z` sur `master` construit, essaie et publie dans les Releases ; l'app propose après l'ouverture, par une fenêtre du système, vérifie la somme SHA-512, installe au redémarrage ou à la fermeture | acceptée |
| [0191](0191-le-generateur-de-cartes-dans-un-cadre-isole.md) | Le générateur de cartes d'Azgaar embarqué (copie figée MIT dans `public/azgaar/`), dans un cadre sans l'identité de l'app et sans réseau ; l'export passe par `postMessage` et se relit comme un fichier importé |
| [0192](0192-la-place-pas-l-ecran.md) | Un écran se range selon la place qu'il a (`@container`, `useZoneEtroite`), pas selon la largeur de l'écran ; toute zone qui défile porte `.zone-defilante`, qui ne coupe pas les contours et écarte l'ascenseur |
| [0193](0193-les-pouvoirs-d-une-creature-convoquee.md) | Les pouvoirs d'une créature convoquée : `passive` sur un trait (des effets qui durent posés sur sa ligne à la convocation), deux moments de zone (`touched`, `vanish`), `riders` et `riposte` sur une action ; aucune migration, un réimport des fiches | acceptée |
| [0194](0194-partager-le-wiki-d-un-monde-a-regles-personnelles.md) | Le wiki d'un monde à règles personnelles peut être partagé (`public_only`), sans aucune carte de règle ; la barrière est `resolveRuleRefPreviews` | acceptée |
| [0195](0195-le-numero-visible-du-superadmin.md) | Le numéro d'un compte (`Nom#0000`) est visible du superadmin dans l'Administration, recherche comprise | acceptée — amende l'ADR 0032 |
| [0196](0196-le-contenu-fourni-des-generateurs.md) | Le contenu des générateurs de MJ est fourni par le code (`src/core/generators/contenu`) ; ce que le MJ écrit l'emporte, et « Éditer les tables » copie dans le monde celles qu'il ouvre | acceptée |
| [0197](0197-chaque-fusion-publie-une-version.md) | Chaque fusion sur `master` qui change l'app publie une version de l'app installée, numérotée d'après la dernière étiquette, si la base en ligne a ses migrations | acceptée — amende l'ADR 0189 |
| [0198](0198-la-plume-du-moteur.md) | La plume du moteur : romancer, c'est déduire (un détail sensible a une cause dans l'état du jeu) ; huit briques pures dans `src/core/plume/`, le fait devient une donnée, l'accord quand le genre est connu, les voix sur les répliques seulement, aucune dépendance nouvelle | proposée — prolonge l'ADR 0148 |
| [0199](0199-les-valeurs-et-les-coutumes.md) | Les valeurs et les coutumes : vingt-huit valeurs par ville (les dix d'aujourd'hui à leur rang), seules gardées ; jugements à sept crans, formes culturelles et portraits déduits ; extension de la couche `moeurs` ; `specs/societes.md` et son glossaire | proposée — prolonge V4-35 et V4-49 |
| [0200](0200-le-regime-en-axes-et-la-contestation.md) | Le régime est dix axes fermés (huit gardés par État), déplacés par des faits du journal ; une loi déclare ses effets par groupe, sourcés ou « choix maison » ; contestation en sept degrés d'après Epstein ; forme de société lue, jamais tirée | proposée — prolonge l'ADR 0199, amende V4-87 |
| [0201](0201-les-pactes-et-les-corps.md) | Deux objets gardés pour ce qui dépasse un État : le pacte (quinze genres, né d'une condition, fini par une cause) et le corps (un groupe sans État) ; l'approvisionnement est un pacte qui porte une route | proposée — prolonge l'ADR 0200 |
| [0202](0202-la-parente-deduite.md) | La parenté d'une ville : douze axes fermés déduits des valeurs, jamais stockés, qui précisent les usages de V4-49 ; la loi peut les contredire ; le foyer calculé les lit | proposée — prolonge les ADR 0199 et 0200 |
| [0203](0203-le-regime-de-travail-deduit.md) | Le régime de travail par secteur (cinq), déduit : qui possède, le lien, qui fixe le prix, qui peut exercer ; les portes du secours ; le moteur répartit sans juger | proposée — prolonge les ADR 0200 et 0202 |
| [0204](0204-une-regle-pour-tout-interdit.md) | L'envers de la loi : une fonction déduite pour treize genres d'interdit (ce qui reste, cinq degrés de l'ombre, refuges, confiance) ; les morceaux existants en deviennent des cas | proposée — prolonge les ADR 0199 et 0200 |
| [0205](0205-l-impot-la-depense-et-la-levee.md) | L'impôt (assiette, forme, percepteur), huit postes de dépense et la levée (huit façons) déduits du régime gardé ; les comptes existants ne changent pas en réglage simple | proposée — prolonge les ADR 0200 et 0203 |
| [0206](0206-le-savoir-reste-une-trace.md) | Le savoir reste une trace : seize savoirs fermés (cinq nouveaux), ce qu'ils exigent, qui les tient, neuf porteurs, une perte avec sa cause ; pas d'arbre de techniques | proposée — prolonge les ADR 0199 et 0203 |
| [0207](0207-les-voix-et-les-versions.md) | La parole : sept voix tenues par des groupes, un régime de la parole déduit, cinq biais ; la version est une vue calculée et le fait vrai reste seul au journal | proposée — prolonge les ADR 0200 et 0204 |
| [0208](0208-le-facteur-des-services-et-le-toit.md) | Les services suivent la ville : un facteur borné (0,6 à 2), un gage du jour unique, le rapport de vie, sept toits déduits, une récompense plafonnée par la bourse de qui l'offre | proposée — prolonge les ADR 0186 et 0203 |
| [0209](0209-la-guilde-d-aventure-nait-de-la-prime.md) | La guilde d'aventure naît de la prime : une institution de ville, un genre de corps, un statut déduit du régime, un rang déduit des quêtes réussies, un tableau calculé sur les faits du monde ; réglage `guilde` à cinq crans | proposée — prolonge les ADR 0201 et 0208 |
| [0210](0210-un-donjon-est-un-lieu-d-aventure-qui-descend.md) | Un donjon est un lieu d'aventure qui descend : profondeur déduite, niveaux tirés à l'entrée (seuls les écarts gardés), huit mécanismes d'énigme vérifiés par le moteur, six réglages de monde | proposée — prolonge l'ADR 0130 |
| [0211](0211-le-fil-de-vie-est-rejoue.md) | Le fil de vie est rejoué à graine fixe depuis la condition d'aujourd'hui, un pas par saison ; seul ce qui a été dit est épinglé au journal ; aucune migration ; réglage `vies` | proposée — prolonge l'ADR 0182 |
| [0212](0212-les-personnes-qui-pesent-sont-des-sieges.md) | Les personnes qui pèsent sont les titulaires de huit sièges, déduits d'une graine et d'un rang ; un service et non une couche ; huit décisions penchent (facteur 0,5 à 2, symétrique), le reste reçoit un mobile après coup | acceptée le 31 décembre 2026 ; codée par V4-362 et V4-268 |
| [0213](0213-une-fonction-un-calcul.md) | Une fonction, un calcul : neuf fonctions fermées tenues de la même façon par le personnage et par un PNJ, un pas à la saison, déléguer, un seul écran de gouvernement, les bastions comme habillage | proposée — prolonge les ADR 0200, 0203, 0208, 0209, 0212 |
| [0214](0214-le-present-d-un-monde-genere-sort-de-l-histoire.md) | Pour une carte générée, la convergence ne tourne plus : la carte garde la géographie, l'histoire écrit le présent ; sept invariants au banc et un garde-fou du pire monde | acceptée le 31 décembre — amende l'ADR 0137 pour les cartes générées |
| [0215](0215-le-monde-range-par-rythme.md) | Le monde généré rangé par rythme d'écriture : la carte (année), ses pages (à la naissance d'une page), sa saison (présent et instantané) ; lu rassemblé, converti à la première écriture | acceptée — prolonge les ADR 0109 et 0133 |
| [0216](0216-les-langues-a-trois-crans.md) | Le réglage `langues` a trois crans (`simple`, `rules` comme dans D&D 2024, `peoples` nées du monde) ; au dernier, une couche de l'histoire sépare la langue du peuple : parts par ville, force déduite, naissance et mort |
| [0217](0217-la-mise-a-jour-dans-l-ecran-de-demarrage.md) | L'app installée se met à jour dans son écran de démarrage, avant d'ouvrir et sans question, avec « Jouer sans attendre » ; Next n'y charge plus toutes les pages au démarrage | acceptée — amende l'ADR 0189 |
| [0218](0218-l-objet-assemble.md) | L'objet assemblé : une recette sur la ligne du sac (base, matière, facture, propriétés d'un fonds fermé, provenance), une rareté calculée et jamais gardée, un niveau d'objet qui vient de qui l'a fait | acceptée le 31 décembre (V4-400) — prolonge l'ADR 0157 |
| [0219](0219-les-regles-disent-ce-que-le-monde-simule.md) | Le jeu de règles dit ce qu'il apporte, le monde simule le reste : des domaines, une source chacun (« les règles » ou « le monde »), un profil qui pose les défauts ; le début de partie suit l'ordre des dépendances | acceptée le 31 décembre (V4-414) — prolonge les ADR 0106, 0138 et 0216 |
| [0220](0220-l-ecran-titre-pendant-l-installation.md) | Pendant que l'installateur remplace l'app, un petit programme Windows compilé à la construction garde l'écran-titre visible, avec la barre qui bouge | acceptée — complète l'ADR 0217 |
| [0221](0221-les-regles-sans-classes.md) | Les règles sans classes : on garde des heures de pratique et jamais un niveau, les aptitudes se rattachent à une compétence, un sort composé devient une charge du vocabulaire commun, deux puits de magie ; les listes sont des données du ruleset | acceptée le 31 décembre (V5-19) — prolonge les ADR 0152 et 0219 |
| [0222](0222-cinq-paliers-une-regle.md) | Cinq paliers (Monde, Contrée, Ville, Lieu, Pièce), une règle : tiré à la demande à graine fixe, bords raccordés par une identité partagée, une page fixe sa place, seules les retouches gardées (bloc `map_edits`, ancrées à un endroit, version de tirage, orphelines montrées au MJ) ; un niveau de donjon est un Lieu ; rien de watabou ni de `maphub` n'est embarqué | proposée |
| [0223](0223-les-heures-de-pratique-dans-l-etat-de-jeu.md) | Les heures de pratique d'une entité sans classe vivent dans l'état de jeu (`state.practice`), à côté de l'expérience, sans table ni migration ; une technique cite l'aptitude et le niveau de classe que ses formules lisent ; les six caractéristiques restent l'ombre des quatre compétences de fond | acceptée le 31 décembre (V5-20) — précise l'ADR 0221 |
| [0224](0224-pages-legeres-au-premier-affichage.md) | Libellés en fichier gardé par le navigateur, préchargement au survol seulement, chargement à la demande de ce qui ne s'ouvre que sur un geste | acceptée |
| [0225](0225-des-fronts-poses-sur-la-carte.md) | Des fronts qui glissent sur le monde : la position d'une ville sous eux est un fait de la carte, facultatif ; son absence garde l'ancien ciel ; cols et gués fermés sont des lectures | acceptée |
| [0226](0226-la-vie-d-un-pnj-dans-sa-fiche.md) | Sans classes, la vie d'un PNJ (âge, heures, dons, métier) est le champ `life` de sa fiche allégée ; tous ses chiffres en sont recalculés par une seule fonction à chaque écriture | acceptée |
| [0227](0227-la-terre-decide-les-routes-naissent.md) | Dans un monde généré, une capacité d'accueil par cellule (croisement de champs) dit la taille des villes, et les routes naissent de l'usage sur des liens possibles entre pays voisins ; ce que la simulation sait de la carte lui est résumé une fois dans le monde abstrait ; les emplacements de villes sont tirés de la terre par nous (option B) ; une carte importée garde ses villes et ses routes | acceptée le 1er janvier 2027 (V5-16) |
| [0228](0228-les-creatures-uniques-vivent-dans-le-code.md) | Les tables des créatures uniques vivent dans le code, pas dans le ruleset : chaque pièce est liée à une brique jouée, vérifiée sur mille graines ; leur page et leur mort sont dans la scène | acceptée |
| [0229](0229-les-recettes-ont-leur-propre-couche.md) | Les sorts que l'histoire trouve ont leur propre couche (tous les dix ans, catalogue recopié dans le monde), à part des huit traces d'une ville | acceptée |
| [0230](0230-une-catastrophe-entre-dans-les-faits.md) | Une catastrophe lancée par le personnage est un fait de la simulation (ADR 0182 complétée) : sa force est la part des morts ; la scène la garde jusqu'au pas annuel | acceptée |
| [0231](0231-la-rue-est-un-lieu-de-la-ville.md) | La rue est un type de lieu (`street`) : la scène y porte la ville comme dans une taverne, et tous les services y répondent ; le moteur n'y tire personne | acceptée |
| [0232](0232-une-base-installee-avec-l-app.md) | Jouer sans connexion : un Postgres réduit et PostgREST dans l'installateur, sans Docker ni dépendance npm ; un aiguilleur qui n'écoute que la machine, un secret gardé par Windows ; éteint jusqu'à V5-72 | acceptée |
| [0233](0233-partir-de-rien.md) | Dans un monde généré, les peuples naissent à des berceaux choisis sur nos emplacements, un peuplement d'avant la chronique remplit le monde de départ, et ni État ni foi organisée ne vient de la carte ; une carte importée garde sa société | acceptée le 1er janvier 2027 |
| [0234](0234-l-identite-sur-la-base-du-poste.md) | Sur la base du poste, le même identifiant de compte qu'en ligne, sans mot de passe ; un petit service de comptes à nous, et le moteur signe sur place | acceptée |
| [0235](0235-les-fichiers-du-poste-dans-un-dossier.md) | Les images du poste dans un dossier : l'aiguilleur répond comme le stockage de Supabase, et les droits restent ceux de `storage.objects` | acceptée |
| [0236](0236-les-regles-officielles-dans-un-seul-fichier.md) | Les règles officielles du poste : le résultat de l'import dans un fichier, posé d'un bloc quand il change | acceptée |
| [0237](0237-la-base-du-poste-se-met-a-niveau-seule.md) | La base du poste reçoit les migrations à l'ouverture, chacune dans sa transaction ; une copie des fichiers avant, remise si l'une échoue | acceptée |
| [0238](0238-deux-origines-une-app.md) | Deux bases dans une app : une adresse par base (`127.0.0.1` pour la table, `solo.localhost` pour la machine), et l'hôte demandé décide seul | acceptée |
| [0239](0239-copier-ses-regles-en-sens-unique.md) | Copier ses règles de la table vers la machine : sens unique, seulement les siennes, d'après un registre d'empreintes qui épargne ce qu'on a retouché ici | acceptée |
| [0240](0240-descendre-une-partie-par-la-sauvegarde.md) | Descendre une partie solo sur la machine : la sauvegarde voyage toute seule, une partie à la fois d'un seul tenant, puis ses images ; celle en ligne reste, marquée | acceptée |
| [0241](0241-la-partie-la-plus-recente-remplace-l-autre.md) | Entre la table et la machine, la partie solo la plus récente remplace l'autre, seule ; deux versions divergentes demandent ; les trois dernières versions remplacées restent en fichiers | acceptée |
| [0242](0242-les-images-du-monde.md) | Les images du monde : OpenVINO GenAI chargé par l'app installée dans un processus à elle, modèle téléchargé à part et remplaçable, consigne écrite par le moteur, une colonne `assets.generated` | proposée |
| [0243](0243-le-wiki-hors-ligne-un-registre-et-cinq-pas.md) | Le wiki de la table hors ligne, en détail : le repère dans un fichier de la machine, la table fait foi et numérote, un retour en cinq pas par les services existants, sans migration ; resserre le point 6 de l'ADR 0141 | acceptée |

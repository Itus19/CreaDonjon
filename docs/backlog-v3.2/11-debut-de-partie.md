# Backlog V3.2 — 11. Le début d'une partie solo

Retour de l'auteur (28 novembre) : « créer vraiment un début de partie, quand on appuie sur le jeu solo pour la première fois », avec un écran de paramétrage (contenus matures, graine du monde, import de carte), et un monde propre à chaque partie.

## Ce qui se passe aujourd'hui (vérifié dans le code le 28 novembre)

1. Accueil, « Nouveau monde », « Jouer en solo » : c'est le formulaire de création d'un monde de table (`CreateWorldForm` avec `modeInitial="solo"`), un nom et un système de règles. Rien d'autre.
2. `createWorldAction` (`app/actions.ts`) crée le monde et sa campagne unique (`createWorldWithCampaign`), puis **redirige vers l'assistant de création de personnage de l'écran MJ** (`/m/[monde]/mj/creation-personnage`). L'auteur avait raison.
3. Cet assistant crée la fiche **sans la réclamer** (`CharacterCreatorWizard`, `campaignId={null}`). Ouvrir le solo affiche alors « Aucun personnage à jouer : réclame une fiche depuis l'onglet Personnage ». Il faut un détour pour jouer.
4. Le **questionnaire de psyché à la Ultima IV n'existe pas** : V3.2-36 est écrit (`07-vie-du-monde.md`), rien n'est codé (aucune trace dans `src/`).
5. Les réglages de récit existent, mais seulement dans les réglages de la campagne, une fois la partie lancée : la personne du récit, le registre, les scènes intimes (`recit` dans `table_settings`, V3.2-5), l'affichage du DD et de l'issue (`solo_show_outcome`, V3.2-20).
6. Il n'y a pas de graine de monde : les tirages partent de `deriveSeed(0, …)` (`npcSheet.ts`, `sceneSketches.ts`, `sceneWeather.ts`) ou de la graine d'une ville. Deux parties tirent donc les mêmes gens.
7. Une carte Azgaar se lit en monde abstrait (G-7a, `src/core/worldgen/azgaar/`, fusionné). L'import en monde neuf depuis l'accueil (G-7b, PR #42) n'est pas fusionné.
8. Plusieurs parties peuvent partager un monde. Dupliquer un monde existe (`duplicateWorld`, V3-F3, ADR 0058), mais rien ne le fait à la création d'une partie.

## Ordre recommandé

V3.2-88 (réclamer la fiche : c'est le détour d'aujourd'hui, et c'est petit) et V3.2-104 (la description du personnage), puis V3.2-89 (un monde par partie, ADR), puis V3.2-90 (la graine), V3.2-91 (l'écran de nouvelle partie), V3.2-92 (la carte), puis V3.2-93 (le parcours complet et la scène d'ouverture). Le questionnaire V3.2-36 se branche dans le parcours dès qu'il existe ; il ne bloque rien.

---

### ☑ V3.2-88 — En solo, le personnage créé est le personnage joué · `S` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 28 novembre**

- Aujourd'hui, la création d'un monde solo envoie vers l'assistant de l'écran MJ, qui crée une fiche non réclamée (voir ci-dessus, point 3).
- En solo, l'assistant s'ouvre dans l'espace joueur (`/joueur/nouveau-personnage`, qui réclame déjà par `claim_campaign_character`, V3.1-100) plutôt que dans l'écran MJ, et sa dernière étape mène au solo.

**Critères d'acceptation**
- [ ] Créer un monde solo, créer le personnage, et arriver sur l'écran solo avec ce personnage, sans passer par l'onglet Personnage.
- [ ] Le monde de table garde son parcours actuel.

**Sous-tâches Haiku** : libellés.

### ☑ V3.2-104 — Le personnage se décrit à la création, et l'IA le lit · `S` · sans modèle IA · Modèle conseillé : Sonnet (le contexte de l'IA relu par Opus) — **codé le 28 novembre**

- Retour de l'auteur (28 novembre) : la personne qui joue écrit elle-même la description de son personnage pendant la création, dans le bloc Texte de sa fiche. C'est là que l'IA trouve son apparence pour raconter.
- Aujourd'hui, l'assistant n'a pas d'étape de description, et la narration ne reçoit du personnage joué que son nom et ses pronoms (`turnContext.ts`, « Le personnage joué, que la narration tutoie »).
- **L'assistant** gagne une étape « Description », après Identité : un champ de texte qui devient le bloc Texte de la fiche, avec des pistes en gris (allure, visage, vêtements, signes distinctifs, ce qu'on remarque en premier). Un paragraphe peut s'y marquer « Dissimulé · DD » comme ailleurs (V3.2-81). L'étape est obligatoire en solo : une phrase suffit.
- **La narration** reçoit la description du personnage joué, coupée comme celle d'un PNJ (`firstParagraphByEntity`, même longueur maximale). Les paragraphes dissimulés y vont aussi, puisque l'IA sait ce que sait le MJ (ADR 0117), avec la consigne qu'aucun PNJ ne les remarque tant qu'il ne les a pas découverts (`npc_knowledge`, V3.2-80).
- Une fiche déjà créée sans description garde son bloc vide ; la fiche le signale (« Décris ton personnage ») sans bloquer la partie.

**Critères d'acceptation**
- [ ] Créer un personnage en solo demande une description ; elle apparaît dans le bloc Texte de la fiche.
- [ ] Test du contexte de tour : la description du personnage joué y figure, et un paragraphe dissimulé y porte la consigne de discrétion.
- [ ] Planche du catalogue de l'assistant mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.

### ☑ V3.2-89 — Un monde à soi pour chaque partie solo · `M` · sans modèle IA · Modèle conseillé : Opus

- Décision de l'auteur (26 novembre) : chaque partie a son monde et son wiki. Ce qu'une partie découvre, tue ou invente ne touche jamais une autre partie.
- Une nouvelle partie part d'un **monde source** : un monde vierge, un monde de l'auteur (Anteau, par exemple), ou une carte importée (V3.2-92). Le monde source est **copié** (`duplicateWorld`, ADR 0058), jamais joué en place.
- La copie garde la trace de sa source, comme la copie d'un ruleset (ADR 0106), sans propagation : un changement du monde source ne descend pas dans une partie en cours.
- Débloque les suites de l'écran de fin marquées « Bientôt » (V3.2-78, points 4 à 6) : un nouveau personnage dans le même monde, un héritier ou une héritière, reprendre un compagnon. Ce ticket ne les code pas : il rend leur périmètre sûr.

**À trancher avant de coder (ADR 0126)** : ce que la copie emporte (wiki entier, ou wiki sans les fiches de PJ et sans le journal), son coût sur le plan gratuit (`docs/QUOTAS.md` : une copie d'un gros monde à chaque partie remplit les 500 Mo de la base), et si une partie finie peut se supprimer pour faire de la place.

**Critères d'acceptation**
- [x] ADR 0126 écrit et accepté par l'auteur.
- [x] Deux parties lancées depuis le même monde source : un PNJ tué dans l'une vit toujours dans l'autre.
- [x] La taille d'une copie d'Anteau est mesurée et notée dans `docs/QUOTAS.md`.

### ☑ V3.2-90 — La graine du monde · `S` · sans modèle IA · Modèle conseillé : Opus

- Une graine par partie, tirée au hasard à la création ou saisie par la personne qui joue. Elle remplace le `0` de `deriveSeed(0, …)` partout où une personne, une esquisse ou la météo se tire (point 6 ci-dessus).
- Même graine et même monde source : mêmes gens, mêmes caractères, même météo au départ. Une autre graine : un autre monde vivant sur la même carte.
- La graine se lit (et se copie) dans les réglages de la partie ; elle ne se change plus une fois la partie commencée, sinon les PNJ déjà rencontrés changeraient de fiche.
- **Où la ranger** : `table_settings` de la campagne (aucune migration, lu par `parseTableSettings`) ou une colonne de `worlds`. Recommandation : `table_settings`, puisqu'avec V3.2-89 une partie et un monde vont ensemble. Si l'auteur préfère une colonne, c'est une migration, à valider.

**Critères d'acceptation**
- [x] Tests du noyau : deux graines différentes donnent deux occupants différents pour la même auberge ; la même graine donne le même occupant.
- [x] Une partie existante sans graine garde exactement ses PNJ (graine absente lue comme `0`).

### ☑ V3.2-91 — L'écran « Nouvelle partie » · `M` · sans modèle IA · Modèle conseillé : Sonnet (après le plan d'Opus) — **codé le 28 novembre**, reste la vérification avec la carte Anteau

- Remplace le formulaire « nom et règles » du chemin « Jouer en solo ». Un seul écran, en sections repliables, avec des valeurs par défaut qui permettent de lancer en un clic.
- **Le monde** : nom de la partie ; monde de départ (vierge, un de mes mondes, importer une carte, V3.2-92) ; graine (V3.2-90), tirée d'office, avec un bouton pour la retirer et un champ pour la saisir ; système de règles.
- **Les contenus matures** : scènes intimes (existe, `recit.scenes_intimes`, coupé par défaut) et leur style ; violence crue (nouveau, coupé par défaut) ; thèmes durs, torture ou maltraitance par exemple (nouveau, coupé par défaut). Chaque interrupteur nouveau rejoint la consigne de narration comme `scenes_intimes` aujourd'hui.
- **Le récit** : tu ou vous, le registre (existent, V3.2-5) ; DD et issue des jets affichés ou non (existe, `solo_show_outcome`).
- **Autres réglages proposés, à confirmer par l'auteur** : la mort (définitive, ou « revenir avant le coup fatal » permis, que l'écran de fin propose aujourd'hui) ; la date et la saison de départ ; le lieu de départ (au choix dans le monde, ou tiré). Ne pas les coder sans son accord.
- **La survie** : faim et soif (V3.2-106), coupées par défaut.
- Tous ces réglages restent modifiables ensuite, en cours de partie, depuis l'écran solo (V3.2-105), sauf la graine et le monde de départ. Les deux écrans partagent le même composant de réglages.

**Critères d'acceptation**
- [x] Lancer une partie avec les valeurs par défaut en un clic.
- [x] Les contenus matures sont coupés par défaut et la consigne de narration ne les mentionne pas tant qu'ils le sont (test de la consigne).
- [x] Planche du catalogue pour l'écran.

**Sous-tâches Haiku** : libellés, planche du catalogue.

### ☑ V3.2-92 — Partir d'une carte importée · `M` · sans modèle IA · Modèle conseillé : Opus

- Depuis l'écran « Nouvelle partie », importer un export Azgaar complet (JSON) : la carte devient le monde source de cette partie, et de cette partie seulement (décision de l'auteur : chaque partie aura sa carte, rien ne suppose une carte fixe).
- Reprend la lecture de G-7a (fusionnée) et l'import de G-7b (PR #42, à fusionner ou à reprendre) : seules les villes notables ont une page à l'import ; le reste de la carte attend dans le bloc réservé au MJ et se révèle en jouant.
- La conversion se fait dans le navigateur, comme G-7b : le fichier de 7 Mo ne transite pas par une fonction Vercel.

**Critères d'acceptation**
- [x] Avec la carte Anteau (fichiers du projet, `azgaar/`), une partie démarre dans l'une de ses villes. *Vérifié le 29 novembre sur la vraie base : import solo d'Anteau, scène ouverte dans une de ses villes, puis monde supprimé.*
- [x] Une deuxième partie importée depuis une autre carte ne voit rien de la première.

### ☑ V3.2-93 — Le parcours de première partie et la scène d'ouverture · `M` · **avec modèle IA** (la narration d'ouverture) · Modèle conseillé : Opus — **codé le 28 novembre**, reste l'essai en jouant

- Le parcours, du bouton « Jouer en solo » au premier tour : nouvelle partie (V3.2-91), création du personnage (V3.2-88), questionnaire de psyché proposé et passable (V3.2-36, dès qu'il existe), puis la **scène d'ouverture**.
- La scène d'ouverture : le lieu de départ (choisi ou tiré dans le monde), la date et l'heure, une accroche tirée d'une table à graine (arrivée en ville, réveil à l'auberge, embauche…), et une première narration de l'IA d'après ces faits. Le moteur fournit le lieu, l'heure et les présents ; l'IA ne les invente pas (règle 8).
- Une partie interrompue en cours de parcours reprend là où elle s'était arrêtée (personnage pas encore créé : on revient à la création).

**Critères d'acceptation**
- [x] Premier lancement complet sans passer par l'écran MJ ni l'onglet Personnage.
- [x] Le premier tour du journal porte le lieu, l'heure et l'accroche ; la narration d'ouverture les cite.
- [ ] Vérifié avec un faux fournisseur d'IA, puis en jouant.

**Livré** : la table de dix accroches et le choix du moteur dans `src/core/rules/ouverture.ts` (8 tests), l'ouverture dans `src/server/services/ouverture.ts` (4 tests, base et narration simulées), l'écran `joueur/ouverture`. Le parcours : « Jouer en solo » → Nouvelle partie → création du personnage → ouverture → premier tour ; la page solo et l'ouverture renvoient chacune à l'étape manquante. L'ouverture est un événement du moteur (`rule_application`, source `opening`), pas un tour : « Annuler ce tour » ne la défait pas. La date reste le « aujourd'hui » du calendrier du monde (jour 1) ; seule l'heure se choisit. Un monde vierge reçoit un lieu, « Le Carrefour », à renommer dans le wiki. Le questionnaire de psyché (V3.2-36) s'insérera avant l'ouverture quand il existera.

**Hors périmètre.** Une partie à plusieurs personnages joués.

### ☑ V3.2-105 — Les réglages de la partie, depuis l'écran solo · `S` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 28 novembre**

- Retour de l'auteur (28 novembre) : chaque réglage choisi au début d'une partie doit pouvoir s'allumer ou s'éteindre à tout moment de la partie.
- **Aujourd'hui (vérifié)** : les réglages du récit (tu ou vous, registre, scènes intimes et leur style) ne vivent que dans l'écran MJ, « Gestion de campagne », panneau Récit (`RecitPanel`). L'écran solo n'a que la pastille « DD et réussites » (`solo_show_outcome`, `SoloScreen.tsx`). En solo, il faut donc quitter la partie pour passer par l'écran MJ.
- Une entrée « Réglages » dans le rail de jeu (V3.2-55) ouvre, dans le volet, le même composant que l'écran « Nouvelle partie » (V3.2-91) : contenus matures, récit, DD et issue, survie (V3.2-106), et ce que l'auteur aura retenu des autres réglages. La graine et le monde de départ s'y lisent sans se changer.
- Un changement vaut dès le tour suivant (la consigne de narration se relit à chaque tour). Même route qu'aujourd'hui (`table_settings`, Zod), aucune migration.
- La pastille « DD et réussites » reste dans le fil, en raccourci.

**Critères d'acceptation**
- [x] Couper les scènes intimes en cours de partie : la consigne du tour suivant ne les mentionne plus (test de la consigne).
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.

### ☑ V3.2-106 — La faim et la soif · `M` · sans modèle IA · Modèle conseillé : Opus

- Retour de l'auteur (28 novembre) : une jauge de faim et une de soif qui se vident avec le temps et l'effort, avec un réglage pour les activer, au début de la partie (V3.2-91) comme en cours de route (V3.2-105). Coupées par défaut.
- **Ce que disent les règles (SRD 5.2.1, vérifié)** : *Déshydratation* : 4 litres d'eau par jour pour une créature de taille M ; moins de la moitié, 1 niveau d'Épuisement à la fin de la journée, qui ne se dissipe pas tant que la créature n'a pas bu son quota d'un jour. *Malnutrition* : 0,5 kg de nourriture par jour ; moins de la moitié, jet de sauvegarde de Constitution DD 10 ou 1 niveau d'Épuisement ; rien pendant 5 jours, 1 niveau d'Épuisement automatique, puis 1 de plus chaque jour. *Chaleur extrême* (38 °C ou plus) sans eau : sauvegarde de Constitution chaque heure, DD 5 puis +1 par heure. *Épuisement* : −2 par niveau à tout test d20, −1,50 m de vitesse par niveau, mort au niveau 6, un repos long en retire 1. Le SRD 2024 n'a pas de règle d'épuisement pour qui ne dort pas : le manque de sommeil reste hors périmètre.
- **Le moteur** : manger et boire s'écrivent au journal, avec l'heure du monde (« je mange », « je bois », un repas acheté au commerce, V3.2-8 ; une ration et l'outre se consomment d'office au repos long si le personnage en porte). Les jauges ne sont **jamais stockées** (règle 16) : elles se calculent depuis les derniers repas et l'horloge du monde (V3.2-18). À chaque fin de journée, le moteur applique les règles ci-dessus et lance lui-même les sauvegardes (règle 8). L'épuisement existe déjà dans l'état de la fiche (`runtimeState.exhaustion`) et le repos long le réduit (`sleepRest.ts`).
- **L'effort** : la chaleur de la météo (ADR 0116) applique la règle de chaleur extrême. Une marche longue ou un combat n'ajoutent rien de plus, puisque le SRD ne le prévoit pas ; à rediscuter si les jauges paraissent trop lentes en jouant.
- **L'écran** : deux petites jauges sur la fiche jouable, en mots plutôt qu'en chiffres (« rassasié », « a faim », « affamé » ; « désaltéré », « a soif », « assoiffé »), et la narration reçoit l'état pour le raconter.

**Critères d'acceptation**
- [x] Tests du noyau : une journée à moins de 2 litres donne 1 niveau d'Épuisement ; cinq jours sans manger en donnent un sans jet ; boire son quota permet au repos long suivant de retirer l'épuisement de la soif.
- [x] Réglage coupé : rien n'est compté ni affiché, et la narration n'en parle pas.
- [x] Planche du catalogue pour les jauges.

**Livré** : les règles dans `src/core/rules/survival.ts` (20 tests), le branchement dans `src/server/services/survival.ts` et `turnLoop.ts`. Ce que le personnage a mangé et bu depuis minuit vit dans la scène (`scene.survival`, par entité), avec les jours à jeun et la soif non compensée : « Annuler ce tour » les restaure avec l'heure. Les mots des jauges se recalculent à chaque lecture. Un repas vaut 0,25 kg, une ration 0,5 kg, une boisson 1 L, l'outre 2 L (ses 4 pintes) : réglables dans `PORTIONS`. Les mots s'accordent à la faim et à la soif (« apaisée, présente, pressante ; étanchée… ») plutôt qu'à la personne, par écriture épicène. Le repas s'écrit au journal même survie coupée (pour V3.2-98), sans rien compter. Reste hors de ce ticket : la chaleur extrême de la météo.

**Sous-tâches Haiku** : libellés, planche du catalogue.

### ☐ V3.2-155 — Les lieux alentour naissent pendant la partie · `M` · sans modèle IA · Modèle conseillé : Opus

- Demande de l'auteur (5 décembre) : en partant d'une carte importée, les villages autour de la ville de départ doivent exister sans geste de MJ.
- **Aujourd'hui (vérifié le 5 décembre)** : l'import ne crée la page que des villes notables (capitales et cités d'Azgaar, 74 sur Anteau). Les autres lieux de la carte dorment dans le bloc `generated_world` de la frise. Ils ne naissent que par le bouton MJ « Révéler les lieux alentour » (`revealPlacesAround`, `src/server/services/worldReveal.ts`, rayon 25, 50 ou 100 km par la route, 30 lieux au plus). Le tour solo ne l'appelle jamais : un personnage qui part vers un hameau voisin ne le trouve pas dans le wiki, et le récit risque d'inventer un lieu hors de la carte.
- **Le moteur, pas l'IA, fait naître les lieux** (ADR 0104, « Des espaces abstraits avant toute grille ») :
  - à l'ouverture de la partie (`ouvrirLaPartie`), autour de la ville de départ ;
  - à l'arrivée dans une ville qui a un `siteId` (même point d'accroche que le chapitre du fil rouge, V3.2-144), autour de cette ville ;
  - rayon par défaut : une journée de marche par la route (environ 30 km), réglable dans le code ; même plafond de 30 lieux par geste ; la carte retient les lieux déjà nés, donc un second passage ne crée rien.
- Les pages nées ainsi restent masquées au personnage, comme aujourd'hui. Il les découvre par le récit, un témoignage (V3.2-38) ou en y arrivant. Elles portent leur bloc Ville réservé au MJ, avec la même graine qu'à l'import.
- **Le récit** : quand la personne qui joue nomme un lieu de la carte qui n'a pas encore de page, le déplacement (V3.2-19) le fait naître depuis la carte plutôt que d'en inventer un. Un lieu absent de la carte reste une proposition, validée comme aujourd'hui.
- Le geste ne s'appelle qu'à un changement de ville, jamais à chaque tour. Une partie sans carte (monde vierge, monde recopié sans `generated_world`) ne fait rien.
- Coût (docs/QUOTAS.md) : une lecture de la frise et de son bloc par arrivée dans une ville ; au plus 30 pages et leurs blocs la première fois, rien ensuite.

**Critères d'acceptation**
- [ ] Test de service : ouvrir une partie sur une petite carte de test fait naître les lieux à portée de la ville de départ ; arriver une seconde fois ne crée rien.
- [ ] Test : un lieu de la carte nommé dans un déplacement naît depuis la carte, avec son bloc Ville et son `siteId`.
- [ ] Monde sans carte : aucune lecture de plus, aucune erreur.
- [ ] « Annuler ce tour » : les pages nées pendant le tour restent (elles sont des faits du monde, pas du tour), et le dit dans le compte rendu du ticket.

**Dépend de.** V3.2-92 (la carte importée), G-7b (`revealPlacesAround`).

# La grammaire des mécaniques

Comment une mécanique de jeu se montre à l'écran, à la table, au téléphone et en solo. Décision de l'auteur du 18 décembre 2026 (ADR 0179) : **la mécanique ne choisit pas son interface, sa brique la choisit.**

Le moteur est déjà unifié : une règle s'écrit en briques (`docs/briques-de-regles.md`) dans un seul vocabulaire d'effets (ADR 0152). L'interface, elle, a poussé un ticket à la fois, sur environ soixante-dix pages d'esquisses. Sept formes reviennent dans ces choix ; cette spécification les nomme et les rend obligatoires.

**Lire** : §1 et §3 avant tout ticket qui montre une mécanique ; la section de la forme concernée au §2 ; §4 pour les libellés.

## 1. La règle

1. Tout ticket qui montre une mécanique écrit, dans son « À faire », la ligne **« Forme : … »** avec l'une des sept formes du §2, trouvée par le tableau du §3.
2. Il **réutilise le composant de la forme**. Tant que le composant commun n'existe pas (§5), il copie la forme telle qu'elle est décrite ici : même endroit, même ordre des boutons, mêmes mots.
3. Il ne montre **des esquisses que si aucune forme ne convient**, et dit alors pourquoi. Une huitième forme se décide par un ADR, jamais dans un ticket de règle.
4. Les esquisses restent dues pour un **écran** nouveau ou une disposition nouvelle (consigne de l'auteur du 7 décembre 2026) ; elles ne sont plus dues pour une mécanique qui entre dans une forme.
5. Le code fait foi pour l'apparence (charte, catalogue). Cette spécification dit **où** et **dans quel ordre**, pas les couleurs.

## 2. Les sept formes

### 2.1 La demande

Le jeu pose une question à quelqu'un **hors de son propre geste** : une sauvegarde, une réaction à un jet ou à un événement, une attaque d'opportunité, une action tenue prête qui se déclenche, une chute, un échange d'Initiative, l'Initiative elle-même.

- **Anatomie**, toujours quatre étages : (1) le genre et la personne concernée (« Sauvegarde · Brann ») ; (2) ce qui est en jeu, en une phrase, avec le jet, le DD et « changerait l'issue » quand le serveur le sait ; (3) la réponse principale à gauche, le refus à droite ; (4) l'entrée « vrai dé » à côté de la réponse principale, quand un dé est lancé.
- **À la table** : une fenêtre, la même chez la personne qui joue et chez le MJ ; la première réponse ferme l'autre (choix du 12 décembre 2026). Feuille du bas au téléphone, fenêtre centrée sans voile dès la tablette, modale chez le MJ. Jamais sous une ligne de l'ordre du tour, jamais dans un bandeau à part.
- **En solo** : la même carte, posée dans le fil ; le tour des PNJ attend. Écrire une autre phrase vaut un refus. Une fois répondue, la carte garde sa réponse en pastille.
- **Plusieurs demandes** : elles s'empilent dans la même fenêtre, la plus ancienne ouverte, les suivantes sur une ligne qu'un clic ouvre ; la pastille du dé de la barre les compte.
- **Composants** : `CarteDeDemande` (la carte), `PileDeDemandes` (l'empilement dans `FenetreDeDemande`), `ListeDeDemandes` (la liste du MJ), `lib/ui/demande.ts` (le type commun et les conversions) : V4-202. À la table (V4-203), `lib/ui/pileDeLaTable.ts` tient l'unique pile de la page : un écran y **dépose** ses demandes (`components/shell/demandes/useDeposer.ts`, fabriques dans `lib/ui/demandesDeTable.ts`) et n'en dessine aucune. En solo (V4-204), la carte se pose dans le fil avec `forme="fil"` : `OffreDuFil` (opportunité, réaction, action prête), `QuestionVigilant`, `PastilleJet` (le jet et l'Inspiration).
- **Ce qui s'ouvre seul** (V4-203) : tout, chez la personne qui joue, sans voile ; « Plus tard » range la fenêtre derrière une pastille qui la rouvre. Chez le MJ, qui en reçoit pour toute la table, seuls un jet suspendu et une chute s'ouvrent seuls ; le reste attend dans une liste, et la modale ouverte passe d'elle-même à la demande suivante du même genre.

### 2.2 La rangée d'action

Quelqu'un **fait quelque chose à son tour** (ou hors de son tour, pour une action légendaire) : lancer, se dégager, se libérer, se tenir prêt, monter, utiliser un objet, achever.

- **Anatomie** : le nom, le coût en puce (action, action bonus, réaction, légendaire, « 1 dans le sac »), puis le bouton **« Verbe ▸ »** à droite. Le clic déplie **sous la rangée** le choix à faire (cibles en pastilles à cocher, option, emplacement), avec un bouton principal qui redit le geste (« Lancer sur 2 »). Le résultat s'écrit **sous la rangée**, dans les mots du journal.
- Sans choix à faire, le bouton joue aussitôt et n'a pas de « ▸ ».
- Une rangée injouable reste visible, grisée, avec sa raison au survol (action déjà dépensée, hors de portée).
- **Où** : l'onglet Actions du volet de combat (PJ, monstre, créature pilotée), le même en solo. Jamais un menu « … », jamais un bouton isolé ailleurs dans l'écran.
- **Composant commun** : `RangeeDAction` (V4-205, V4-206), sous toutes les familles de rangées. Aucun composant de `components/shell/` ne redessine la sienne (test).
- **Familles de rangées** : `RangeesLancer`, `RangeeDegager`, `RangeesLegendaires`, `RangeesObjetsJetes`, `RangeesPaumeVibratoire`, `SeLibererDeZone`, `SeTenirPret`, `ChoixDeLActionRestante`, `LigneDeSelle`, `LumiereDeLaCreature`, les actions de base (`VoletDeCombat`), les attaques et les sorts (`ActionsParticipant`), la créature pilotée (`CreaturePilotee`).

### 2.3 Le geste sur le plan

Tout ce qui se **pose, se trace ou se déplace** sur le plan : une zone, un mur, une téléportation, une poussée, une direction (souffle, lanterne), un saut, un terrain peint, un piège.

- **Une barre d'outils**, toujours au même endroit du plan. Cinq outils : **Zone**, **Mur**, **Déplacer** (téléportation, poussée, saut), **Terrain** (obstacles, abris, eau, hauteur), **Pièges** (MJ). Un outil sans objet est absent, pas grisé.
- **Un mode de pose**, le même pour tous : une consigne en bas du plan (« touche le centre », « début, puis fin »), l'aperçu de ce qui est touché **avant** de valider (« 2 créatures prises »), **« Annuler » à gauche, « Valider » à droite**. Pendant une pose, les jetons ne bougent pas.
- Une pose demandée par une rangée (un sort de zone) ouvre le même mode : la rangée attend, le plan prend la main, « Valider » rend la main à la rangée.
- Ce qui dure se lit sur le plan (zone peinte et nommée, mur, halo) et se retire depuis l'onglet « Zones et effets ».
- **Sans plan** (solo sans plan d'espace, table sans jetons posés) : la rangée d'action et ses cibles à cocher suffisent ; le moteur lit les zones abstraites.
- **Composants communs** (V4-209, V4-210) : `BarreDuPlan` (la barre ; `BarreDeVue` seule quand rien ne se pose, en solo), `BandeauDePose` (le mode de pose ; `BandeauDePeinture` pour « Terrain » et « Pièges », dont les pinceaux se déplient sous la barre), `lib/ui/plan/poses.ts` (ce qu'une touche change, qui est pris, ce qui part) ; `PoseSurLePlan` pour une rangée qui demande une pose, sous `PoseZone` et `PoseTeleportation`. Un geste nouveau est un genre de plus dans `PoseDuPlan`, jamais une barre à part. Un calque par fichier dans `components/shell/combat/plan/` (V4-208). En solo : `PlanDeLaPiece`.

### 2.4 La capsule du tour

Ce qui **reste du tour** et la façon de se déplacer : action, action bonus, réaction, attaques restantes, mètres, allure (marcher, grimper, nager, voler, sauter), « Prudemment », l'ordre des effets, « Finir le tour ».

- Une pastille dépensée reste visible, barrée. « Finir le tour » est à droite du nom.
- Un budget accordé par une règle (Sursaut d'action) ajoute une pastille, il n'ouvre rien d'autre.
- **Où** : en tête du volet de combat à la table ; au-dessus de la barre « Que fais-tu ? » en solo. Le même composant.
- **Composant commun** : `CapsuleDuTour` (V4-207), à la table et sous `BandeauDuTour` en solo. À côté d'elle à la table : `SelecteurDAllure`, `OrdreDesEffets`.

### 2.5 L'option au jet

Une règle qui **change un jet au moment où on le lance** : un avantage choisi (Témérité), une dépense ajoutée (Châtiment, Métamagie, Surcharge), un dé gardé en réserve (Inspiration), une cible épargnée.

- Une **pastille à cocher dans la fenêtre du jet**, avec son coût. Jamais un bouton de plus sur la fiche, jamais une question après le jet (sauf si la règle dit « après avoir vu le dé » : c'est alors une demande, §2.1).
- **Composant** : les pastilles de `OutilDes` (`rangeesDePastilles`), déduites des fiches par `useOptionsAuJet`.
- **La fiche de la règle le dit** (bloc `roll_options`, brique A14, ADR 0190) : à quel jet, sous quel libellé, et ce que cocher demande. Jamais une liste par classe dans l'interface.

### 2.6 La pastille sur la créature

Ce qu'une créature **porte** : un état, une marque, une aura qui la couvre, une lumière tenue, une conduite imposée, sa concentration, une ressource de classe en cours (Rage).

- Dans la capsule des états du volet et sur sa ligne de l'ordre du tour ; « × » pour retirer quand on en a le droit, « + » pour ajouter (MJ). La source se lit au survol.
- Une pastille ne porte pas de bouton d'action : ce qu'elle permet de faire (se libérer, éteindre) est une rangée d'action.
- **Composants d'aujourd'hui** : la capsule des états de `BandeauDeCombat`, `OrdreDuTourCompact`. Les créatures à portée d'une option (`other_creature_m`) viennent de `lib/ui/creaturesAutour.ts`.

### 2.7 L'outil du MJ hors combat

Ce que le MJ **pose sur le monde ou sur plusieurs personnes** : afflictions, dangers du milieu, pièges d'un lieu, magie d'un lieu.

- Hors combat : une page des Outils du MJ (plusieurs personnes à cocher, pastilles, journal, un bouton de temps qui passe) ou un bloc réservé au MJ sur la page du lieu.
- En combat : le même formulaire dans les « Gestes du MJ » de la créature.
- En solo : rien à l'écran ; le moteur décide et les faits du tour le disent.
- **Composants** : `PanneauDesAfflictions`, `ExposerAUneAffliction`, `PanneauDuMilieu`, `TrapsBlockEditor`. Cette forme tient déjà.

## 3. Quelle brique, quelle forme

Les codes sont ceux de `docs/briques-de-regles.md`.

| Brique | Forme |
|---|---|
| A1 activation au clic, A3 emplacement, A4 objet consommé, A6 usages de créature, C9 lancer un sort, C13 transformation, C14 invocation, F1 à F4 | Rangée d'action |
| B1 cibles, B3 filtre de cible | Le choix déplié de la rangée (pastilles à cocher) |
| A7 réaction à un jet, A8 réaction à un événement, A10 chute à 0 PV avec un choix, A12 proposée après un sort, C1 sauvegarde demandée à un PJ, D2 sauvegarde répétée d'un PJ | Demande |
| B2 zone, C11 déplacement forcé, C12 téléportation, D5 et D6 zones qui durent, les murs, E3 lumière dirigée | Geste sur le plan |
| C8 budget accordé, E5 attaques par action et action en action bonus, les allures (E3 vitesses) | Capsule du tour |
| E6 et E7 quand la personne choisit, toute dépense ajoutée à un jet (A2 payé au jet), B5 marque à poser au coup : la fiche porte A14 | Option au jet |
| C6 état, C7 modificateur ponctuel, D1 effet qui dure, D3 jeton, D4 aura, D8 à D10, C18 conduite imposée, B5 marque portée, E3 lumière tenue | Pastille sur la créature |
| A2 et A5 ressources et charges | L'égaliseur de la fiche (catalogue, planche 6) ; une pastille sur la créature tant qu'un effet court |
| G1 à G4, afflictions, milieu, pièges | Outil du MJ hors combat |
| A9, A11, A13, C2 à C5, C10, D11, E1, E2, E4, E8 à E21 | Rien de propre : le moteur applique, le journal le dit |

Une mécanique faite de plusieurs briques prend plusieurs formes, dans cet ordre : la rangée lance, le plan pose, la fenêtre du jet porte les options, la demande interroge les autres, la pastille reste.

## 4. Les mots

| Sens | Mot | À ne plus écrire |
|---|---|---|
| Je renonce à réagir | **Passer** | « Laisser partir », « Pas cette fois », « Laisser » |
| Je répondrai tout à l'heure | **Plus tard** | « Pas encore » (sauf l'action tenue prête, qui garde sa préparation : « Garder prête ») |
| J'accepte la réponse principale | **le verbe de la règle** (« Frapper », « Utiliser », « Lancer ») | « OK », « Oui » |
| Je termine une pose sur le plan | **Valider** | « Terminer », « Poser » |
| J'abandonne une pose | **Annuler** | « Fermer » |
| Le dé jeté à la table | **vrai dé** | — |
| Le bouton d'une rangée qui a un choix | **Verbe ▸** | « Verbe… » |

## 5. Où en est la convergence

Trois formes tiennent (§2.5, §2.6, §2.7). Les quatre autres ont leur composant commun, ou le reçoivent : la demande (branchée à la table par V4-203, en solo par V4-204), la rangée d'action (faite : `RangeeDAction`, V4-205 et V4-206), la capsule du tour (`CapsuleDuTour` est commune, V4-207), le geste sur le plan (barre et mode de pose communs, V4-209 et V4-210). Les pastilles de ressource par classe sont réunies (V4-211). La planche « Mécaniques » du catalogue (V4-201) montre les sept formes.

Ces chantiers partent **après** le bloc « Toutes les règles jouables » (choix de l'auteur du 18 décembre 2026), pour ne pas croiser les fils qui touchent les mêmes fichiers. D'ici là, la règle du §1 s'applique à tout ticket nouveau.

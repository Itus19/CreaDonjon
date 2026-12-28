# ☑ V4-166 — Recaser chaque geste de combat déjà codé dans l'écran de bataille · `M` · sans modèle IA · Modèle conseillé : Opus (relevé : Haiku ; lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demandé par l'auteur le 12 décembre 2026. Les tickets « toutes les règles jouables » ont ajouté, un par un, des fenêtres, bandeaux, pastilles et rangées à l'outil Initiative et à l'écran des joueuses (réactions, sauvegardes, concentration, zones, déplacement forcé, Se tenir prêt…). Le nouvel écran de bataille (V4-157, V4-158, V4-162, V4-163) change leur place. Aucun de ces gestes ne doit se perdre, ni rester à l'ancien endroit, ni s'afficher en double.

**Maquette validée** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html`.

**À faire, en deux temps.**

1. **Avant de coder V4-158** : compléter le relevé ci-dessous d'après le code (un geste par ligne : le composant, qui le voit, où il va). Tout geste sans place évidente se montre à l'auteur en esquisse.
2. **Après V4-158 et V4-163** : rejouer chaque ligne à l'écran (comptes de test, `docs/TESTS.md`), côté MJ et côté joueuse, et cocher. Un écart devient un correctif dans ce ticket, ou un ticket nommé.

**Règle de placement** (décidée avec l'auteur) :
- Ce qu'on **demande** à quelqu'un (réaction, sauvegarde, concentration, choix d'une cible, placement) arrive en **fenêtre** : feuille du bas chez la joueuse, bandeau doré + fenêtre chez le MJ, et ligne dans l'onglet « En attente ». La première réponse ferme l'autre (V4-162).
- Ce qu'on **peut faire** à son tour est un **bouton du volet** (onglet Actions, Sac ou Magie), avec son « i » (V4-164).
- Ce qui **dure** (zone, aura, état, concentration, marque) se lit sur le **plan** et dans l'onglet « Zones et effets » ; un état est une pastille de la capsule des états.
- Ce qui **s'est passé** va au **journal** (MJ) et à l'historique (joueuses, vue filtrée).

**Relevé** (premier temps fait le 12 décembre 2026 d'après le code de `master` 018f266, complété le 20 décembre des gestes ajoutés depuis ; « les deux » = importé chez le MJ et chez la joueuse ; « placé » = monté au bon endroit d'après le code, pas encore rejoué) :

| Geste | Composant(s) aujourd'hui | Qui le voit | Forme aujourd'hui | Dans l'écran de bataille | Rejoué MJ / joueuse |
|---|---|---|---|---|---|
| Jet d'initiative, invitation | `InvitationInitiative` (via `CombatJoueur`), gestes de `BandeauCombat` | joueuse ; MJ | bouton dans l'écran joueuse ; bandeau MJ | Fenêtre chez la joueuse ; ligne « En attente » + saisie par le MJ (V4-159) | ☑ / ☑ |
| Sauvegarde demandée à un PJ (sort, zone, monstre) | `BandeauSauvegarde` (monté par `AppShell`), `ListeSauvegardesMj`, `SaisieVraiDe` | les deux | bandeau (feuille sur téléphone) ; rangées MJ | Fenêtre des deux côtés (V4-162) ; `SaisieVraiDe` passe au dé seul (V4-159) | ☑ / ☑ |
| Fenêtre de jet (réaction sur un jet lancé : Bouclier, Inspiration bardique, Chance…) | `BandeauReaction` (monté par `AppShell`, route `roll-windows`) | les deux | bandeau | Fenêtre des deux côtés (V4-162) | ☑ / ☑ |
| Réaction à un événement (Représailles, Attaque sournoise hors tour, Contresort…) | `OffreReaction` (route `reaction`) | les deux | rangée sous la ligne | Fenêtre des deux côtés ; pour un allié (V4-153), chacun la sienne | ☑ / ☑ |
| Attaque d'opportunité | `OffreOpportunite` (route `opportunite`) | les deux | rangée sous la ligne | Fenêtre des deux côtés | ☑ / ☑ |
| Jet de concentration d'un monstre ou PNJ | serveur seul (`jetsDeConcentrationDesPnj`, `targetedRoll`) | MJ (journal) | phrase au journal ; pastille sur `LigneParticipant` | Automatique, au journal ; pastille « Concentration » dans la capsule des états | ☑ / ☑ |
| Jet de concentration d'un PJ | **en solo et sur une attaque d'opportunité seulement** (`jetsDeConcentration`, tiré par le serveur). Un PJ touché par une attaque du MJ à la table ne fait aucun jet | — | aucune | **Écart** : V4-168 (demande de sauvegarde de Constitution, fenêtre des deux côtés) | ☑ / ☑ (écart comblé par V4-168) |
| Rompre sa concentration | route `actions/concentration` via `OutilTable` | MJ | bouton | Croix sur la pastille « Concentration » de la capsule des états | ☑ / ☑ (chez la joueuse, seulement si la table laisse corriger ses états) |
| À terre à 0 PV, jets contre la mort | `BlocMourant` (fiche de la joueuse via `RangeeChiffree`, `OutilTable` côté MJ), route `actions/death-save` | les deux | bloc dans la fiche | Bloc en tête du volet à son tour (le PJ lance lui-même, ce n'est pas une demande) ; dé de la table (V4-159) ; état « À terre » en pastille | ☑ / ☑ |
| Se tenir prêt | `SeTenirPret` (`CombatJoueur`, `LigneParticipant`) | les deux | bouton à menu | Bouton d'action de base du volet | ☑ / ☑ |
| Rappel du déclencheur préparé | `RappelPret` (`InitiativeTracker`) | MJ seulement | rangée sous la ligne | Fenêtre des deux côtés (c'est une demande) + « En attente » | ☑ / — |
| Actions communes (Esquiver, Foncer, Se désengager, Aider, Se cacher) | `CombatJoueur` (routes `common-action`, `hide`), menu « Action… » de `LigneParticipant` | les deux | rangée de boutons ; menu MJ | Actions de base expliquées du volet (V4-157) | ☑ / ☑ |
| Se libérer d'une zone | `SeLibererDeZone` (route `escape-zone`) | les deux | entrée de menu ou bouton | Bouton du volet, seulement quand on est pris | ☑ / ☑ |
| Sorts et actions de monstre | `ActionsParticipant`, `RangeesLancer` (route `monster-cast`) | MJ | rangée dépliée | Onglets Actions / Magie du volet du monstre | ☑ / — |
| Recharge d'un pouvoir de monstre | `LigneParticipant` (route `recharge`) | MJ | menu | Bouton du volet du monstre (« Recharge 5-6 ») | ☑ / — |
| Sort de zone, cibles cochées, « Épargné » | `OutilDes` (« Cibler ») | les deux | outil de dés | Inchangé dans l'outil de dés ; cibles lues sur le plan | ☑ / ☑ |
| Poser une zone | `PoseZone` (via `ActivationsPanel`) | les deux | plan en mode pose | Pose sur le plan central | ☑ / ☑ |
| Zones qui durent | `PlanAvecZones`, `useZonesDurables` (route `zones`) | les deux | plan | Plan + onglet « Zones et effets » | ☑ / ☑ |
| Déplacement forcé, téléportation | `FenetreDeplacement`, `PoseTeleportation` (routes `placer`, `actions/teleport`) | les deux | fenêtre au centre ; plan en mode pose | Fenêtre au centre gardée ; « Choisir sur le plan » pointe le plan central | ☑ / ☑ |
| Déplacer son jeton | `PlanCombat` (route `position`) | les deux | plan | Plan central ; la joueuse ne bouge que le sien | ☑ / ☑ |
| Créature convoquée ou pilotée | `CreaturePilotee` (`CombatJoueur`, route `participants/[id]/creature`) | joueuse | bouton et rangées | Une ligne de l'ordre du tour ; son volet à la sélection | ☑ / ☑ |
| États posés à la main, « par qui ? » | `LigneParticipant` | MJ | menu de la ligne | Capsule des états du volet (« + », ×) | ☑ / ☑ |
| PV, PV temporaires, retrait d'un participant | `LigneParticipant` (PATCH et DELETE `participants/[id]`) | MJ | champs de la ligne | Flèches ▲▼ et « ··· » du volet (V4-160) | ☑ / — |
| Caractéristiques d'un participant | `ActionsParticipant` (route `characteristics`) | MJ | rangée dépliée | Volet de la créature | ☑ / — |
| Ajouter un participant | `FormulaireAjout` | MJ | formulaire | « + Créature » de la barre du haut | ☑ / — |
| Déroulé (commencer, au suivant, pause, fin, menace, annonces) | `BandeauCombat` | MJ | bandeau | Barre du haut (V4-158) | ☑ / — |
| Liste des combats | `ListeCombats` | MJ | liste | Inchangée, avant d'entrer dans un combat | ☑ / — |
| Anneau de PV, origine du combattant | `AnneauPv`, `IconeGenre` | MJ | pastille | Ordre du tour (les deux, sans PV chiffrés des adversaires chez la joueuse) | ☑ / ☑ |
| Pastilles de classe (Rage, Métamagie, Frappe malicieuse…) | `usePastillesDuBarbare`, `usePastillesDeLEnsorceleur`, `OutilDes` | les deux | pastilles de l'outil de dés | Inchangées dans l'outil de dés ; ressources dans l'`Egaliseur` | ☑ / ☑ |
| Lumière, « Plein soleil », « Dans l'aura de… » | pastilles de l'outil Initiative, ligne d'un allié | MJ | pastilles | Barre du haut ; l'aura se lit sur le plan dès qu'il y a des jetons | ☑ / ☑ |
| Relance d'Inspiration héroïque | `OutilDes` (route `actions/heroic-reroll`) | les deux | bouton de l'outil de dés | Inchangée dans l'outil de dés | même outil / ☑ |
| Chute d'une créature en vol, d'un saut (V4-110) | `FenetreDeChute` | les deux | fenêtre | Fenêtre de demande (montée par `InitiativeTracker` et `EcranDeCombatJoueuse`) | ☑ / ☑ |
| Vigilant : échanger son initiative (V4-191) | `FenetreVigilant` (`PlayerShell`), `VigilantMj` | les deux | fenêtre ; ligne « En attente » | Fenêtre des deux côtés + « En attente » | ☑ / ☑ |
| Monture : en selle, la contrôler (V4-173) | `LigneDeSelle` | les deux | rangée du volet | Volet de la créature | ☑ / ☑ |
| Lumière portée par une créature | `LumiereDeLaCreature` | les deux | rangée du volet | Volet de la créature ; halo sur le plan | ☑ / ☑ |
| Allure (marcher, grimper, nager, voler, prudemment, sauter) | `SelecteurDAllure` | les deux | boutons du volet | Capsule du tour du volet | ☑ / ☑ |
| Choix de l'action restante (Action Surge, Hâte) | `ChoixDeLActionRestante` | les deux | rangée du volet | Volet, sous la capsule du tour | ☑ / ☑ |
| Ordre des effets au même moment | `OrdreDesEffets` | les deux | rangée du volet | Volet (et fiche du solo) | ☑ / ☑ |
| Objets jetés, Paume vibratoire, Dégager, actions et résistances légendaires (MJ) | `RangeesObjetsJetes`, `RangeesPaumeVibratoire`, `RangeeDegager`, `RangeesLegendaires` (`ActionsParticipant`) | MJ | rangées dépliées | Volet de la créature, via sa ligne (`ligneDeLaSelection` reçoit maintenant le profil légendaire) | ☑ / — |
| Pièges du plan | `usePiegesDuPlan` (`EcranDeBataille`) | MJ | plan | Plan central | ☑ / — |
| Savoir du chasseur, lien de perception | `useSavoirDuChasseur`, `useLienDePerception` (`EcranDeCombatJoueuse`) | joueuse | volet | Volet de la joueuse ; au téléphone, « Zones et effets » et un bandeau | ☑ / ☑ |
| Répartir des PV ou une réserve (Imposition des mains, Dés de supériorité…) | `RepartirLesPv`, `RepartirLaReserve` (`ActivationsPanel`, `OutilDes`) | les deux | fenêtre de l'aptitude | Capacités du volet (`ActivationsPanel`, maintenant présent dans le volet) | ☑ / ☑ |
| Exposer à une affliction (poison, maladie) | `ExposerAUneAffliction` (`VoletDeLaSelection`) | MJ | bouton du volet | Gestes du MJ du volet | ☑ / — |
| Initiatives attendues | `InitiativesAttendues` | MJ | « En attente » | « En attente » | ☑ / — |

Aucun geste relevé ne reste sans place : pas d'esquisse à montrer pour ce premier temps. Un seul écart de fond, le jet de concentration d'un PJ à la table, nommé en ticket (V4-168).

**Critères d'acceptation**
- [x] Le relevé couvre chaque composant de `components/shell/combat`, `initiative`, `reaction`, `sauvegarde` et les poses de `components/blocks`.
- [x] Chaque ligne est rejouée côté MJ et côté joueuse dans le nouvel écran ; aucune fenêtre n'apparaît en double, aucune ne manque.
- [x] Une demande faite à un PJ se répond des deux côtés ; un monstre ne demande rien à personne.
- [x] `npm run typecheck && npm run lint && npm run test` passent. (28 décembre : types, lint et tests unitaires ; la suite d'intégration contre la base n'a pas été relancée.)

**Dépend de.** V4-158, V4-162, V4-163 (le relevé se fait avant, le contrôle après).

**Ce qui a été fait** (à remplir à la clôture).

*Second temps, premier passage à l'écran (13 décembre 2026).* Rejoué dans le Banc d'essai sur un combat préparé (un gobelin, deux PJ, deux cases de mur, deux abris partiels, deux cases de terrain difficile, une sauvegarde « Toile d'araignée » demandée à Testeuse A), écran du MJ à 1388 × 794 et téléphone de la joueuse (iPhone 13). Combat effacé ensuite.
- Sauvegarde demandée (ligne 25) : côté MJ, le bandeau doré sous le plan et la pastille « à répondre » de l'ordre du tour ; « Répondre à sa place » ouvre la fenêtre, le dé de la table 15 donne « Toile d'araignée : 16 — réussie (réponse saisie par le MJ) ». Côté joueuse, une seule feuille en bas (Lancer, J'ai un vrai dé, Laisser le MJ saisir), jamais en double ; un 9 saisi donne « 10 — ratée » et pose l'état. ☑ / ☑
- Attaque ciblée avec abri lu sur le plan et dé de la table (ligne 39, MJ) : « Abri partiel · lu sur le plan · Ignorer », dé 14 → « 14 (dé de la table) + 4 = 18 », l'action du gobelin se marque dépensée. ☑ côté MJ.
- Barre du haut, « ··· » des corrections rares, peinture des obstacles (lignes 46, 49) : affichés et ouverts côté MJ. La joueuse voit les cases peintes et leur légende sur son plan.

Trois défauts trouvés et corrigés dans la même PR :
1. En peinture, la barre des sortes passait sur trois lignes et écrasait le plan (on ne voyait plus les cases à peindre). Elle remplace maintenant les boutons du plan, sur une ligne qui défile ; la consigne de peinture prend la place de l'aide.
2. Le texte sous le plan passait sous le bandeau des demandes. Dans l'écran de bataille, il tient sur une ligne (le texte entier au survol), et le plan garde au moins 6 rem.
3. Le journal disait « 18 contre CA 16 — touché » alors que l'abri portait la CA à 18 : il donne maintenant la CA qui a tranché (abri, Bouclier compris), pour les attaques d'arme et de sort. Et un état de la SRD posé par une sauvegarde s'écrivait par sa clé anglaise (« subit : restrained ») : il se lit « Entravé ».

*Second passage (13 décembre 2026, après « Compléter d'abord »).* Combat préparé : Testeuse A au contact d'un gobelin, un abri partiel, deux cases de mur, une case de terrain difficile.
- Attaque d'un PJ depuis l'écran de bataille : **défaut trouvé et corrigé**. Le volet (MJ ou joueuse) jouait l'attaque du PJ comme au solo, sans cible, sans abri ni dé de la table. `FicheJouableSolo` reçoit `jetsALaTable` du volet de combat : attaques d'arme, à mains nues, en plus, sorts et attaques de sort passent par l'outil de dés ciblé, comme la fiche de la table. Rejoué au téléphone : « Cibler » Gobelin, dé de la table 15 → « 15 + 5 = 20, touché », puis « Lancer les dégâts · 2d6+3 » avec deux champs d6.
- Attaque d'opportunité (ligne 28) : le gobelin quitte l'allonge de Testeuse A. Chez elle, la feuille « Gobelin quitte ton allonge » (Frapper au passage, dé de la table) ; chez le MJ, la ligne dorée « attaque d'opportunité sur Gobelin · Répondre à sa place » et la même fenêtre. Le MJ répond avec le dé 12 : la feuille de la joueuse se ferme. ☑ / ☑
- Une sauvegarde et une offre ensemble (limite comblée) : la joueuse voit l'offre seule ; la sauvegarde vient après (« Plus tard » ou la réponse). ☑
- Abri en aperçu chez la joueuse, peinture sur le petit écran du MJ, dé de la table avec les pastilles des dégâts : limites comblées, couvertes par des tests (`obstaclesPlan`, `jetCibleOutil`, `feuillesOuvertes`).

Observé, sans correction ici : au fil du MJ, une ligne « effet » regroupe des changements d'une sauvegarde plus ancienne avec ceux d'un coup qui vient d'arriver (« Sauvegarde — Toile d'araignée · … · Gobelin : 7 → 0 PV »). À démêler dans un ticket à part.

*Troisième passage (13 décembre 2026, second « Compléter d'abord » : rejouer toutes les lignes).* Combat préparé : Testeuse A (Guerrière, Bénédiction tenue, une action préparée), Testeur B à 0 PV, un gobelin, puis un mage et un jeune dragon rouge ; écran du MJ à 1388 × 794 et téléphone (iPhone 13). Combat effacé, états des deux PJ remis comme avant.
- Rejoué et coché : invitation à l'initiative (24), concentration d'un monstre et d'un PJ en pastille, croix du MJ (29, 31), jets contre la mort (32), Se tenir prêt et son rappel (33, 34), actions communes (35), sorts et souffle d'un monstre, recharge « à recharger » (37, 38), déplacer son jeton (43), états (45), PV, caractéristiques, ajout, liste des combats, anneaux (46 à 51), lumière (53), relance d'Inspiration héroïque sur un test raté (54).

Défauts trouvés et corrigés dans la même PR :
1. La concentration ne se voyait plus dans le volet : pastille « Concentration · sort » dans la capsule des états, avec sa croix côté MJ (PJ et monstre).
2. Les jets contre la mort n'avaient pas de place dans le volet : bloc en tête du volet, « Jet de mort » ou le d20 jeté à la table.
3. Une action préparée ne se rappelait que dans « En attente » : ligne du bandeau doré et fenêtre (« Décider »), « Pas encore » l'écarte pour ce tour. Seul le MJ la déclenche, comme avant.
4. Pendant les jets d'initiative, le MJ n'avait aucun moyen de saisir celle d'un PJ (le « … » de l'ancienne ligne n'existe plus) : « En attente » liste les PJ attendus, avec « Lancer pour sa part » et le dé de la table (le serveur ajoute le modificateur ; route `roll-initiative`, champ `natural`).
5. Le journal de bataille lisait le fil replié du solo : la ligne du tour mêlait au combat des effets d'un combat fini (l'observation du second passage). Il lit maintenant le fil déplié (`deplie=1`) : chaque effet garde son heure. Les jets contre la mort (notes du monde) y figurent aussi.
6. Le volet du MJ et la fiche du téléphone écrasaient leurs onglets (Actions, Sac…) à zéro : le volet défile en entier. Sur téléphone, le plan débordait sous « Plan ▾ » : il tient dans son panneau.
7. « + Créature » poussait l'écran et écrasait le plan : il s'ouvre en fenêtre.
8. Deux jetons voisins mêlaient leurs noms : le nom d'un jeton trop proche d'un autre se tait, sauf s'il est actif, choisi ou survolé.
9. La ligne « Se tenir prêt » ouverte écrasait son nom : les contrôles larges passent dessous.
10. Textes anglais : les sorts d'un monstre s'affichaient par leur clé (« fireball ») et les types de dégâts en anglais (« Slashing », « Dégâts : 55 (fire) ») ; ils se lisent « Boule de feu », « tranchants », « (feu) ».

Pas rejoué, faute d'un personnage de test qui ait le geste (les comptes de test sont une guerrière et un clerc de niveau 1, et on ne crée pas de compte) : fenêtres de jet (26), réactions à un événement (27), jet de concentration d'un PJ touché (30, couvert par les tests de V4-168), se libérer d'une zone (36), poser une zone et zones qui durent (40, 41), déplacement forcé et téléportation (42), créature convoquée (44), pastilles de classe (52), « Dans l'aura de… » (53). Ces gestes passent par des composants qui n'ont pas changé de forme (outil de dés, fenêtres de V4-162) ; à rejouer avec un personnage de plus haut niveau, à la fin du backlog V4 comme les autres vérifications de l'auteur.

*Quatrième passage (20 décembre 2026).* Deux personnages d'essai créés pour la séance, puis effacés (une ensorceleuse de niveau 5 pour Testeuse A, un paladin pour Testeur B ; aucun compte neuf), contre un mage : écran du MJ à 1388 × 794 et téléphone (iPhone 13). Rejoué et coché des deux côtés : fenêtre de jet Bouclier (26), Contresort contre la Boule de feu du mage (27), concentration d'un PJ touché (30), se libérer de la Toile (36), poser une zone et zones qui durent (40, 41), Foulée brumeuse (42), destrier convoqué (44), pastilles de métamagie et cibles (52), aura de protection (53).

Défauts trouvés et corrigés dans la même PR :
1. L'onglet Magie du volet plantait sur les fiches traduites en version 1 : la lecture des blocs par clé les met à niveau (`upgradeBlockRows`), comme les autres lectures.
2. Le volet n'avait pas les capacités du personnage (Foulée brumeuse, convoquer le destrier, Imposition des mains) : `ActivationsPanel` y est, construit de la même façon que sur la fiche (`activationsDeLaFiche`), et ses noms sont en français.
3. Poser une zone échouait (« marque » de plus de 40 caractères) : la marque de la zone posée est courte.
4. Le journal donnait les sorts d'un PJ et le sort contré par leur clé anglaise (« fireball ») : « Boule de feu ».
5. La demande de concentration s'intitulait « Résiste à Concentration de… » : elle dit « Concentration · sort ».
6. Le journal du MJ ne montrait pas les notes du combat (sort du mage en attente d'un Contresort, son résultat, une correction à la main) : elles y sont, pour le MJ seulement, à leur heure.
7. « Se libérer » était enfoui dans les gestes du MJ : il est en tête du volet ; et « restrained tombe » se lit « Entravé tombe ».
8. La console se remplissait de « Formule d'activation illisible » pour `{slot.level}`, `{amount}`, `{class.level}` (des nombres connus seulement au lancer) : ils ne sont plus signalés.
9. L'aura de protection ne se dessinait pas sur le plan : cercle pointillé doré et légende « Aura de protection · nom · 3 m » (9 m au niveau 18), chez le MJ et sur le téléphone, et son rayon dans « Zones et effets ».
10. Un sort d'attaque lancé depuis la fiche (Trait de feu) ne pouvait pas viser : il passe par l'attaque de sort ciblée, avec ses pastilles de métamagie, et l'emplacement n'est dépensé qu'une fois.
11. Les sorts mineurs ne montaient jamais avec le niveau (Trait de feu 1d10 au niveau 5) : le moteur lit le niveau du personnage pour l'axe `character_level` et le palier atteint le plus haut de la table (2d10 de 5 à 10), à la table comme au solo.

Observé, sans correction ici (données d'import, pas l'écran) : la carte du destrier affiche « 1d8 + {slot.level} » et Soins « 1d8 + {spell_mod} » non résolus ; la liste de sorts du mage contient la clé « shield » non traduite ; une activation qui échoue après avoir dépensé l'emplacement ne le rend pas. Restent à rejouer à l'écran les lignes « placé » ajoutées au relevé (personnages de plus haut niveau), à la fin du backlog V4 avec les autres vérifications de l'auteur.

*Cinquième passage (28 décembre 2026).* Combat d'essai sur le Banc d'essai (un moine 17 / occultiste 3, une rôdeuse 5, un dragon rouge adulte, deux gobelins, un lieu à pièges), effacé ensuite ; aucun compte neuf. Toutes les lignes encore « placé » sont rejouées et cochées : chute, Vigilant, lumière d'une créature et son halo, action restante, objets jetés, Paume vibratoire, Se dégager, actions légendaires, pièges, Savoir du chasseur, lien de perception, affliction.

Défauts trouvés et corrigés dans la même PR :
1. Une action jouée par une joueuse sur la ligne d'un allié (Aider) ne s'écrivait pas au journal, refusée par la RLS : elle s'écrit sur sa propre ligne. « Annuler » saute une entrée sans état d'avant.
2. La fiche ouverte dans le volet restait sur les anciens PV et états après un coup : elle se relit quand la ligne de combat change.
3. Paume vibratoire n'avait pas sa place chez la joueuse : pose et « Achever » sont sur sa fiche, sans la carte générique en double.
4. Vigilant : l'offre ne se montre plus quand il n'y a rien à échanger.
5. Un objet posé (chausse-trappes, Arme spirituelle) n'est plus proposé comme une créature alliée à faire agir.
6. Savoir du chasseur ne se voyait pas au téléphone : il est dans « Zones et effets » ; le bandeau de Perception transférée se met à jour sans recharger.
7. L'attaque à mains nues manquait au volet ; l'aide « Décris ton personnage… l'IA » n'y a pas sa place et disparaît à la table.
8. Libellés : « Dégâts », « Torche allumée », « Flamme soufflée » et les marques des monstres en français ; un nom long de rangée tient sur deux lignes ; un modificateur à deux chiffres (+14) et des PV à trois chiffres tiennent dans leur place.
9. Sur téléphone, la feuille « Ma fiche de combat » n'écrase plus ses onglets ; le journal suit la dernière entrée.

Les restes notés au quatrième passage sont réglés :
- une activation qui échoue avant d'avoir joué un effet rend ce qu'elle a coûté (`paiementDActivation.ts`) ;
- la carte du destrier chiffre « 1d8 + niveau du sort », le niveau étant relu dans ses PV maximum (`niveauDuConvoque`) ; des PV corrigés à la main laissent la formule telle quelle ;
- Soins affiche et prépare « 2d8 + 3 » (`chiffrerLeTexteDeFormule`) ;
- le sort « Bouclier » d'un monstre se lit dans sa fiche `shield-spell` et non dans celle du bouclier porté (`cleDeFicheDuSort`).

Ces quatre derniers points sont couverts par des tests unitaires, pas rejoués à l'écran. La barre de peinture du plan, que V4-209 et V4-210 refont, n'est pas touchée ici.

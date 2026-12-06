# V3.2 — 9. L'écran de jeu : rail de jeu, volet de consultation, personnes, combat

**Décision :** [ADR 0120](../adr/0120-l-ecran-de-jeu-rail-volet-et-personnes.md)

Demandé le 26 novembre après la partie test avec Mabelle ; maquettes validées le 27 : écran entier <https://claude.ai/artifact/PVTf6Lvj167TpHx43vFzPA>, volet d'une personne et matrice <https://claude.ai/artifact/WBb2ad4MJytXezSDnQmUzs>.

**Ordre :** lot 1 (V3.2-55 à 58) et lot 3 (V3.2-59), sans migration ; les petits correctifs (V3.2-69 à 71) ; lot 2 (V3.2-60 à 65), après V3.2-15 et V3.2-49 pour ce qui en dépend ; lot 4 (V3.2-66 à 68), après son ADR.

---

## Lot 1 — Le rail de jeu et le volet de consultation

### ☑ V3.2-55 — En jeu, le rail devient le rail de jeu · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

- Sur `/joueur/solo` (ordinateur), `PlayerShell` remplace ses destinations par : Quitter (vers Personnage), puis un emplacement que la page remplit par un portail (Quêtes, Changements, Wiki, Règles, Notes, puis les présents), puis Réglages (apparence), l'atelier pour qui administre, et la dalle du dé. Chat et Prochaine session disparaissent en jeu.
- Les présents : six visages au plus, rangés par distance (au contact, proche, loin), esquisses en pointillés, puis « +x » qui ouvre la liste groupée dans le volet. Rail déplié : nom et attitude perçue à côté de chaque visage.
- Le repli du rail (204 ↔ 64 px) et son animation restent ceux de `Rail.tsx`.
- `/mj/distance` et `/joueur/distance` ne changent pas (ADR 0103).

**Critères d'acceptation**
- [ ] Sur la page solo, le rail ne montre plus Chat ni Prochaine session ; Quitter ramène à Personnage.
- [ ] Huit présents : six visages puis « +2 ».
- [ ] Une page solo sans personnage garde un rail avec Quitter.

**Fait.** `PlayerShell` laisse, sur `/joueur/solo`, une ligne Quitter et un emplacement ; `RailJeu.tsx` le remplit par un portail (`FournisseurRail` repose l'état replié, qu'un portail ne traverse pas). `rondsDuRail` (`lib/ui/railJeu.ts`, testé) range et coupe les visages. Les entrées et les visages ouvrent le volet par `basculerVolet` de `SoloShell`. Huit présents : six visages et « +2 » (test).

### ☑ V3.2-56 — Le volet de consultation · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

- La colonne gauche de `SoloShell` devient un volet de 380 px, fermé à 0 px, animé en 320 ms (deux bornes `minmax()` de même forme, piège noté dans le code). Fermé, le fil prend toute la largeur.
- Le volet montre l'entrée choisie dans le rail, sans onglets : un titre, un bouton de fermeture. Un second clic sur l'entrée active le ferme. Il reste ouvert pendant les tours.
- L'ancienne bande du Monde replié n'existe plus sur la page solo (le rail porte les présents).

**Critères d'acceptation**
- [ ] Clic sur Quêtes : le volet s'ouvre sur les quêtes ; second clic : il se ferme et le fil s'élargit.
- [ ] Le choix ouvert/fermé survit à un rechargement (même clé `localStorage` que l'ancien pli du Monde) ; l'entrée, elle, repart sur Wiki.

**Fait.** `SoloShell` : quand la page passe `railJeu` et que l'emplacement existe, colonne gauche `minmax(380px,380px)` ↔ `minmax(0px,0px)` en 320 ms, contenu à largeur fixe (`inert` une fois fermé), barre de titre et ×. `ColonneMonde` perd ses onglets (`voletDeJeu` dans le contexte). Le MJ à distance, sans emplacement, ne change pas.

### ☑ V3.2-57 — Les fiches et les règles se lisent en entier dans le volet · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

- Une fiche du wiki choisie dans le volet s'affiche en entier dans le volet, avec le même corps de fiche que `/joueur/wiki/[slug]` (lecture seule, vue joueur), au lieu de l'extrait et du lien qui faisait quitter la partie.
- Une règle (onglet Règles, ou renvoi cliqué dans le fil) s'affiche dans le volet par la route `/window` des règles, comme `PanneauRenvoi`.
- Un bouton « retour » ramène à la liste. Aucune requête au rendu de la page : la fiche se charge au clic (`docs/CABLAGE.md`).

**Critères d'acceptation**
- [ ] Ouvrir Mabelle depuis le Wiki du volet n'ouvre aucune autre page.
- [ ] Un renvoi de règle dans le récit s'ouvre dans le volet.

**Fait.** `SoloShell` capture les clics sur les liens de l'écran de jeu (`cibleDepuisAdresse`, testé : fiche ou règle de CE monde, sans requête ni sous-chemin ; Ctrl, Maj et la molette gardent leur sens) et ouvre `VoletLecture`. Fiche : nouvelle route `app/api/worlds/[worldSlug]/joueur/entities/[entitySlug]` (paramètres validés par Zod, session exigée, `getPlayerEntityDetail` pour CE compte, découverte « detailed » comme la page), rendue par `PublicEntityBody`. Règle : la route `/window` existante, rendue par `RuleEntryView`. Les liens de la fiche lue s'ouvrent à leur tour dans le volet. **Test à l'écran du 27 novembre** (Testeuse A, en local) : rail, volet, fiche et règle lues en entier, second clic qui ferme : bons. Corrigé ensuite : les liens de règle sans « joueur » (`/m/<monde>/regles/<clé>`, actions de la fiche, équipement d'une classe) faisaient quitter la partie ; la liste des règles disait « Aucune règle trouvée » pendant le chargement ; une recherche laissait les catégories repliées. Pas encore vus : la date dans le bandeau et les visages (le Banc d'essai n'a pas de scène). **Manque** : le test d'intégration RLS de la nouvelle route (elle ne fait que réutiliser la lecture de la page du wiki, déjà couverte).

### ☑ V3.2-58 — Les notes dans le volet · `S` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 27 novembre ; reste à vérifier à l'écran**

- L'entrée Notes ouvre dans le volet une prise de notes simple de la partie, au lieu de la page Notes.

**Critères d'acceptation**
- [ ] Écrire une note pendant la partie sans quitter l'écran de jeu.

**Fait** (retour de l'auteur, 27 novembre : l'entrée Notes menait à la page Notes, avec l'ancien rail). L'entrée Notes ouvre le volet sur le cahier complet (`VoletNotes.tsx`, éditeur chargé à l'ouverture), lu par `/api/worlds/[worldSlug]/joueur/notes` (Zod, session exigée, `loadNotebookWorkspace` de CE compte).

---

## Lot 3 — La date

### ☑ V3.2-59 — La date et la saison, dans le bandeau et pour l'IA · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre**

- Le bandeau affiche jour de la semaine, jour, mois, année et saison avant l'heure, quand le calendrier du monde a une date du jour à la précision du jour (`calendar.currentDate`) ; sinon rien (comportement actuel de `sceneDateLabel`).
- `formatDate` gagne un vocabulaire de saison (d'après le mois et l'hémisphère du calendrier, ou la saison de la météo).
- La même date entre dans le contexte du tour de l'IA, à côté de la météo (`describeWeatherForAi`).

**Critères d'acceptation**
- [x] Tests du noyau : « jeudi 14 brumaire 1247, automne » (`season.test.ts`).
- [x] Le contexte du tour porte la date ; sans date du jour, il n'en invente pas (`turnContext.test.ts`).

**Fait.** La date du bandeau existait déjà (`sceneDateLabel`) ; `dateWithSeason` (`src/core/weather/season.ts`, testé) y ajoute la saison que la météo de la scène connaît déjà. Le contexte du tour remplace « jour N » par la date du calendrier quand il en a une (`dateLabel`, lue sur le calendrier déjà chargé pour la météo) ; la saison y est déjà, dans la ligne météo. Aucune lecture de plus. `formatDate` n'a pas eu besoin d'un vocabulaire de saison.

---

## Lot 2 — Le volet d'une personne

### ☑ V3.2-60 — Le volet d'une personne : portrait, état, humeur · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 5 décembre ; reste à vérifier à l'écran**

- Clic sur un visage du rail : le volet montre cette personne. En tête, l'anneau-jauge de 116 px avec le portrait du wiki dedans (initiales sinon), le nom pour la table, puis l'état physique (indemne vert, blessé jaune, en sang rouge, à terre gris, jamais les PV), les conditions visibles et l'humeur visible.
- Lien vers sa page du wiki (dans le volet, V3.2-57).

**Critères d'acceptation**
- [x] Mabelle indemne : pastille verte, aucun chiffre de PV dans la réponse du serveur (`src/core/rules/etatVisible.test.ts` ; la scène n'envoie que le mot).

**Première étape** (retour de l'auteur, 27 novembre : un clic sur un visage ouvrait la liste Présents). Un visage du rail, ou une carte de Présents, ouvre `VoletPersonne.tsx` : anneau d'attitude perçue de 116 px avec les initiales, nom, distance, humeur de scène, « Envers toi » en mots, puis la page du wiki en entier (vue joueur). Second clic sur le même visage : le volet se ferme. La scène porte désormais le slug de chaque présent (`loadSceneView`). **Reste** : portrait dans l'anneau, état physique et conditions, barres continues (V3.2-61), fiche et psyché découvertes (V3.2-62, 63).

**Fait le 5 décembre.** Le portrait du wiki dans le cercle intérieur de l'anneau (les initiales dessous, en repli). L'état visible en pastilles : la blessure en un mot (`etatVisible`, mêmes seuils que la vue du combat) et les conditions du SRD qu'on voit (pas Invisible, pas les marqueurs internes), puis l'humeur de scène. La scène solo lit pour cela deux choses de plus, groupées : les portraits des présents et la dernière ligne de combat de chacun dans la partie (`listLatestCombatLinesForEntities`). Les PV restent au serveur.

**Écarts.** Hors combat, la blessure est celle du dernier combat de la partie : rien ne soigne encore un PNJ après coup (un repos, un soin), il reste « en sang » tant qu'un autre combat ne le reprend pas. Sans combat passé : indemne. Une fiche de personnage blessée hors combat (état de jeu) n'est pas lue ici.

### ☑ V3.2-61 — « Envers toi » : barres continues avec zone floue · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 5 décembre ; reste à vérifier à l'écran**

- Le serveur envoie, pour chaque axe perçu, la valeur perçue arrondie à 5 et une largeur de flou ; jamais la valeur ressentie (règle 5).
- Sept barres continues, zone floue autour du curseur ; l'attirance toujours affichée (« rien de perceptible » sinon) ; « T'appelle » (`known_as`).

**Critères d'acceptation**
- [x] Test : un PNJ qui feint l'amitié envoie la valeur feinte arrondie, et aucune trace de la vraie (`src/core/psyche/enversToi.test.ts`).

**Réalisé.** `enversToi` (`src/core/psyche/enversToi.ts`) : pour chaque axe, la valeur perçue (façade d'abord) arrondie à 5, le flou et le mot de la bande ; un axe jamais touché est inconnu ; l'attirance seulement positive. La scène solo (`loadSceneView`) l'envoie avec chaque présent, avec « T'appelle » (`knownAs` du bloc Relation du présent envers le personnage, seulement s'il est lisible d'une personne qui joue : une lecture groupée de plus). `EnversToi.tsx` dessine les barres (dégradé des crans pour l'amitié, rose pour l'attirance, pointillés pour l'inconnu), planche « Volet d'une personne » du catalogue Solo.

**Écarts.** Le flou est fixe (±15) : rien ne le règle encore (la Perspicacité du personnage, l'habitude de la personne pourraient le resserrer). « T'appelle » ne se montre que si le bloc Relation du PNJ est visible des joueurs ; un bloc réservé au MJ le cache, en attendant que V3.2-64 le note quand il est entendu.

### ☑ V3.2-62 — Fiche, inventaire et magie découverts · `M` · sans modèle IA · Modèle conseillé : Opus — **après V3.2-49**

- La fiche (allégée ou complète) ne montre que les facettes découvertes, « ? » pointillé sinon ; elle passe en tête pendant un combat.
- Classe d'armure estimée d'après l'armure vue, resserrée par les attaques du personnage. Jamais PV max, FP, ressources restantes.
- Inventaire vu, bourse en mots ; sorts vus (« sait lancer des sorts »), nommés sur un jet d'Arcanes dont le moteur fixe le DD.

**Critères d'acceptation**
- [x] Garde en cotte de mailles et bouclier : « CA 18 », sans jet (`facetDiscoveries.test.ts`, `ficheDecouverte.test.ts`).
- [x] Aucune facette non découverte dans la réponse, même vide (`facets.test.ts` : sans la facette `purse`, ni montant ni mot).

**Réalisé.** `src/core/rules/ficheDecouverte.ts` : `caEstimee` (règles 2024 : armure lourde exacte, intermédiaire Dextérité plafonnée à +2, légère ou sans armure Dextérité entière, bouclier en plus ; « 11 + ? » tant que la Dextérité est inconnue), `texteCa`, `bourseEnMots` (vide, maigre, bien garnie, rebondie). `readNpcDisplayView` envoie `acText` (la CA découverte d'abord, sinon l'estimation d'après les objets portés et vus qui renvoient à une fiche d'armure, une lecture groupée `resolveEquipmentData`) et `purseWords` ; plus jamais les PV. Une attaque ciblée sur un PNJ révèle sa facette `ac` (`revealAcFromAttack`, liée au tour : « Annuler ce tour » la retire) : le fait du tour la disait déjà. La Médecine ne révèle plus que la Constitution, jamais les PV. En combat, la page du PNJ passe avant « Envers toi » dans le volet, et sa fiche découverte en tête de la page.

**Écarts.** Les sorts : un PNJ ne lance encore aucun sort en solo, rien ne peut donc être « vu » ; la partie magie part dans V3.2-147. Un PNJ sans armure vue n'a pas de CA estimée (« CA ? ») : une armure naturelle ou un sort ne se devinent pas à l'œil. Les autres ressources (FP, emplacements, PV max) ne sont toujours pas envoyées.

### ☑ V3.2-63 — La psyché découverte · `M` · sans modèle IA · Modèle conseillé : Opus — **après V3.2-49**

- Tempérament (6 pôles), Convictions (7), Aspirations, Lignes et limites, Façon de parler, Ses liens, Ce qui a changé son attitude : seulement les éléments découverts, chacun avec « comment tu le sais » au survol.
- Facettes de psyché dans la table de V3.2-49 (ADR 0120 §7).

**Critères d'acceptation**
- [x] Une aspiration cachée n'apparaît qu'après un jet de Perspicacité réussi (`psycheDecouverte.test.ts`, `checkClues.test.ts`, `facetDiscoveries.test.ts`) ; l'aveu part dans V3.2-154.

**Réalisé.** `src/core/psyche/psycheDecouverte.ts` : les facettes de psyché (`pole:<clé>`, `worldview:<clé>`, `aspiration:<id>`, `line:<rang>`, `limit:<rang>`, `speech`), acceptées par `isFacetKey` (aucune migration : le `check` de la table les admet déjà). `psycheRevealedByInsight` : un jet de Perspicacité réussi fait percevoir le trait de tempérament le plus marqué ; à 5 de marge, l'aspiration la plus forte qu'il cache ; à 10, une conviction et une ligne. La narration le reçoit comme indice (« aspire en secret à : … »). `readNpcPsycheView` (solo seulement) construit la vue : seulement les facettes découvertes, chacune avec « comment tu le sais » tiré du tour qui l'a fait découvrir (« Jet réussi : Sagesse (Perspicacité) », « Remarqué pendant le récit »), une lecture des facettes avec leur tour (`listFacetSources`). `PublicPsycheView` l'affiche sous la fiche découverte, dans le volet comme dans le wiki solo : Tempérament, Convictions, Aspirations, Lignes à ne pas franchir, Limites, Façon de parler ; la source au survol (et dite aux lecteurs d'écran).

**Écarts.** L'aveu (un PNJ qui confie une aspiration) et « Ce qui a changé son attitude » partent dans V3.2-154. « Ses liens » restent ceux que la page montre déjà par la visibilité de ses relations : pas encore de facette `link:<id>`. Un bloc de psyché lisible des joueurs reste rendu par ses propres blocs ; la vue découverte n'y ajoute que ce qui est découvert.

### ☑ V3.2-64 — Ce que l'IA observe, le moteur l'enregistre · `M` · **avec** modèle IA · Modèle conseillé : Opus

- La sortie structurée du tour gagne des observations (façon de parler, objet vu, émotion visible, humeur de scène) ; le moteur les confronte au wiki, écrit les facettes découvertes et l'humeur dans `scene.disposition` ; ce que le wiki n'a pas passe par `ai_proposals`.
- Aux tours suivants, l'IA reçoit les observations comme faits établis.

**Critères d'acceptation**
- [x] Une observation contraire au wiki est refusée et journalisée (`narratedItems.test.ts` : une arme absente ou un objet caché, `ai_proposals` `rejected` avec sa raison).

**Réalisé.** La sortie du tour gagne `observations` (trois au plus : `speech`, façon de parler ; `emotion`, émotion visible), bornées aux présents. `appliquerObservations` (`src/server/services/observations.ts`) : l'émotion devient l'humeur du présent ou de l'esquisse dans la scène (`disposition`, `avecHumeurs`) ; une façon de parler que le bloc `personality` connaît déjà est découverte telle que le wiki la dit (facette `speech`, nouvelle), sinon elle devient une note du monde (`ai_proposals`, relisible dans Changements). L'objet vu reste `npc_item` (V3.2-54), désormais confronté à la fiche avant tout ajout (`jugerObjetVu`) : un objet déjà là, même nommé autrement, est découvert ; caché ou arme absente, il est refusé et journalisé, sans rien montrer (le refus trahirait l'objet). Aux tours suivants, chaque présent porte « déjà remarqué, fait établi » : humeur, objets découverts, façon de parler entendue (`remarquesDesPresents`, une lecture des facettes de plus par tour). Tout est lié au tour : « Annuler ce tour » retire facette et note et restaure la scène.

**Écarts.** L'humeur de scène générale (de la pièce, pas d'un présent) n'existe pas encore : seule l'humeur de chaque présent est retenue. Une façon de parler que le wiki connaît n'est pas comparée au texte de l'IA (le code ne juge pas le sens d'une phrase) : le wiki l'emporte, l'observation ne fait que la découvrir. Au passage, l'article en tête d'un nom d'objet n'avale plus le début d'un mot (« Lettre », « Lanterne »).

### ☑ V3.2-65 — L'orientation dans la personnalité · `S` · sans modèle IA · Modèle conseillé : Opus — **fait le 5 décembre**

- Le bloc `personality` gagne trois champs facultatifs : orientation sexuelle, romantique, relationnelle (liste fermée plus texte libre). Le moteur plafonne l'attirance d'un PNJ envers un personnage qui n'y entre pas ; le narrateur la reçoit.
- Le défaut d'un PNJ généré : **vide, tiré à graine fixe quand le moteur en a besoin, puis toujours le même** (choix de l'auteur, 29 novembre).

**Critères d'acceptation**
- [x] Tests du noyau : l'attirance plafonne pour un personnage hors orientation (`src/core/psyche/orientation.test.ts`).

**Réalisé.** L'orientation vit dans la facette `intimacy` de V3.2-40 (`intimacy.orientation`), qui remplace le champ « attirance (genres) » prévu là-bas. Sexuelle et romantique : des genres en pastilles (femmes, hommes, personnes non binaires), « Personne », ou « Non précisée » ; relationnelle : exclusif, couple ouvert, polyamour, sans couple ; chacune avec une nuance libre (`src/core/psyche/orientation.ts`). Non précisée, l'attirance est tirée à graine fixe d'après l'identifiant de la fiche et le genre lu sur ses pronoms, sans rien écrire en base. `addAttitudeEvent` arrête à la bande neutre (11) une attirance qui monte quand la cible n'entre ni dans l'attirance sexuelle ni dans la romantique (une lecture groupée, seulement quand l'attirance monte). Le narrateur reçoit l'orientation de chaque présent adulte dans les secrets du MJ (ADR 0117).

**Écarts.** Un genre inconnu (aucun pronom choisi, ou seulement « iel » pour la personne elle-même) ne se tire pas : rien n'est plafonné. Les effets d'intrigue qui écrivent une attitude d'un bloc ne passent pas par ce plafond.

---

## Lot 4 — Le combat

### ☑ V3.2-66 — ADR : le moteur ouvre un combat en solo · `M` · sans modèle IA · Modèle conseillé : Opus — **ADR 0121 accepté le 27 novembre ; ouverture codée, reste à vérifier à l'écran**

- Qui entre, de quel côté, contre qui : décidé par le moteur d'après les relations, le rôle et le courage ; l'IA raconte. Initiative par `rollInitiativeCheck` (cible de modificateur `initiative`, fil « Rendre jouables les 7 règles partielles »).

**Vu à la partie test du 27 novembre** : trois attaques contre Mabelle, aucune n'a touché ni raté. Hors combat, `loadTargets` donne `ac: null` à un présent ; sans CA, pas de verdict ni de dégâts.

**ADR 0121.** Une attaque contre un présent ouvre le combat d'office (choix de l'auteur) ; une attaque surprise suit la règle 2024 (désavantage à l'initiative de qui est surpris). Un PNJ n'en ouvre un que par une proposition validée. Les camps sortent d'une fonction pure `campsDuCombat` (amitié et dette à la bande « fort », garde contre l'agresseur, courage et archétype pour qui reste hors du combat), recalculée à chaque fin de round. Participants par `addEntityParticipant`, surprise au désavantage.

**Critères d'acceptation**
- [x] Tests du noyau (`src/core/rules/combatCamps.test.ts`) : `campsDuCombat` range la cible et ses proches d'un côté, l'agresseur et les siens de l'autre ; un garde rejoint le défenseur ; un enfant reste hors du combat ; un présent loin n'entre pas au premier round.
- [ ] Une attaque contre un présent crée le combat, ses participants avec CA et PV, et pose `activeCombatId` ; l'attaque touche ou rate contre la CA de la fiche allégée. *(codé, reste à vérifier à l'écran)*

**Fait.** `ouvrirCombatSolo` (`src/server/services/soloCombatOpening.ts`) : appelé par `proposeIntentRequest` quand l'attaque vise un présent de la scène, hors combat, par un administrateur du monde (la personne qui joue en solo). Trois lectures groupées (attitudes envers l'agresseur et la cible, tempéraments), les camps, la surprise (`surprisDuCombat`, désavantage à l'initiative), les participants (`addEntityParticipant`), toutes les initiatives lancées par le serveur, le combat en cours et `activeCombatId`. La CA de la cible devient le DD de l'attaque ; le fait « Le combat commence : … Pris par surprise : … » passe en tête des faits du jet, pour le récit. `initiativeForParticipant` lit désormais la Dextérité du `statblock` d'un PNJ sans fiche de personnage (avant : 0, à la table du MJ aussi). « Annuler ce tour » retire le combat ouvert par l'attaque (`combat_opened_id`, `turnUndo.ts`).

**Reste.** L'initiative du personnage est lancée par le serveur en attendant sa pastille (V3.2-68) ; une demande d'attaque abandonnée avant le jet laisse le combat ouvert ; un agresseur caché n'est pas encore lu (surprise « tous ») ; les PNJ jouent leur tour avec la tactique fixe (V3.2-73). Le combat se clôt seul depuis V3.2-74.

**Remise à jour du 29 novembre.** L'ADR est accepté et l'ouverture est codée : ticket terminé. L'initiative du personnage part avec V3.2-68 ; la demande d'attaque abandonnée et l'agresseur caché suivent le chantier du combat à l'écran (V3.2-67, 68).

**Restes codés le 6 décembre.** *La demande abandonnée* : une demande qui avait ouvert un combat sans qu'aucun dé ne roule (le jet d'initiative de V3.2-68, ou l'ancienne attaque d'ouverture), remplacée par un autre geste ou jouée « sans jet », retire ce combat et la scène l'oublie (`retirerCombatNonEngage`) ; le journal le dit. Le retrait passe avant toute nouvelle ouverture, qu'un combat fantôme bloquait. Un combat déjà engagé (initiative lancée) n'est jamais retiré ainsi. *L'agresseur caché* : `agresseurCache` (noyau, testé) lit l'état Caché ou Invisible du personnage (clé ou nom français), ou une Discrétion réussie à son dernier geste encore vivant ; caché, il surprend tout le camp d'en face, et le fait d'ouverture le dit (« frappant depuis sa cachette »). Coût : deux lectures de plus à l'ouverture d'un combat, aucune par tour.

### ☑ V3.2-67 — Le combat dans le rail · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 5 décembre**

- L'entrée Combat passe au rouge, pulse et ouvre le volet sur le combat ; historique des combats, déroulé round par round. Contour rouge autour de la zone de jeu ; pastille d'état dans le bandeau ; distances en mètres.

**Fait.** Noyau testé : `src/core/rules/combatSoloVue.ts` (`vueDuCombatSolo` : ordre d'initiative, qui joue, camps vus depuis le personnage, blessure en un mot, conditions, distance en mètres depuis la position du plan ou la zone traduite en mètres ; jamais les PV, et les participants cachés n'en sortent pas, règle 5) et `src/core/rules/derouleCombat.ts` (`derouleDuCombat` : le journal d'un combat regroupé en rounds de 6 s, tours annulés exclus). Les tours des PNJ portent désormais `combat_id` et `combat_fini` dans le journal. Serveur : `soloCombatVolet.ts` (réservé au personnage du joueur) derrière deux routes `GET /api/campaigns/[id]/solo/combats` et `.../combats/[combatId]`, lues au geste. La route du fil rend aussi `combatId` (déjà dans la scène lue, aucune requête de plus) : l'entrée Combat du rail passe au rouge et pulse, la zone de jeu se cerne de rouge, une pastille « Combat en cours » s'affiche dans le bandeau et ouvre le volet ; le volet se relit quand un combat commence, finit, ou quand le fil s'allonge pendant le combat. Le volet d'une personne met la fiche en tête dès que le fil voit le combat, sans attendre un rechargement.

**Écarts.** Les combats finis avant ce ticket n'ont pas de déroulé (leurs tours ne portaient pas l'identifiant du combat) : le volet le dit. Sans plan d'espace, la distance est la zone (« au contact (1,5 m ou moins) », « à portée (9 m ou moins) », « au loin (plus de 9 m) »).

### ☑ V3.2-68 — L'initiative dans le fil · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 6 décembre**

- Pastille de jet d'initiative dans le fil (rangs des PNJ cachés tant qu'on n'a pas lancé), puis la carte « Ordre d'initiative ». Rounds de 6 s, économie d'action en pastilles.

**Fait.** Une attaque qui ouvre le combat pose d'abord une demande `initiative` (nouveau genre de `pending_request`, sans migration : `state` est un jsonb), qui porte l'attaque en `then` ; la pastille du fil la lance comme tout jet (volet, à la main ou depuis la fiche, le serveur lance le dé, règle 8 ; surprise : désavantage). `ouvrirCombatSolo` laisse vide l'initiative du personnage (`initiativeDuPj: "pastille"`). Le jet écrit son rang, le fait d'ouverture et la carte `initiative_order` (rangs sans les créatures cachées, `carteDInitiative`) ; le fil la montre sous le jet (`mapInitiativeOrder`). Puis, règles 2024, les PNJ plus rapides que le personnage jouent avant son attaque (`jouerTourDesPnj` avec `avantLePjSeulement`, sans changer de round, marqué `avant_le_pj` pour le déroulé) ; l'attaque n'est posée que s'il est debout et le combat en cours. Le volet Combat cache les rangs tant que le personnage n'a pas lancé, marque son tour à lui quand l'écran l'attend, et montre son économie d'action en pastilles (`economieEnPastilles`, d'après le budget de la scène). « Annuler ce tour » sur le jet d'initiative retire le combat et la demande qui y était liée (vaut aussi pour l'ancienne attaque d'ouverture).

**Écarts.** Un combat ouvert par un sort lance encore l'initiative du personnage côté serveur (le sort n'a pas de pastille de jet d'attaque). L'économie d'action se compte par action du personnage (le budget repart à chaque geste), pas encore par round.

### ☑ V3.2-73 — Le tour d'un PNJ en combat · `M` · **avec** modèle IA · Modèle conseillé : Opus — **tactique fixe codée le 27 novembre**

- ADR 0121, point 5. Le moteur construit la liste fermée des options du PNJ (attaquer telle cible avec telle action, se désengager, fuir, se rendre, esquiver, aider) ; l'IA en choisit une sous contrainte de schéma, avec une phrase de raison ; le moteur lance et applique ; l'IA raconte le round. Tactique fixe en secours (frapper qui l'a le plus blessé, sinon le plus proche).

**Critères d'acceptation**
- [ ] Tests du noyau : la liste des options suit la fiche et la zone ; un choix hors liste est refusé et la tactique fixe joue.
- [ ] `ai_usage_log` écrit à chaque choix, même en échec.

**Fait (sans modèle d'IA).** Les PNJ jouent comme la personne qui joue : jet d'attaque au d20 avec le bonus de leur fiche allégée, contre la CA de la cible, puis jet de dégâts s'ils touchent (critique sur 20 : dés doublés ; 1 naturel : raté). `src/core/rules/npcRolls.ts` (testé) lit les actions de la fiche (« Melee Attack Roll: +3 … (1d4 + 1) Bludgeoning damage ») et choisit la tactique fixe : viser le personnage d'abord, frapper au contact, s'approcher et frapper depuis « près », tirer de loin, sinon s'approcher, sinon esquiver. `src/server/services/soloNpcTurns.ts` (`jouerTourDesPnj`) les fait jouer après chaque tour du personnage en combat, dans l'ordre d'initiative, applique les PV par le même cœur que la table, avance le round et écrit les faits au journal (ligne du tour, récit). Vérifié à l'écran sur une copie locale : Mabelle s'approche, frappe Bram, rate ou touche, ses PV et ceux de Bram baissent, le round avance.

**Remise à jour du 29 novembre : terminé avec la tactique du moteur.** L'auteur a choisi le 28 novembre que le comportement des PNJ en combat reste décidé par le moteur (but et moral, ADR 0122, V3.2-74) ; le choix par l'IA dans une liste fermée (option C) est remis à plus tard, sans ticket tant que l'auteur ne le demande pas. Les deux cases ci-dessus portaient sur ce choix.

**Reste, hors de ce ticket.** Le choix par l'IA, plus tard ; se désengager, fuir, se rendre, aider ; un compagnon sans fiche allégée ne joue pas encore ; la zone affichée dans le rail ne suit le déplacement du PNJ qu'au rechargement.

### ☑ V3.2-74 — Moral et fin du combat · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre (ADR 0122)**

- ADR 0121, point 7, précisé par l'ADR 0122 (choix de l'auteur : option B, moral et but dans le combat). Test de moral à la moitié des PV ou quand un allié tombe (assurance, prudence, archétype) : fuite ou reddition. Le combat finit quand un camp n'a plus personne qui veut ou peut se battre ; `endCombat` le clôt.

**Critères d'acceptation**
- [x] Tests du noyau : un PNJ prudent fuit à la moitié de ses PV ; un camp vide termine le combat.

**Fait.** `src/core/rules/combatMinds.ts` (testé) : `butDeCombat` donne à chaque PNJ un but tiré de sa psyché (arrêter pour la garde, piller pour le malfrat ou l'égoïste, défendre un ami, survivre pour une cible qui a peur ou tient à la paix, sinon vaincre) ; `modificateurDeMoral` (peur de l'adversaire, impulsivité, aspirations d'une vie, archétype, but, ± 6) ; `declencheursDeMoral` (moitié des PV DD 10, allié tombé DD 10, seul contre plusieurs DD 12) ; `testDeMoral` (d20 + mod du serveur ; raté : fuite, ou reddition au contact à un quart des PV). `tactiqueDuPnj` vise selon le but. L'esprit de chaque PNJ est fixé à l'ouverture (`ouvrirCombatSolo`) et vit dans la scène (`combatMinds`), donc « Annuler ce tour » le restaure. `jouerTourDesPnj` teste le moral au début du tour, fait fuir (le PNJ quitte la pièce) ou rendre, et clôt le combat (`endCombat`, l'heure avance) quand plus aucun ennemi du personnage ne veut ou ne peut se battre. Vérifié à l'écran sur une copie locale : « Mabelle tient bon (moral : 13 (dé : 19) contre DD 10) », puis « Le combat est terminé. » quand elle tombe.

**Reste.** Les renforts et le recalcul des camps à chaque round ; le personnage à 0 PV (jets contre la mort, le combat ne s'arrête pas) ; la reddition du personnage ; épargner ou achever un PNJ rendu ; poursuivre un fuyard ; le coup qui assomme.

### ☑ V3.2-75 — Le personnage à terre : jets contre la mort, un allié qui stabilise · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre**

- Retour de l'auteur : « il peut y avoir des alliés PNJ du joueur », « le volet lancé contre la mort pour le PJ ». Partie test : à 0 PV, rien ne proposait le jet, les PNJ cessaient de frapper et le combat restait bloqué.

**Critères d'acceptation**
- [x] À 0 PV, ni stabilisé ni mort, le tour du personnage est un jet contre la mort, lancé par le serveur, quoi que dise la phrase.
- [x] Un PNJ allié qui défend le personnage vient le stabiliser (Sagesse (Médecine) DD 10).
- [x] Le combat se termine quand le personnage est à terre et que personne ne se bat plus de son côté.

**Fait.** Les règles existaient (`deathSaves.ts`, `rollDeathSaveForCharacter`) ; le tour solo ne s'en servait pas. `isDying` (testé) ; `jetContreLaMortDuTour` (`src/server/services/soloDowned.ts`) remplace le tour d'un personnage mourant par son jet (historique des dés, état de jeu journalisé), et sur un 20 sa ligne de combat repasse à 1 PV ; les PNJ jouent ensuite. La barre « Que fais-tu ? » le dit (« Tu es à terre : ton tour est un jet contre la mort ») et son bouton devient « Jet contre la mort », d'après la fiche qui sonde déjà l'état de jeu (`jaugesBande`, champ `aTerre`). Les alliés : `aSecourir` et `jetDeSecours` (`combatMinds.ts`, testés) ; un PNJ au but « défendre » dont le protégé est le personnage mourant accourt et le stabilise au lieu de frapper. `jouerTourDesPnj` clôt le combat quand le personnage est à terre sans allié debout. Vérifié à l'écran sur une copie locale : Bram tombe sous le gourdin de Mabelle, le combat se termine, trois jets contre la mort le stabilisent.

**Reste.** (Les vainqueurs, la mort du personnage et le réveil du stabilisé : V3.2-76.) Un PNJ ennemi qui achève un personnage à terre (aujourd'hui personne ne frappe quelqu'un à 0 PV) ; un compagnon à fiche de personnage complète ne joue pas encore.

### ☑ V3.2-76 — Le sort de qui tombe, et la fin de la partie solo · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre (ADR 0123)**

- Choix de l'auteur : le moteur décide selon le but ; mort, en solo, la partie se termine.

**Critères d'acceptation**
- [x] Tests du noyau : la garde capture, le pillard détrousse, l'impitoyable achève, sinon on laisse ; qui défend ou veut survivre n'achève pas.
- [x] Mort (trois échecs), la barre du tour se ferme et le serveur refuse tout tour.

**Fait.** `sortDuVaincu` et le champ `impitoyable` de l'esprit (`combatMinds.ts`, testés). `sortDuPersonnageVaincu` (`soloDowned.ts`) l'applique au personnage quand le combat est perdu, après les dégâts : Entravé et stabilisé, bourse prise (le pillard quitte la pièce), trois échecs, ou laissé. Mort : `jetContreLaMortDuTour` rend « mort », la route refuse le tour (409), la barre dit « Ton personnage est mort : la partie est terminée » (`jaugesBande`, champ `mort`). Stabilisé : en combat son tour passe, hors combat il reprend 1 PV au bout de 1d4 heures. Vérifié à l'écran sur une copie locale : Mabelle pillarde détrousse Bram (14 po 6 pa), Mabelle impitoyable l'achève et la partie se ferme.

**Reste.** La captivité comme lieu ; la bourse volée dans l'inventaire du pillard, les objets visibles ; un PNJ à terre vaincu par un autre PNJ ; l'impitoyable qui achève pendant le combat ; la barre d'un personnage stabilisé (elle propose « Jouer » ; le tour passe ou le réveille).

### ☑ V3.2-77 — Le butin passe chez le voleur, le capturé est enfermé · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre (ADR 0123, addendum)**

- Retour de l'auteur : « faire passer la bourse volée ou les objets volés dans l'inventaire de l'autre », « donner un lieu à la captivité ».

**Critères d'acceptation**
- [x] Tests du noyau : le butin est toute la bourse et ce que la victime tient en main, jamais un objet caché, ce qu'elle porte sur elle ni le fond du sac ; ce qui sort d'un sac entre tel quel dans l'autre.
- [x] « Annuler ce tour » remet aussi le sac du voleur.
- [x] Tests du noyau : le capturé est enfermé dans une cellule du wiki si le lieu en a une, sinon une cellule esquissée ou une pièce fermée à clé ; le garde l'y mène, les autres restent.

**Fait.** `butinVisible` (`src/core/rules/loot.ts`) rend les deux moitiés d'un même transfert ; `sortDuPersonnageVaincu` les règle par `applyTrade`, comme une vente : le personnage donne, le voleur reçoit. Le sac du voleur d'avant le tour va dans le journal (`others_inventory_before`), que l'annulation relit (`lastUndoableTurn`, testé). `pieceDeCaptivite` (`rooms.ts`) et `emmenerEnCaptivite` (`soloDowned.ts`) : une fois le combat clos, la scène part au lieu où travaille le garde (lien `works_at`), puis le garde y enferme le personnage. Vérifié sur une copie locale : Mabelle détrousse Bram (12 po 4 pa et sa dague passent dans son sac) ; l'annulation rend tout à Bram.

**Reste.** S'évader, être jugé ou libéré : la captivité n'a pas encore de suite. Un voleur qui prend les bijoux ou l'armure. Ce que le personnage sait de qui l'a volé (pour le retrouver).

### ☐ V3.2-78 — Fin de partie, et continuer dans le même monde · `M` · **avec modèle IA** (l'épilogue) · Modèle conseillé : Opus — **étape 1 codée le 28 novembre (ADR 0124) ; étape 2 en cours (ADR 0130)**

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

---

## Petits correctifs vus pendant la partie test

### ☑ V3.2-69 — « Demande honorée » ne sort plus dans la ligne du tour · `S` · sans modèle IA · Modèle conseillé : Sonnet — **corrigé le 27 novembre**

- La note interne de `turnIntent.ts` (`note: "Demande honorée"`) ne doit pas s'afficher sous le tour.

**Fait.** Elle ne passait pas par l'onglet Changements (qui lit les propositions) mais par la ligne du tour (`summarizeTurns`, ADR 0114). Une mise à jour dont le seul correctif remet `pending_request` à vide est écartée, reconnue à son correctif plutôt qu'à son texte, ce qui couvre aussi les anciennes lignes du journal. « Jet demandé » et « Demande abandonnée » restent : ils disent quelque chose. Testé (`turnSummary.test.ts`).

### ☑ V3.2-70 — Une attaque demande sa cible ; l'attaque à mains nues existe · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

- Une attaque sans cible demande « sur qui ? » parmi les présents. Frappe à mains nues du SRD 5.2 (1 + modificateur de Force, contondant, ou empoigner / pousser).

**Fait.** La pastille de cible d'une attaque sans cible dit « sur qui ? », et Jouer (comme Entrée) attend qu'on choisisse, tant qu'il y a quelqu'un à viser. `unarmedStrike` (`src/core/rules/unarmedStrike.ts`, testé) : attaque Force + maîtrise, dégâts 1 + Force, contondants, jamais négatifs. Le catalogue du tour l'ajoute en partie, après les armes : « j'attaque » sans arme en main prend le poing, « coup de poing » le nomme. Ses dégâts, fixes, s'écrivent avec l'attaque qui touche, sans demander de dé.

**Reste.** Empoigner et pousser viennent avec le combat (V3.2-66). Hors combat, un présent de la scène n'a pas encore de CA pour le moteur (`loadTargets`) : l'attaque n'a donc ni « touché » ni « raté », ni dégâts. C'est l'ouverture du combat (V3.2-66) qui donnera la CA des fiches allégées.

### ☑ V3.2-71 — L'outil de dés ne s'ouvre plus après le résultat · `S` · sans modèle IA · Modèle conseillé : Sonnet — **corrigé le 27 novembre**

- Le panneau de dés s'ouvrait après l'affichage du résultat.

**Cause.** `DiceRollProvider` ouvre l'outil à chaque jet reçu en direct (Realtime), pour qu'à une table on voie le jet des autres. En solo, le jet reçu est celui qu'on vient de lancer depuis la pastille du fil : l'outil s'ouvrait donc par-dessus, une seconde après.

**Fait.** Sur `/joueur/solo`, un jet en direct n'ouvre plus l'outil (la pastille et la carte du fil le montrent déjà). Le bouton dé de la barre l'ouvre toujours. Les jets restent tirés par le serveur avec `crypto.randomInt` (`src/server/services/rng.ts`) : rien n'est rejoué d'une partie à l'autre.

### ☑ V3.2-72 — La page wiki d'un PJ montre sa fiche, pas des titres vides · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

**Vu au test de l'écran de jeu, 27 novembre** : la page wiki du PJ de Testeur B (`/joueur/wiki/3`) n'affichait que les titres Personnage, Inventaire, Incantation. `PublicBlockView` n'avait aucun rendu pour les blocs `character`, `inventory` et `spellcasting` ; le défaut existait avant l'écran de jeu, et touche aussi le volet de consultation (même corps de fiche).

**Fait.** `referencesDeFiche` (`src/core/entities/referencesDeFiche.ts`, testé) liste les règles et fiches citées par ces blocs ; `getPlayerEntityDetail` résout leurs noms dans la même vague que les autres renvois (aucune lecture de plus quand la page n'a pas de bloc de fiche) et n'en donne que pour les fiches que ce lecteur voit. `PublicFicheBlocks.tsx` les rend : build (espèce, classes et niveaux, historique, genre, pronoms, âge, caractéristiques de base), inventaire par contenant avec la bourse, sorts connus. Aucune valeur dérivée (règle 16).

**Reste** : l'aperçu du MJ et le partage anonyme (`getPublicEntityDetail`) ne résolvent pas encore ces noms : ils montrent la clé (« fighter »). Un objet d'inventaire qui cite une fiche cachée garde son identifiant dans la donnée envoyée (`retirerCiblesCachees` ne couvre pas l'inventaire), sans nom ni lien.

**Critères d'acceptation**
- [x] Tests du noyau : un personnage cite espèce, historique, classes et sous-classes ; un inventaire ses objets de règle et ses objets-fiches ; une donnée illisible ne cite rien.
- [ ] À l'écran : la page wiki du PJ de Testeur B montre « Nain », « Clerc 1 », « Acolyte », son équipement et ses sorts.


### ☑ V3.2-99 — Le titre « Bretteur » sans record de dégâts · `S` · sans modèle IA · Modèle conseillé : Sonnet

**Vu à l'écran de fin, 28 novembre** (et sur l'accueil) : le titre de l'action préférée affiche « Attaque, ×3 ; record : {record} dégâts » quand aucun jet de dégâts n'a été enregistré.

**Cause.** `renderTemplate` (`src/core/stats/playerStats.ts`) laisse telle quelle une variable sans valeur, et `playerStats` n'envoie `record` que s'il existe (`biggestHit`). Le gabarit par défaut de la famille `favorite_action` (`src/core/stats/titleTiers.ts`) contient toujours « ; record : {record} dégâts ».

**À faire.** Une partie de gabarit entre crochets, « [; record : {record} dégâts] », disparaît entière quand l'une de ses variables manque. Les gabarits par défaut s'en servent ; l'éditeur des titres l'explique en une ligne. Pas d'interpréteur : une passe de plus dans `renderTemplate`, même règle qu'aujourd'hui (règle 7).

**Critères d'acceptation**
- [x] Tests : avec record, le texte est inchangé ; sans record, « Attaque — Rapière, ×3 ».
- [x] Ni l'accueil ni l'écran de fin n'affichent plus d'accolades (gabarits par défaut ; en base, après la migration `20261128190000_titres_record_facultatif`).

### ☑ V3.2-103 — Les signes distinctifs, en liste sur la fiche · `S` · sans modèle IA · Modèle conseillé : Opus

- Retour de l'auteur (28 novembre) : une liste des signes distinctifs sur la fiche (un tatouage, une cicatrice, une marque de naissance), avec pour chacun s'il est visible ou caché, et comment (« sous un bandage »).
- Aujourd'hui (V3.2-81), un signe dissimulé est un paragraphe de description marqué « Dissimulé · DD » : on ne le voit qu'en lisant toute la description.
- La liste se tire de ces paragraphes, sans donnée nouvelle : chaque paragraphe dissimulé (ou révélé) devient une ligne, avec son état, son DD pour qui a le droit de le voir, et ce qui le cache. Le geste « je cache mon tatouage sous un bandage » et « je l'enlève » mettent la ligne à jour.
- Côté joueur, la liste du personnage joué montre tout ; celle d'un PNJ ne montre que ce qui a été découvert (même filtrage que V3.2-81, côté serveur, règle 5).

**Critères d'acceptation**
- [x] Un tatouage caché sous un bandage apparaît dans la liste du personnage avec « caché, sous un bandage » ; un PNJ qui ne l'a pas découvert ne le voit pas (tests du noyau ; « ce qui cache » et la marque de signe révélé sont deux champs facultatifs du paragraphe, `under` et `distinctive`, sans migration).
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.

### ☐ V3.2-147 — Les sorts d'un PNJ, vus puis nommés · `M` · sans modèle IA · Modèle conseillé : Opus — **après qu'un PNJ sache lancer un sort en solo**

Reste de V3.2-62. Quand un PNJ lance un sort sous les yeux du personnage, sa fiche découverte dit « sait lancer des sorts » ; un jet d'Arcanes, dont le moteur fixe le DD d'après le niveau du sort, le nomme.

**Critères d'acceptation**
- [ ] Un sort vu et non identifié : « sait lancer des sorts », sans nom ni niveau dans la réponse.
- [ ] Après un jet d'Arcanes réussi, le nom du sort, lié au tour (« Annuler ce tour » le retire).

### ☐ V3.2-154 — L'aveu d'un PNJ, et ce qui a changé son attitude · `M` · **avec** modèle IA · Modèle conseillé : Opus — **après V3.2-63**

Reste de V3.2-63. Un PNJ qui confie une aspiration ou une limite (la narration le signale en citant l'élément que les secrets du MJ lui donnent, par son repère) la fait découvrir, liée au tour. Le volet montre aussi « Ce qui a changé son attitude » : les souvenirs du PNJ envers le personnage dont la cause est connue de lui (ce qu'il a fait devant ce PNJ), jamais les autres.

**Critères d'acceptation**
- [ ] Un aveu cite une aspiration par son repère ; le moteur refuse un repère inconnu et journalise le refus.
- [ ] « Ce qui a changé son attitude » ne liste que des souvenirs nés d'un geste du personnage vu par ce PNJ.

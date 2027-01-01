# Spécification — La vie du monde : routines, événements, psyché

**Statut :** décisions de l'auteur reportées le 26 novembre 2026 (§0.1). Décisions de départ dans l'[ADR 0115](../docs/adr/0115-la-vie-du-monde-se-calcule.md).
**Lien :** prolonge `specs/generation-du-monde.md` (PR #17, ville en agrégat et `materializeOccupants`) et `specs/psyche-pnj.md` (bloc `personality`). Respecte l'[ADR 0104](../docs/adr/0104-le-cap-du-mode-solo.md).

---

## 0. Pourquoi

Séance du 26 novembre : le personnage dort dix heures dans sa chambre de l'auberge, se réveille, et retrouve dans le hall exactement les mêmes personnes. V3.2-28 a réglé « qui est dans ma pièce » ; reste « qui est là à cette heure-ci, et pourquoi ».

L'auteur veut une approche **organique** : la plupart des gens ont une routine et des aspirations ; certains sont des piliers de bar, d'autres sont de passage ; la ville vit sans le personnage, plus ou moins selon sa taille, son régime et sa stabilité ; un régime répressif étouffe ce qui se voit et pousse le reste dans l'ombre.

Cette spec dit **comment rendre tout cela réel et cohérent sans simuler chaque habitant minute par minute**.

## 0.1 Décisions de l'auteur (26 novembre 2026)

| N° | Question | Décision |
|---|---|---|
| 1 | La ville en agrégat (PR #17) | relue et fusionnée avant tout |
| 2 | Population et régime d'un lieu fait main | déduits de l'infobox (Richesse, Zone), bloc ville facultatif pour préciser |
| 3 | Le mot « archétype » | l'archétype visuel actuel (deux pôles dominants) est **remplacé** par l'archétype de vie : même place sur la fiche, même structure (nom, couleur), mais un vrai profil avec sa routine (§4.4) |
| 4 | Le lien personne ↔ lieu de travail | une relation du wiki, `works_at` (migration) |
| 5 | La liste des archétypes | une liste de départ dans le code, modifiable par monde plus tard |
| 6 | La densité | selon le lieu (un ermite seul dans sa forêt, du monde dans une grande ville), douze personnes attachées au plus pour commencer |
| 7 | Quand un inconnu entre dans le wiki | au-delà de trois répliques, comme aujourd'hui ; les personnalités publiques sont connues d'avance, et un informateur peut faire naître la page d'un absent (§3.1) |
| 8 | Le régime | cinq agrégats de départ, réservés au MJ ; les joueurs n'en voient que des signes ; s'inspirer des jeux qui le font bien (§6.1) |
| 9 | Qui gouverne | la ville est reliée à la faction au pouvoir (`leads`) |
| 10 | Le catalogue d'événements | une trentaine de types rédigés par Claude, relus par l'auteur, inspirés de Dwarf Fortress et d'autres (§6.1) |
| 11 | Ce que la simulation peut faire à un PNJ du wiki | des états avec une cause, et des changements durables par l'onglet « Changements », toujours cohérents : un mort ne ressuscite pas (sauf magie très puissante prévue par les règles), un prisonnier l'est pour un crime (§7.4) |
| 12 | Un événement qui vise le personnage joué | oui, avec un jet du moteur |
| 13 | Où se voit un événement | narration et ligne du tour, **seulement si le personnage s'en aperçoit** ; un vol non remarqué se découvre plus tard (§7.5) |
| 14 | Le rattrapage | à la semaine, au mois au-delà d'un an |
| 15 | Ce que remplit le questionnaire | tempérament et convictions, plus une partie facultative sur l'intimité (§10.1) |
| 16 | Les aspirations | des listes plus un champ libre |
| 17 | Les personnages existants | bouton « Passer le questionnaire », aperçu avant d'écraser |
| 18 | Les dilemmes | une trentaine rédigés par Claude, dix tirés par passage, relus par l'auteur |
| 19 | L'ordre | PR #17, puis V3.2-29 et V3.2-30, puis V3.2-31 ; le questionnaire (V3.2-36) en parallèle |

## 1. Principes

1. **Une routine se calcule, elle ne se simule pas.** Où se trouve une personne à une heure donnée est le résultat d'une fonction pure : `position(personne, jour, heure)`. Rien n'est stocké tant que rien ne s'écarte de la routine. Revenir jeudi à 22 h redonne les mêmes gens.
2. **Déterministe, à graine fixe.** Toute part de hasard vient d'une graine dérivée (`deriveSeed`, PR #17) : de la ville, du lieu, de la personne, du jour, de l'heure ou de la semaine. Même graine, même monde (règle absolue 8 : les tirages sont ceux du serveur, jamais d'un modèle).
3. **Deux niveaux de détail.** Fin (l'heure) là où se trouve le personnage, grossier (la semaine) ailleurs. C'est l'arbitrage entre la simulation générale et la simulation autour du joueur.
4. **Le rattrapage paresseux.** Une ville que personne ne regarde ne coûte rien. Quand le personnage y arrive, le moteur tire d'un coup les semaines écoulées depuis sa dernière visite, avec les mêmes graines : la ville a vécu sans lui.
5. **L'histoire l'emporte sur la routine, le wiki l'emporte sur tout.** Une exception écrite (rendez-vous, prison, blessure) écrase la routine ; une personne écrite dans le wiki remplace l'occupant tiré (PR #17, §4.2).
6. **L'IA propose, le moteur décide.** L'IA peut proposer un rendez-vous ou un départ ; le moteur le valide et l'inscrit. Elle ne crée jamais une personne, un événement ou un nombre.
7. **Les plans gratuits sont une contrainte de conception** (`docs/QUOTAS.md`). Aucun tic de fond, aucune tâche planifiée : tout se calcule au moment d'une lecture que le jeu fait déjà (un tour, une arrivée dans un lieu).

## 2. Vocabulaire

| Terme | Sens | Identifiant |
|---|---|---|
| **attache** | Le lien d'une personne à un lieu : personnel, habitué, logé, de passage | `tie` |
| **archétype** | Un profil de vie dans une liste fermée (pilier de bar, artisan, garde, voyageur…) | `archetype` |
| **routine** | Les créneaux d'un archétype : où l'on est, de quelle heure à quelle heure, quels jours, avec quelle probabilité | `routine` |
| **agenda** | Les exceptions datées d'une personne, qui écrasent sa routine | `agenda` |
| **état** | Ce qui empêche la routine pour un temps : en prison, blessé, en fuite, en deuil, mort | `condition` (hors règles de jeu : `life_state`) |
| **régime** | Les agrégats sociopolitiques d'une ville (§6) | `regime` |
| **événement** | Un fait tiré d'un catalogue fermé : une bagarre, une arrestation, une émeute, une foire | `world_event` |
| **visibilité d'un événement** | Ce qu'en perçoit la rue : visible, étouffé, caché | `exposure` |
| **rattrapage** | Le tirage, à l'arrivée, des semaines écoulées hors de vue | `catch_up` |

« Zone » est déjà pris (les trois zones de la scène) ; « espace » désigne les lieux découpés (PR #17, §5).

## 3. Qui fréquente un lieu

Un lieu de la ville (l'auberge, le marché, la caserne) a ses **gens attachés**, tirés à graine fixe depuis les agrégats de la ville (population, peuples, métiers, richesse). Quatre attaches :

| Attache | Exemple | Combien | Ce qui varie |
|---|---|---|---|
| **personnel** | l'aubergiste, la servante, le palefrenier | 1 à 3, selon la richesse (PR #17) | rien : ce sont les mêmes |
| **habitué** | le pilier de bar, le joueur de cartes du jeudi | selon la taille de la ville et le type de lieu | qui vient ce jour-là, selon sa routine |
| **logé** | les clients des chambres | selon les chambres du lieu | séjour : jour d'arrivée, durée |
| **de passage** | le marchand ambulant, la messagère, les pèlerins | selon la position de la ville (route, port, frontière) | arrivée, durée, départ |

Une personne de passage a une **arrivée** et une **durée de séjour** tirées par semaine : elle repart vraiment, et une autre prend sa place. Les clients d'un soir qui ne reviendront pas restent ce que PR #17 tire déjà (graine du jour et de l'heure).

Un lieu porte un **gabarit de peuplement** selon son type et la taille de sa ville : une cabane d'ermite a une personne, une auberge de hameau quatre ou cinq, une taverne de capitale atteint le plafond de douze personnes attachées (décision 6). Le lien de travail est une relation du wiki, `works_at` (décision 4) : un PNJ écrit à la main relié à l'auberge en fait partie, et remplace l'occupant tiré de même rôle.

Une personne attachée n'est **pas** écrite en base : elle n'existe que comme graine et archétype, jusqu'à ce qu'on interagisse avec elle (ancrage, `promoteSketch`).

### 3.1 Les personnalités publiques et les absents

**Les personnalités publiques** (le roi, la grande prêtresse, le chef de la guilde) sont connues de tous sans avoir été rencontrées : leur page existe, et la découverte de départ est `mentioned` pour quiconque vit dans leur domaine. Elles ont une routine comme les autres, mais leurs lieux sont rarement accessibles.

**Un informateur peut parler d'un absent.** Quand un PNJ décrit quelqu'un qui n'est pas là (« le forgeron ? un colosse roux, il boit au Chaudron »), cette personne existe déjà dans la simulation (un PNJ du wiki, ou un habitant tiré à graine fixe). Le moteur :
- la retrouve, ou la matérialise par sa graine ;
- lui crée une page si elle n'en a pas, découverte `mentioned` ;
- y note ce qui a été dit **comme un témoignage attribué** (« selon Mabelle : boit au Chaudron »), jamais comme un fait.

**Le témoignage peut être faux.** L'informateur ne sait que ce que sa position lui permet de savoir, et il peut mentir (ADR 0111 : l'attitude réelle reste côté serveur). La vérité est celle de la simulation ; le joueur la découvre en allant voir. Ce que l'IA fait dire à l'informateur passe par la même validation qu'une note du monde : un détail qui contredit la simulation est soit refusé, soit marqué comme rumeur fausse si l'informateur a une raison de mentir.

## 4. Archétypes et routines

### 4.1 Le format

Un archétype est une donnée, pas du code. Il porte une routine en créneaux :

```json
{
  "key": "pilier_de_bar",
  "label": "Pilier de bar",
  "routine": [
    { "where": "home",   "from": 0,  "to": 10, "days": "all", "chance": 1 },
    { "where": "tavern", "from": 11, "to": 24, "days": "all", "chance": 0.8 },
    { "where": "market", "from": 10, "to": 11, "days": "all", "chance": 0.3 }
  ],
  "jitter_minutes": 45,
  "absence_days_per_10": 2
}
```

- `where` est un **type de lieu** (domicile, travail, taverne, temple, marché, caserne, rue), jamais un lieu précis. La personne a ses lieux à elle (sa taverne, son atelier), tirés une fois avec elle.
- La **gigue** décale ses heures selon sa graine : personne n'est une horloge. Les **jours d'absence** la font manquer à l'appel de temps en temps.
- Les créneaux sont **à l'heure** (décision de l'auteur, 26 novembre).

### 4.2 Une liste de départ

Personnel de lieu (aubergiste, servante), artisan, journalier, marchand établi, garde (tours de garde sur trois jours), prêtre, pilier de bar, joueur, enfant, vieillard, voyageur, marchand ambulant, messager, pèlerin, malfrat (actif la nuit), revendeur (de drogues, V4-217), noble. Une quinzaine suffit à démarrer ; un monde peut en ajouter, comme les pôles de psyché (`specs/psyche-pnj.md` §8).

### 4.3 La psyché teinte la routine

Les pôles du bloc `personality` modulent les probabilités, sans changer l'archétype : un extraverti reste plus longtemps à la taverne, un prudent rentre avant la nuit, un curieux passe au marché. Une aspiration peut ajouter un créneau (celle qui « cherche un mari pour sa fille » va au temple le jour de la fête). L'effet est borné, pour qu'un archétype reste reconnaissable.

Le manque la teinte aussi (V4-221, §16.6) : un habitué sans travail traîne dans la rue, un affamé est à la soupe du temple à midi.

### 4.4 L'archétype sur la fiche, et celui d'un PNJ écrit à la main

L'archétype de vie **remplace** l'archétype visuel actuel du bloc `personality` (`src/core/psyche/archetype.ts`, deux pôles dominants : « Curieux et impulsif »), qui n'apportait rien de plus (décision 3). Il garde sa place sur la fiche et sa structure (un nom, une couleur de jeton), mais désigne désormais un vrai profil, avec sa routine. Le nom reste « archétype ».

**Déduit, corrigeable** (décision de l'auteur, 26 novembre). Le moteur propose l'archétype depuis le métier du PNJ (« aubergiste » → personnel de lieu, attaché à l'auberge où il est décrit) ; la fiche l'affiche dans le bloc `personality` (champ `routine`) et l'auteur le change à la main. Sans métier lisible : « reste où il est », ce qui garde le comportement d'aujourd'hui.

## 5. Où est une personne : l'ordre de priorité

`position(personne, jour, heure)` :

1. **Mort** : nulle part.
2. **État** : en prison (à la prison de la ville), blessé (chez lui), en fuite (hors de la ville). On ne tient pas un rendez-vous depuis une cellule : l'état passe avant l'agenda (critère du ticket V3.2-29).
3. **Agenda** : un rendez-vous daté pour ce créneau l'emporte sur le séjour et la routine.
4. **Séjour** : une personne de passage hors de son séjour n'est pas en ville.
5. **Routine** : le créneau de l'archétype, la gigue et les absences, teintés par la psyché.

La présence d'un lieu à une heure, c'est la liste des gens attachés dont la position est ce lieu, plus les clients d'un soir. Dans le lieu, chacun a sa pièce (V3.2-28) : le personnel au comptoir ou en cuisine, les logés dans leur chambre la nuit.

### 5.1 L'agenda

Une exception datée : `{ who, from, to, where, reason }`. Elle vient :
- d'une **proposition de l'IA** dans la narration (« Mabelle dit qu'elle ira au marché demain à l'aube »), validée par le moteur : la personne existe, le lieu existe, le créneau est dans le futur et borné ;
- d'un **événement** (§7 : une arrestation inscrit « en prison » pour une durée tirée) ;
- d'une **saisie à la main** par le MJ.

C'est la seule chose de cette spec qui s'écrit pour une personne non ancrée, avec les états. Une ligne par exception, effacée quand elle est passée.

## 6. Le régime d'une ville

Le bloc `settlement` (PR #17) gagne des agrégats sociopolitiques, chacun de −100 à +100 comme les pôles de psyché (`specs/psyche-pnj.md` §1.5) :

| Agrégat | Question | Haut | Bas |
|---|---|---|---|
| **stabilité** | Le pouvoir tient-il ? | succession assurée, institutions solides | crise, vacance, guerre civile |
| **emprise** | Comment le pouvoir se maintient-il ? | répression : gardes partout, arrestations, couvre-feu | laisser-faire : peu de gardes, justice lente |
| **légitimité** | Le pouvoir est-il accepté ? | adhésion | ressentiment, complots |
| **cohésion** | Les gens s'entendent-ils ? | communautés soudées | tensions entre peuples, guildes, quartiers |
| **prospérité** | Y a-t-il de quoi vivre ? | abondance | disette, chômage |

La richesse et la population existent déjà (PR #17). La liste est fermée mais extensible par monde, comme les pôles.

### 6.1 S'inspirer des jeux qui le font bien

- **Victoria 3** : des **groupes d'intérêt** (marchands, clergé, armée, paysans) dont la satisfaction fait la légitimité ; quand l'un d'eux est mécontent, il se radicalise. Retenu : chaque ville a deux à quatre groupes d'intérêt tirés de ses métiers, avec leur satisfaction ; la légitimité en découle en partie.
- **Crusader Kings 3** : le **contrôle** d'un domaine (l'emprise réelle du pouvoir, distinct de sa forme), l'**opinion** des vassaux, les **factions** qui se forment contre un dirigeant, et les **intrigues** qui progressent en secret jusqu'à éclater. Retenu : les événements cachés peuvent être des intrigues à plusieurs étapes, avec un avancement par semaine, qui éclatent en événement visible (un assassinat, un coup d'État). Conçues dans `specs/intrigues.md` (ADR 0127).
- **Dwarf Fortress** : un **système de justice** (crimes, témoins, enquête, condamnation, prison), des **positions** (le bourgmestre, le capitaine de la garde) tenues par des personnes réelles, et des **rumeurs** qui voyagent de bouche à oreille. Retenu : un crime a des témoins ou n'en a pas ; une arrestation suppose qu'on sache ; la peine dépend du régime ; les postes clés de la ville sont des personnes de la simulation.
- **Tropico et Frostpunk** : les **lois** et la **police** comme leviers, avec leur coût sur le mécontentement. Retenu : l'emprise a un prix, la légitimité baisse doucement sous un régime répressif.
- **Shadows of Doubt** : des habitants à routine, des crimes qui laissent des **traces** dans un lieu (objets, témoins, horaires). Retenu : un événement caché laisse des indices découvrables, rattachés à un lieu et à une heure.

Deux agrégats de plus viennent de ces lectures : la **criminalité** (la place de la pègre, qui nourrit les événements cachés) et la **corruption** (la justice qui ferme les yeux, qui transforme des arrestations en pots-de-vin). La liste du tableau ci-dessus devient donc sept agrégats, plus les groupes d'intérêt.

## 7. Les événements

### 7.1 Le catalogue

Un catalogue fermé, écrit comme des données. Chaque type dit : son échelle (`hour` ou `week`), le lieu où il se produit (type de lieu), qui il touche (archétypes, attaches), son poids selon les agrégats, sa visibilité selon l'emprise, et ses effets.

Exemples : à l'heure, une rixe, un vol à la tire, une arrestation, une dispute de couple, un marchand qui arrive, un ivrogne expulsé, un prêche de rue. À la semaine, une émeute, un incendie, une épidémie, une foire, une exécution publique, un mariage notable, une mort notable, une disette, un complot découvert, et (V3.2-195) des réfugiés, seulement là où l'histoire simulée en a laissé.

### 7.2 La fréquence

Le taux d'un type d'événement dans une ville est **le produit de sa taille et de ses agrégats** : il monte avec la population, et chaque type a ses propres sensibilités. La rixe monte quand la cohésion baisse ; l'émeute quand la légitimité et la prospérité baissent ; la foire quand la prospérité monte. Un hameau paisible a peut-être un incident par semaine ; un port agité en a plusieurs par jour.

### 7.3 La visibilité

Chaque événement tiré reçoit une visibilité, selon l'**emprise** et le type :

- **visible** : la rue le voit, on en parle ;
- **étouffé** : il a lieu, mais vite réglé (les gardes interviennent, on embarque) ; on le voit à peine, on en parle bas ;
- **caché** : il a lieu dans l'ombre (un enlèvement, un complot, un marché noir) ; il laisse des traces que l'on peut découvrir.

Un régime répressif a **moins d'événements visibles** (la répression les étouffe), **plus d'événements cachés** (ce qui ne peut pas se faire en plein jour se fait la nuit), et ses propres événements visibles (arrestations, patrouilles, exécutions). Un régime de laisser-faire a l'inverse : beaucoup de désordre visible, peu de secrets. La répression fait aussi baisser la légitimité avec le temps.

Un événement caché passe par les **découvertes** existantes (`discovery`) : un indice, une rumeur, une enquête le révèlent. Jamais par un texte masqué au client (règles absolues 5 et 6).

### 7.4 Les effets et les boucles

Un événement touche les agrégats (une émeute fait baisser la stabilité) et les personnes (un état, une entrée d'agenda, un changement d'attitude). Une stabilité basse rend les émeutes plus probables : c'est voulu, c'est ce qui fait qu'une ville glisse. Les effets restent **logiques** (décision 11) : un mort ne ressuscite pas, sauf par une magie très puissante que les règles prévoient (`Résurrection`, `Souhait`) ; un prisonnier l'est pour un crime, avec une peine qui dépend du régime et qui finit ; un blessé guérit au rythme des règles. Une mort ou un changement durable d'un PNJ du wiki passe par l'onglet « Changements », appliqué d'office et annulable (ADR 0114). Chaque effet est **borné** et **amorti** (rendements décroissants, comme `specs/psyche-pnj.md` §1.5), et les agrégats reviennent lentement vers leur point d'équilibre : sans cela, une ville s'effondre ou se fige en quelques semaines.

### 7.5 Un événement qui vise le personnage joué

Il passe par les règles (décision 12) : un vol à la tire oppose l'Escamotage du voleur à la Perception passive du personnage, jet du moteur. **Le joueur ne voit que ce que son personnage remarque** (décision 13) :
- remarqué : l'événement entre dans la narration et la ligne du tour ;
- pas remarqué : l'effet s'applique (l'objet quitte l'inventaire), mais rien n'est dit. Le moteur garde une **découverte différée** : la prochaine fois que le personnage voudrait utiliser l'objet, ou au plus tard quelques heures après, un fait annonce qu'il manque (« ta bourse n'est plus à ta ceinture »). Le joueur peut alors enquêter : le voleur existe, il a une routine, on peut le retrouver.

## 8. Les deux niveaux de détail

| | Autour du personnage | Ailleurs |
|---|---|---|
| **Où** | La ville où se trouve le personnage | Les autres villes |
| **Pas** | L'heure | La semaine |
| **Quand on tire** | À chaque tour qui fait passer du temps, pour les heures écoulées | Au rattrapage, à l'arrivée dans la ville, ou quand une nouvelle voyage |
| **Ce qu'on tire** | Les événements `hour` et `week` | Les événements `week` seulement |
| **Ce qu'on garde** | Les événements qui ont touché quelqu'un ou que le personnage a vus | Les événements `week` et leurs effets sur les agrégats |

**Le rattrapage** se borne : au-delà d'un an d'absence, on tire par mois. On garde, pour chaque ville, la date de la dernière semaine tirée.

**Les nouvelles voyagent** : un événement `week` d'une grande portée (une émeute dans la capitale) peut arriver comme rumeur dans une autre ville, avec un délai selon la distance (§8.1). C'est le seul cas où l'on tire une ville sans y être, et seulement ses événements `week` déjà dus.

### 8.1 Les nouvelles voyagent à la vitesse des routes (V4-46)

Code : `src/core/worldgen/nouvelles.ts` (les règles), `src/server/services/nouvelles.ts` (le jeu).

**Le délai.** Une journée pour partir, puis le temps d'un cheval au pas normal ou d'un voilier, par le réseau des voyages (ADR 0139, mêmes vitesses). L'hiver ralentit les routes (× 1,25), les sentiers (× 1,5) et la mer (× 2). Un tronçon qui touche une ville en épidémie prend deux fois plus de temps, une ville d'un État en guerre une fois et demie. Une ville que rien ne relie n'apprend rien. Hors d'une carte, le délai suit l'arbre des lieux, comme avant.

- La scène garde les délais vers la ville où l'on est (`delaisDeNouvelles`), relus en changeant de ville et une fois par mois : aucun tour n'en paie la lecture.
- La réputation du personnage suit les mêmes routes (`reputation.md` §3).

**La déformation.** Plus une nouvelle vient de loin, plus elle risque d'arriver exagérée, minimisée, ou attribuée à la mauvaise ville (de 14 % à une étape à 60 % au plus). Une à trois semaines plus tard, une suivante la contredit.

**Ce que l'on ignore ici.** La scène garde les douze dernières nouvelles que le personnage a vues ou entendues (`nouvellesSues`). Tant que la route n'a pas apporté l'une d'elles, le récit sait, parmi les secrets, que personne ici ne peut en parler.

**L'annoncer.** Le personnage qui arrive avant la nouvelle peut la dire (« j'annonce que la fièvre court à Clairval »). Le moteur la reconnaît parmi ce qu'il sait vraiment ; il faut quelqu'un pour l'entendre. La ville la sait alors, les présents s'en souviennent, et le service rendu devient un haut fait : notable pour une alerte (épidémie, disette, émeute, réfugiés), mineur sinon. Quand la route l'apporte ensuite, elle confirme ce que le personnage avait dit. « Annuler ce tour » défait le tout.

## 9. Ce que voient le joueur et l'IA

- **Le volet Monde** montre la présence calculée, dans la pièce du personnage (V3.2-28).
- **À chaque tour**, le moteur compare la présence avant et après le temps écoulé. Les arrivées et les départs partent à l'IA comme **faits établis** (« le sergent sort », « un marchand entre, trempé ») ; elle les raconte, elle ne les invente pas.
- **Un événement ne se montre que si le personnage s'en aperçoit** (sens, Perception passive, jet du moteur). Il entre alors dans la narration et dans la ligne du tour (décision 13).
- **Les événements visibles** de la pièce ou du lieu partent aussi comme faits ; les événements étouffés, comme indices discrets ; les événements cachés, jamais, tant qu'ils ne sont pas découverts (règle absolue 11 : le contexte est borné par l'audience).
- **Les rumeurs** d'ailleurs arrivent par les PNJ : une personne de passage les porte.

## 10. La psyché : le questionnaire à la Ultima IV

À la création d'un personnage joué, ou d'un PNJ par le MJ, **au choix** de la personne qui le crée, un questionnaire remplit le bloc `personality`. Le modèle est celui d'Ultima IV : une suite de dilemmes, chacun opposant deux valeurs, dont les réponses placent les pôles.

- **Une dizaine de dilemmes**, tirés d'une banque d'une trentaine, chacun lié à deux pôles : du tempérament (bloc `personality`) ou des convictions (bloc `worldview`, ordre ↔ liberté, miséricorde ↔ justice…). Ultima IV portait sur des vertus : les convictions en sont l'équivalent (décision 15). Exemple lié à deux pôles du bloc (« Un ami te demande de mentir pour lui devant le juge… » : autorité ↔ indépendance, altruisme ↔ égoïsme). La réponse déplace ces deux pôles d'un cran.
- **Puis les aspirations** : trois questions ouvertes ou à choix (ce que tu veux de ta vie, ce que tu poursuis en ce moment, ce que tu veux ce soir), qui remplissent les trois horizons (`life`, `arc`, `session`) déjà prévus.
- **Pour un PNJ**, l'archétype de routine se propose à la fin, déduit du métier (§4.4).
- **Rien n'est figé** : le résultat se corrige à la main, comme toute la fiche. Le questionnaire est une aide à la création, pas une vérité.
- **Les PNJ de fond** ne passent pas de questionnaire : leurs pôles et leur aspiration du soir se tirent à graine fixe selon l'archétype et la culture, et se corrigent quand l'un d'eux entre dans le wiki.

Le questionnaire est le même pour le MJ humain et pour le solo. L'IA n'y répond jamais à la place de quelqu'un.

**Ce qui est codé (V3.2-36).** La banque et le calcul : `src/core/psyche/questionnaire.ts` (un cran vaut 20, amorti comme un souvenir) ; l'écran : `QuestionnairePsyche`, page `/m/[monde]/questionnaire/[fiche]`. Les pôles passent par le journal de psyché, un souvenir « Questionnaire de psyché » par bloc. Depuis V3.2-133 à 136 : proposé à la création dans tous les modes et toujours passable ; trois réponses par dilemme, la troisième un compromis qui marque d'autres traits ; l'intimité en questions directes (orientation, situation) et en dilemmes à trois réponses (pudeur, engagement, désir, ce dernier devenant l'intérêt « sexualité ») ; une synthèse de la psyché et du caractère pour finir.

### 10.1 L'intimité

Ce qui existe : l'axe `attirance ↔ répulsion` des relations (`specs/psyche-pnj.md` §3, romances actives par défaut, attirance perçue, ADR 0111) et le réglage « Récit » de la campagne (scènes intimes coupées par défaut, entre adultes seulement, V3.2-5). Ce qui manque : rien, dans la fiche, ne dit **qui attire** un personnage ni **son rapport à l'intimité**. L'attirance d'un PNJ pour le personnage joué tombe donc au hasard des événements.

Le bloc `personality` gagne une facette facultative, `intimacy` :
- **attirance** : vers quels genres (y compris aucun, et le neutre), pour que l'axe d'attirance d'une relation ne puisse monter que là où c'est cohérent ; codée en V3.2-65 comme une **orientation** sexuelle, romantique et relationnelle (`intimacy.orientation`), vide par défaut et tirée à graine fixe au besoin ;
- **rapport à l'intimité** : un pôle `pudeur ↔ liberté`, et un pôle `engagement ↔ légèreté` ;
- **situation** : seul, en couple, marié, veuf, avec un lien vers la fiche du partenaire quand il existe (relations `married_to`, `partner_of`).
- le **désir** n'est pas un champ à part : c'est l'intérêt « sexualité » de la liste commune (§10.2), avec sa jauge comme les autres.

Le questionnaire a une **partie facultative** sur l'intimité, qu'on peut sauter, et qui ne s'affiche que si les romances sont actives dans le monde. Les PNJ de fond tirent cette facette à graine fixe selon leur culture. L'IA ne la reçoit que si le réglage « Récit » le permet, et jamais pour un personnage qui ne serait pas adulte.

### 10.2 Les centres d'intérêt

Les aspirations disent ce qu'une personne **veut obtenir** (un but, avec un horizon). Les centres d'intérêt disent ce qui l'**attire ou la rebute durablement**, et avec quelle force.

**Tout le monde a tous les centres d'intérêt** (décision de l'auteur, 26 novembre), sur une jauge de −100 à +100, comme les pôles :
- **+100** : passion, la personne le priorise, l'étudie, le pratique, l'explore ;
- **0** : indifférence (« ne s'en soucie pas », une information, pas une absence, `specs/psyche-pnj.md` §2) ;
- **−100** : dégoût, elle l'évite, le méprise, s'en indigne.

À l'écran, des bandes nommées (de « dégoûté » à « passionné ») ; la fiche montre les **quatre ou cinq plus marqués**, et le reste se déroule, dégoûts compris. On ne stocke que les valeurs différentes de zéro : le reste vaut indifférence.

**La liste** est fermée et commune, une trentaine d'entrées, modifiable par monde plus tard : musique, danse, contes et poésie, foi, magie, savoir et histoire, nature et chasse, animaux, artisanat, art, commerce et argent, jeu et paris, boisson, bonne chère, combat et duel, sport et épreuves de force, politique et pouvoir, intrigue et ragots, voyages, mer, famille et enfants, amitié et fêtes, séduction, sexualité, luxe et parure, solitude et méditation, justice et ordre, crime, mort et occulte, nouveauté et inventions. **La sexualité est une entrée comme une autre**, avec une seule différence : elle n'est affichée, remplie par le questionnaire et envoyée à l'IA que si les romances sont actives dans le monde, le réglage « Récit » le permet et le personnage est adulte.

**Ce que ça change en jeu** :
- une passion **ajoute des créneaux à la routine** (le joueur au tripot le jeudi soir, la dévote au temple à l'aube) ; un dégoût **en retire** (l'abstinent fuit la taverne) ;
- l'IA reçoit les **trois intérêts les plus forts et le dégoût le plus fort** de chaque présent (le contexte d'un modèle local est compté), pour des sujets de conversation et des réactions ;
- partager une passion **rapproche**, heurter un dégoût **éloigne** : l'attitude bouge par les événements, avec l'amortissement existant (`applyDelta`).

**Ce que font les jeux de référence**
- **Dwarf Fortress** : chaque nain a **toutes** ses facettes de personnalité et **toutes** ses valeurs, chacune sur une échelle, plus des préférences et des aversions (matériaux, créatures, mets). C'est le modèle le plus riche, et celui qu'on suit : une liste complète, une valeur pour chaque entrée, signée.
- **Les Sims 4** : des **goûts et dégoûts** sur des activités, de la musique, des couleurs, qui orientent le choix des actions et les conversations. Retenu : le dégoût est aussi utile que la passion.
- **RimWorld** : une **passion** (aucune, mineure, majeure) sur chaque compétence ; travailler sur une passion rend heureux. Retenu : la passion donne envie de faire, pas seulement de parler.
- **Crusader Kings 3** : des traits et des styles de vie, mais pas de jauge par sujet ; deux personnages aux traits opposés se détestent. Retenu : l'effet sur l'attitude.

Le questionnaire finit par quelques questions sur les intérêts (« qu'est-ce qui te fait perdre la notion du temps ? », « qu'est-ce que tu ne supportes pas ? »). Les PNJ de fond tirent les leurs selon leur archétype et leur culture : la plupart des entrées restent à zéro, quelques-unes marquées.

### 10.3 Ce qu'on vit et ce qu'on montre

Un PNJ peut être en contradiction avec ce qu'il montre (décision de l'auteur, 26 novembre). Dans un pays très pieux qui condamne la sexualité, une personne qui la désire fort peut tenir en public le discours de l'État et fréquenter en secret un lieu caché ; ou bien l'assumer et militer.

Même mécanique que l'attitude perçue (ADR 0111) : chaque centre d'intérêt a sa **valeur vécue** et, quand elle diffère, une **valeur montrée** (`shown`). Le joueur ne voit que la valeur montrée ; la vraie reste côté serveur et se découvre (règle absolue 5).

**La norme.** Chaque ville (ou culture, ou religion dominante) porte une norme par centre d'intérêt, de −100 (condamné) à +100 (valorisé). Elle vient de la faction au pouvoir et de ses convictions (`worldview`, décision 9), et l'emprise dit à quel point on la fait respecter.

**Le choix d'une personne** quand son goût s'écarte de la norme se calcule, à graine fixe, depuis l'écart, l'emprise et sa psyché (indépendance ↔ autorité, prudence ↔ impulsivité, ses convictions) :
- **se conformer** : le goût baisse lentement (amortissement) ;
- **cacher** : la valeur montrée s'aligne sur la norme ; la routine gagne des **créneaux clandestins** vers des **lieux cachés** (une pièce secrète du bloc « Pièces », un cercle discret) ; ces rassemblements sont des événements cachés (§7.3) ;
- **assumer** : il le montre, au risque des événements de répression (arrestation, opprobre) ;
- **militer** : il rejoint ou fonde un groupe d'intérêt ou une faction contre la norme ; une emprise forte en fait des révolutionnaires, une emprise faible des réformateurs.

**Le juste milieu.** Par défaut, on montre ce qu'on vit : pas de valeur montrée, pas de façade. Une façade n'apparaît que s'il y a **à la fois** un écart avec la norme et une pression pour le cacher ; dans une ville tolérante, presque personne ne cache rien. La psyché pèse aussi, par un septième pôle `franchise ↔ dissimulation` (décision de l'auteur, 26 novembre) : une personne franche assume même au risque d'en payer le prix, une personne dissimulatrice se compose une façade même sans grand risque. Le moteur est calibré par des tests de répartition, à graine fixe : dans une ville moyenne, la grande majorité des gens n'a aucune façade, une minorité cache un goût, quelques-uns militent. Les seuils exacts se règleront en jouant.

**Ce qui est codé (V3.2-40, ADR 0131).** Les normes vivent sur le bloc « Régime » de la ville (`norms`, réglées par le MJ, faute de lien vers une faction au pouvoir). À chaque enregistrement d'un bloc `personality`, le serveur cherche la ville de la personne (`works_at`, `located_in`, puis `part_of`) et calcule, à graine fixe, la posture et la valeur montrée de chaque intérêt (`facadeFor`, `src/core/psyche/facade.ts`), avec l'emprise de l'équilibre. Il les écrit dans le bloc, comme la façade d'attitude de l'ADR 0111 ; ce que le client envoie pour elles est ignoré. Un lecteur qui n'est ni MJ ni auteur du bloc ne reçoit que la valeur montrée, sans posture, sans sexualité ni intimité. Pas encore codé : le goût qui baisse en se conformant, les créneaux clandestins et les lieux cachés, les secrets découverts servant de levier.

**Les secrets ont un usage.** Inspiré des secrets de Crusader Kings 3 : un goût caché découvert devient un **secret** connu de quelqu'un, qui peut servir de levier (chantage, faveur, dénonciation) ; dénoncé, il devient un événement visible. Les lieux cachés laissent des traces (§7.3, Shadows of Doubt), et un informateur peut en parler, vrai ou faux (§3.1).

## 11. Ce qui est stocké, et ce qui ne l'est jamais

| Stocké | Où (à préciser dans `docs/SCHEMA.md`) |
|---|---|
| Les agrégats de la ville, régime compris | bloc `settlement` |
| La date de la dernière semaine tirée, par ville | bloc `settlement` |
| L'agenda et les états des personnes, ancrées ou non | une table dédiée, une ligne par exception (migration à écrire) |
| Les événements gardés (§8) | `session_events` pour ce que le personnage a vu ; la chronologie du monde (ADR 0048) pour les événements `week` |
| L'archétype corrigé d'un PNJ du wiki | bloc `personality`, champ `routine` |

**Jamais stocké** : la position d'une personne, la présence d'un lieu, les clients d'un soir, les événements à l'heure qui n'ont touché personne. Tout cela se recalcule.

**Dans la rue** (V5-65, ADR 0231) : la page d'une ville est un lieu de type `street`. La scène y porte la ville, donc ses services et ses événements y répondent ; le moteur n'y tire personne.

Coût par tour : un calcul pur sur les gens attachés au lieu (quelques dizaines), une lecture de l'agenda du lieu (une requête). Coût d'un rattrapage : un calcul pur par semaine écoulée, et l'écriture des seuls événements gardés.

## 12. La chronique figée et le monde qui vit

L'ADR 0104 fige la chronique d'avant la partie (l'histoire générée à la Dwarf Fortress). Cette spec ne la touche pas : elle fait vivre **le présent**, à partir du point où la chronique s'arrête. Les agrégats de départ de chaque ville sortent de la génération de l'histoire ; ensuite, seuls les événements de cette spec les font bouger.

## 13. Ce qui existe déjà (inventaire du 26 novembre)

| Brique | Où | Sert à |
|---|---|---|
| Ville en agrégat, `deriveSeed`, `materializeOccupants` (auberge : aubergiste, personnel, clients par moment) | PR #17, `src/core/worldgen/` (pas encore fusionnée) | Graines (§1), personnel (§3) ; les clients « par moment » deviennent des gens attachés à l'heure |
| `SeededRng` | `src/core/dice/rng` | Tous les tirages |
| Tirage `pnj` et esquisses, ancrage à l'interaction, `promoteToEntity` | `sceneSketches.ts`, `promotion.ts` | Nommer un occupant, l'écrire dans le wiki (§3) |
| Axes `wealth` et `zone` lus sur le lieu et ses parents | `src/core/generators/sceneVariant.ts` | Lire la richesse et la taille de la ville |
| Bloc `personality` : six pôles, `priority`, aspirations sur trois horizons | `src/core/schemas/blocks/personality.ts` | Psyché (§4.3, §10) ; il manque le champ `routine` |
| Pôles tirés au hasard bornés à ±60, `priorityFromPoles` | `src/core/psyche/random.ts` | Psyché des PNJ de fond (§10) |
| Archétype visuel (deux pôles dominants) | `src/core/psyche/archetype.ts` | Affichage seulement ; ce n'est **pas** l'archétype de routine |
| Amortissement `applyDelta` (rendements décroissants) | `src/core/psyche/apply.ts` | Effets bornés des événements sur les agrégats (§7.4) |
| Bloc `worldview` et `worldviewTension` (écart PNJ ↔ faction) | `src/core/psyche/tension.ts` | Convictions d'une faction au pouvoir, tensions (§6) |
| Relations `member_of`, `leads`, `serves`, `located_in`, `part_of` | `src/core/relations/inverses.ts` | Qui gouverne, qui habite où ; pas de « travaille à » (à décider : `serves` ou un type nouveau, par migration) |
| Horloge, jours de la semaine, ellipses | `scene.ts`, `calendar/weekday.ts`, `elapsed.ts` | Le jour et l'heure de `position()` ; les jours de routine |
| Pièce par personne | `scenePresence.ts` (V3.2-28) | Où chacun se tient dans le lieu (§5) |
| Découvertes `mentioned` / `known` / `detailed` | `src/core/rules/discovery.ts` | Événements cachés, rumeurs (§7.3, §9) |
| Chronologie du monde, genres `war`, `disaster`, `battle`, `betrayal`… | `src/core/timeline/worldTimeline.ts` (ADR 0048) | Garder les événements `week` (§11) |
| Journal de séance | `session_events` | Garder ce que le personnage a vu (§11) |

Rien n'existe encore pour les archétypes de routine, l'agenda, le régime d'une ville, le catalogue d'événements, le rattrapage ni le questionnaire.

## 14. Découpage

Les tickets détaillés vivent dans [`docs/backlog-v3.2/07-vie-du-monde/`](../docs/backlog-v3.2/07-vie-du-monde/00-contexte.md) ; le tableau ci-dessous en est le résumé.

| Ticket | Contenu | Modèle conseillé | Dépend de |
|---|---|---|---|
| V3.2-29 | Noyau : format d'archétype, liste de départ, `position()`, gigue, absences, tests | Opus | PR #17 (graines) |
| V3.2-30 | Noyau : gens attachés à un lieu (personnel, habitués, logés, de passage), séjours, tests | Opus | V3.2-29 |
| V3.2-31 | La présence calculée remplace la liste manuelle du solo ; arrivées et départs comme faits du tour | Opus | V3.2-30, G-4 |
| V3.2-32 | L'agenda : table, proposition de l'IA validée par le moteur, saisie du MJ | Opus (migration) | V3.2-31 |
| V3.2-33 | Régime : agrégats du bloc `settlement`, retour à l'équilibre | Opus | G-3 |
| V3.2-34 | Événements : catalogue, fréquence, visibilité, effets bornés, tirage à l'heure autour du personnage | Opus | V3.2-32, V3.2-33 |
| V3.2-35 | Rattrapage et nouvelles qui voyagent | Opus | V3.2-34 |
| V3.2-36 | Questionnaire de psyché à la création, banque de dilemmes, aspirations, partie intimité | Sonnet (interface), Opus (banque) | — |
| V3.2-38 | Les absents : page née d'un témoignage attribué, personnalités publiques connues d'avance | Opus | V3.2-31 |
| V3.2-39 | Découverte différée d'un événement non remarqué (vol à la tire) | Opus | V3.2-34 |
| V3.2-37 | Archétype déduit du métier, corrigeable dans la fiche ; pôles qui teintent la routine | Sonnet | V3.2-29 |

V3.2-36 ne dépend de rien et peut se faire à tout moment. V3.2-29 et V3.2-30 sont du noyau pur, testables en millisecondes.

## 15. Questions ouvertes

| Question | Recommandation |
|---|---|
| Faut-il un catalogue d'événements par culture ou par biome ? | un catalogue commun, avec des poids par culture plus tard (règle des trois) |
| Que devient une personne de passage qu'on a ancrée dans le wiki ? | elle repart quand même à la fin de son séjour ; on peut la retrouver ailleurs, sa ville suivante est tirée |
| Le MJ humain voit-il les événements cachés ? | oui, filtrés par `visibility_level` côté serveur, comme tout secret de MJ |
| Les agrégats du régime sont-ils visibles des joueurs ? | non ; ils perçoivent des signes (gardes, rumeurs, prix), jamais les nombres |
| Un événement peut-il viser le personnage joué (un vol à la tire) ? | oui, mais il passe par les règles (jet du moteur), jamais par la narration seule |

## 16. La condition matérielle d'une personne (Fable, 21 décembre, V4-213)

Demande de l'auteur du 20 décembre. La psyché dit ce qu'une personne veut ; la condition dit ce dont elle manque. C'est le pont entre les agrégats d'une ville et ses individus. Ticket : V4-221. Décision : ADR 0182.

### 16.1 Ce qu'elle porte

| Champ | Valeurs |
|---|---|
| **aisance** | misère, pauvreté, juste assez, aisance, richesse |
| **dette** | aucune, ou un poids (légère, lourde) et un créancier (une personne, une guilde, un temple, l'État ; V4-48) |
| **faim** | oui quand la ville a faim et que l'aisance est sous « juste assez » |
| **travail** | en place, précaire, sans travail |
| **dépendance** | aucune, ou une substance et son degré (V4-218) |
| **statut** | libre, ou l'une des formes de servitude (`specs/histoire-du-monde.md` §13.6) |

### 16.2 D'où elle vient

Elle se **tire à la découverte, à graine fixe**, et ne se garde pas (règle 16) : même personne, même ville, même date de découverte, même condition.

- L'aisance part de l'archétype de vie (un noble, un journalier) et se décale d'après la ville : un cran vers le bas quand la `misere` de la ville dépasse 0,3, un de plus pendant une famine ; un cran vers le haut dans une ville de richesse au-dessus de 1,2. Les classes de la ville (V4-39) donnent les parts de chaque cran quand elles existent.
- La dette suit l'aisance (une personne sur trois dans la misère ou la pauvreté, une sur dix au-dessus) et la monnaie du lieu (V4-48).
- La dépendance suit la part de consommateurs de la ville (§13.5 de l'histoire) ; le statut suit sa part de personnes asservies.

**Ce qui change en cours de partie** est une exception datée, comme pour l'agenda (§5.1) : un PNJ ruiné par le personnage, payé par lui, endetté par une intrigue, sevré. Seules ces exceptions se gardent. Où : le ticket V4-221 le dit, et demande à l'auteur avant toute migration.

### 16.3 Ce qu'elle pousse à faire

Une liste fermée de **pentes**, lue par le moteur, jamais par l'IA : accepter un pot-de-vin, voler, dénoncer, rejoindre une bande, partir, se vendre ou vendre un proche, demander de l'aide.

- La **pression** d'une personne va de 0 à 100 : misère 60, pauvreté 30, juste assez 10, au-dessus 0 ; plus 20 pour une dette lourde (10 légère), 15 pour la faim, 15 sans travail, 25 pour une dépendance en manque. Bornée à 100.
- Chaque pente a un **seuil** de pression, que la psyché déplace : les convictions de la personne (`richesse ↔ honneur`, `ordre ↔ liberté`, `individu ↔ collectif`, `specs/psyche-pnj.md`), ses lignes rouges et ses attaches relèvent ou abaissent le seuil du vol, du pot-de-vin, de la dénonciation. Une ligne rouge ne cède jamais. La psyché ne s'efface donc pas : une personne d'honneur dans la misère refuse encore, plus difficilement.
- Devant une offre d'argent, la pression donne un **bonus au jet** de qui propose (`pression / 20`, arrondi vers le bas, de 0 à +5) : le moteur choisit toujours le DD, la condition ne fait que le déplacer.
- La routine se teinte (§4.3) : une personne sans travail traîne sur la place et à la porte des ateliers ; une personne qui a faim est à la soupe du temple à l'heure où on la sert.
- Les intrigues gagnent une condition de rôle, `in_need` (une pression au-dessus d'un seuil), dans `intrigues/gabarits.ts`.

### 16.4 Le personnage

Son aisance se lit de sa bourse et de son train de vie (V4-97). Les PNJ la jugent **sur ce qu'ils voient** (vêtements, monture, ce qu'il dépense devant eux), jamais sur sa fiche (décision de l'auteur du 27 novembre).

### 16.5 Visibilité

La condition d'une personne suit les découvertes (règles 5 et 6) : l'aisance se voit, la dette et la dépendance sont des secrets qu'on découvre (indices, V3.2-81, rumeurs, aveux). L'IA ne reçoit que ce que le personnage sait, plus la part réservée au MJ dans le cadre de l'ADR 0117.

### 16.6 La dépendance, telle que codée (V4-218, 28 décembre 2026)

Une seule règle pour le personnage et pour les PNJ : `src/core/rules/dependance.ts`, une famille de plus des afflictions (`dependance`), dans un effet qui dure. Aucune migration.

**Les chiffres sont des données.** Le ruleset en porte deux sortes de fiches : `dependence` (une règle, bloc `dependence` : la table des degrés) et `substance-<clé>` (un objet, bloc `substance` : degré, DD propre, caractéristique du manque, effet dans le vocabulaire commun, poison du SRD, lot d'où tirer des doses ; son prix est dans `item_properties.cost`). Sans fiche, une substance ne se prend pas ; sans table, elle n'installe rien. La règle est **recopiée dans l'état** à chaque prise : le temps qui passe ne relit jamais le ruleset. Une fiche corrigée joue à la prise suivante.

**La prise** (solo) : « je fume de l'opium », « je mâche la feuille de coca ». La dose sort du sac : une dose achetée, sinon une plante cueillie et reconnue qui se prend telle quelle, sinon un lot en gros qu'on entame (les autres doses restent). En combat, elle prend l'action. Une dose reprise renouvelle l'effet, elle ne s'y ajoute pas. À la table, le MJ fait prendre une dose depuis « Exposer à… », onglet « Substance ».

**Tant que rien n'est installé**, les prises récentes dorment dans l'effet : la fiche de la personne qui joue ne les montre pas, elles s'oublient après la fenêtre. Ensuite la fiche dit « Dépendance : … » ou « En manque : … ».

**Le manque** se joue à l'aube, dans le même passage que les poisons : un voyage ou une longue attente rejoue chaque aube. Son Épuisement **ne s'empile pas** d'une aube à l'autre et part avec la réussite, la prise, le soin ou la guérison. Un Repos long retire un niveau d'un manque moyen, aucun d'un manque sévère. Un jour de repos écrit par la personne (« je me soigne ») donne un test de Médecine : réussi, l'Avantage au prochain jet. Restauration partielle lancée en solo compte pour une réussite, Restauration suprême et Guérison guérissent (`remedesDesSorts.ts`, qui soigne aussi poisons et peur).

**Un PNJ qui consomme** (V4-217) ne garde rien : `dependancePnj.ts` rejoue ses 120 derniers jours au moins avec ces mêmes fonctions et des dés tirés de sa graine et du jour. Le personnage voit des signes (sueur, tremblements, air absent), jamais la substance ni le mot (règle 5). Ce qu'il en tire (pression +25, vendre un secret pour une dose, garder une dose donnée) est à V4-221, avec les exceptions datées du §16.2.

**Acheter une dose** : une fumerie, ou quelqu'un qui revend, propose l'opium et quatre autres drogues qui changent chaque semaine, au prix de leur fiche et au cours local des drogues (loi, taxe, marché noir). Les substances magiques ne s'y vendent pas.

### 16.7 Ce que le code a fixé (V4-221, 28 décembre 2026)

- **Le rang est fixe, la ville le décale.** Le tirage ne lit que la graine et l'archétype ; richesse et famine de la ville font monter ou descendre d'un cran ou deux, sauf pour les 40 % de gens qu'elles épargnent. La date de découverte ne compte donc pas. Une fiche du wiki sans graine en a une, tirée de la ville et de son identifiant.
- **Rien ne se garde ici** : qui a été ruiné (état `ruined`) ou pris parce qu'il n'avait plus rien (rôle `in_need`) se relit des intrigues (`intrigues/manque.ts`).
- **« Dans le besoin »** veut dire une pression de 50 au moins (`DANS_LE_BESOIN`).
- **L'offre d'argent** se reconnaît par un lexique fermé dans la phrase du joueur. Le bonus abaisse le DD. Une ligne rouge écrite sur la fiche se lit par mots-clés, pente par pente ; l'IA n'en juge pas.
- **Les vols** ont pour auteur un présent dont la pente cède, ou un malfrat ; à défaut, quelqu'un de passage.
- **Au récit**, deux présents au plus par tour. Une personne asservie n'y est pas : son statut se dit déjà.
- **Le personnage** est jugé au train de vie qu'il a vécu ; sans train de vie connu, il passe pour quelqu'un d'ordinaire. Ses vêtements et sa monture ne comptent pas encore.
- **La dépendance** (V4-218) pèse 25 de plus quand la dose manque, pour les personnes que le personnage a devant lui : l'offre d'argent et le récit en tiennent compte. Les intrigues et les vols, tirés pour toute la ville, l'ignorent.
- **Les classes et les institutions** (V4-39, `specs/histoire-du-monde.md` §27) : la classe d'une personne suit son métier et son aisance ; qui est d'une guilde ou d'un ordre n'est jamais dans la misère, sauf par une intrigue.
- **Rejoindre une bande** (V4-216) n'existe que là où l'histoire en connaît une sur une route de la ville ; le récit la nomme par son chef. Les intrigues en tirent un gabarit, `l_appel_de_la_bande` : la personne tentée part (`fled`) si personne ne la retient. L'effectif de la bande n'en change pas.

## 17. Le tamis du présent (Fable, 21 décembre, V4-213)

Le tamis de l'histoire (V3.2-193) choisit ce qui entre dans la frise. Celui-ci choisit, parmi les faits simulés près du personnage, ceux qui viennent au-devant de lui. Il ne crée rien : c'est le « tri d'histoires » des simulations à la Dwarf Fortress. Ticket : V4-222.

### 17.1 Les fils

Un **fil** est une suite de faits liés par leurs causes, encore en cours : une bande qui grossit sur la route qu'on doit prendre, un marchand ruiné par un monopole, une famille dont le fils a été vendu. `filsProches(faits, lieu, date)` est une fonction pure : elle part des faits récents (le journal d'après le présent, les événements `week` des villes proches, les intrigues, les bandes, les pénuries, les passages), remonte leurs causes par `chaineDesCauses` (V4-223) et regroupe ceux qui partagent une cause ou un sujet. Un fil a un identifiant stable : celui de son fait le plus ancien.

« Proche » veut dire : la ville du personnage, celles à deux liens au plus, la route qu'il suit, et tout ce qui touche une personne qu'il connaît (`discovery`).

### 17.2 La note

```
note = 3 × lien avec le personnage (une personne connue, un lieu visité, une suite de ses propres faits : 0 à 1)
     + 2 × proximité (1 dans la ville, 0,5 à un lien, 0,25 à deux)
     + 2 × gravité (l'importance du fait le plus lourd, 0 à 1)
     + 1 × nouveauté (1 si le fil a un fait de moins de sept jours, puis décroît)
     − 3 si le fil a été montré depuis moins de trois jours, sous la même forme
     − 1 par fil du même genre parmi les cinq derniers montrés
```

Le lien avec le personnage pèse le plus lourd : à gravité égale, ce qui touche une personne connue passe avant un fait lointain. Les suites des faits qui pèsent (`specs/histoire-du-monde.md` §13.8) comptent comme liées à lui : le monde lui répond.

### 17.3 Le débit

Trois fils au plus par jour de jeu, un seul par scène, aucun pendant un combat. Un fil sous une note plancher ne se montre pas : un jour sans histoire est un jour normal.

### 17.4 Les formes

Un fil arrive toujours par un moyen qui existe, choisi d'après ce qu'il est et ce que le personnage peut percevoir :

| Forme | Quand | Par quoi |
|---|---|---|
| Une rumeur | Le fait est ailleurs, ou caché | Les rumeurs (V3.2-35), au délai des nouvelles (V4-46) |
| Une demande | Une personne du fil est présente et dans le besoin (§16.3) | Une offre de quête (V4-24) |
| Un événement de la scène | Le fait arrive ici et maintenant | Les événements de la ville (§7) |
| Un détail à raconter | Le fait a laissé une trace visible | Ce que le moteur donne à raconter (V4-21) |

Le même fil ne revient pas deux jours de suite sous la même forme. Le tamis rend, pour chaque fil montré, les identifiants des faits dont il est fait : rien n'est montré qui ne soit au journal.

### 17.5 La liberté d'abord

Le personnage peut ignorer un fil (`docs/CAP.md`). Le fil continue sans lui, par la simulation ; ses suites reviennent plus tard comme des faits nouveaux, donc comme un fil qui a grossi.

### 17.6 Ce qui se garde

La mémoire courte du tamis, les vingt derniers fils montrés (identifiant, forme, jour), et les faits que le dernier passage de la semaine a laissés (vingt-quatre au plus, vingt-huit jours au plus), dans l'état de la scène : les relire à chaque tour coûterait des chargements. Les fils eux-mêmes se recalculent.

### 17.7 Ce que V4-222 a fixé (28 décembre 2026)

- **La note** s'ajoute deux garde-fous : jamais deux jours de suite sous la même forme, quelle que soit la note ; deux points de moins par passage resté sans suite, qu'un fait nouveau efface.
- **Le lien** vaut 1 pour une personne connue, une suite de ses actes ou une affaire dont il a accepté la quête ; 0,5 pour une ville déjà visitée.
- **Les liens entre villes** : deux villes d'une même région sont à deux sauts dans l'arbre des lieux, ce qui compte pour un lien.
- **Un secret n'a pas de phrase** : il n'arrive que par une demande d'aide, d'une personne présente qui ne se méfie pas du personnage. À la destinée anonyme, personne ne demande rien.
- **Les nouvelles qui voyagent** (§8.1) attendent dans la même réserve : le personnage ne peut en porter une ailleurs qu'une fois qu'elle lui a été dite. Quand la correction arrive avant que la version déformée ait été dite, c'est la nouvelle juste qui la remplace.
- **Le code** : `src/core/rules/tamisDuPresent.ts` (les poids : `POIDS_DU_TAMIS`), appelé par `src/server/services/quetesDuTour.ts`. Une couche nouvelle donne ses faits au format `FaitProche` dans `faireVivreLesIntrigues`.

---

## 18. La loi et le crime (Opus, 28 décembre, V4-47)

### 18.1 La loi d'une ville

Sept délits : meurtre, coups et blessures, vol, escroquerie, sacrilège, magie en pleine rue, évasion. Cinq peines, de la plus légère à la plus lourde : toléré, amende, geôle, bannissement, mort. La loi se calcule (`src/core/worldgen/loi.ts`), elle n'est jamais stockée.

| Ce qui pèse | Effet |
|---|---|
| Les mœurs (V4-35) | L'autorité durcit presque tout ; la piété punit le sacrilège et craint la magie ; la nouveauté tolère la magie ; une ville belliqueuse passe sur une rixe ; l'entraide ne pardonne ni le vol ni l'escroquerie |
| Les traces des crises (V4-36) | Un pouvoir sans partage durcit tout, une charte et un conseil adoucissent ; un tribunal de la foi vise le sacrilège et la magie |
| L'emprise, à l'équilibre | Un peu plus de rigueur partout : les peines ne changent pas d'une semaine à l'autre |
| Le régime du jour | Le zèle de la garde et sa corruption, qui bougent, eux, avec les événements |
| La taille et l'accueil | Sous 400 habitants, pas de geôle : on chasse ; une ville fermée aux étrangers chasse aussi |
| La graine de la ville | Un petit écart par délit : deux voisines n'ont pas tout à fait les mêmes usages |

Aucune ville ne tolère un meurtre, ni ne laisse un vol ou une escroquerie impunis. Le rang protège : qui vit richement dans une ville corrompue, la noblesse dans une ville autoritaire (le train de vie du personnage, V4-97), personne là où il y a une charte ou un conseil ; jamais pour un meurtre.

Sur Anteau, le vol vaut une amende dans deux villes sur cinq, la geôle ou le bannissement dans les autres ; le meurtre vaut la mort dans deux villes sur trois.

### 18.2 En partie

Un haut fait vu (V3.2-166) qui est un délit d'ici amène la garde, ou non : la chance suit le zèle, le nombre de témoins (quatre comptent) et la gravité. Le serveur lance le dé, le moteur décide (règle 8). Se défendre contre un agresseur n'est pas un délit.

La garde se présente au tour où le combat est fini, dit ce qu'elle exige et attend. Le personnage répond en mots :

| Réponse | Suite |
|---|---|
| Payer | L'amende quitte la bourse, l'affaire est close ; bourse trop maigre : le cachot |
| Soudoyer | La moitié de l'amende, si la garde est corrompue ; sinon le cas s'aggrave d'un cran |
| Se rendre | Le cachot pour une durée fixée, le bannissement, ou la cellule avant l'exécution |
| Partir, refuser, fuir, attaquer | La ville le recherche ; un bannissement, lui, est obéi |

Rien d'autre n'est tranché : parlementer se raconte, la garde attend. La captivité se raconte avec des jets ordinaires (décision de l'auteur, 28 novembre) ; le moteur ne garde que la fin de la peine. Une personne recherchée, ou bannie et restée ou revenue, peut être reconnue une fois par jour passé en ville. Les démêlés sont gardés par ville dans la scène (`justice`, facultatif) : « Annuler ce tour » les défait.

### 18.3 Qui sait quoi

Le récit reçoit la loi d'ici et l'affaire en cours dans la partie réservée au MJ. Le MJ lit les peines et la garde dans le bloc « Ville ». La personne qui joue ne voit, sur la page de la ville, que les lois apprises : en la demandant (« quelles sont les lois ici ? »), ou quand la garde l'applique. Chacune est une facette de la ville, `law:<délit>` (`entity_facet_discoveries`, sans migration) ; les peines sont calculées côté serveur, et seuls les délits appris partent vers l'écran (règle 5).

## 19. Le régime, la justice et la contestation au présent (Fable, 30 décembre, V4-276)

La conception est dans `specs/societes.md` §2. Ce qui touche la vie du monde au présent :

- **Le bloc « Régime »** garde ses sept agrégats. La légitimité et l'emprise sont celles que lisent les axes du régime (§2.4 là-bas) ; le MJ y écrit les axes, une loi ou un droit, et ce qu'il écrit l'emporte.
- **Qui juge** (§2.5) complète le §18 : les peines, le zèle et la corruption ne changent pas ; la procédure dépend du régime et des coutumes.
- **Les événements de la semaine** (§7) reçoivent les degrés visibles d'une contestation (supplique ou vote, refus de l'impôt, grève, émeute) ; les degrés bas sous une garde zélée sont des événements cachés (§7.3).
- **Le tamis du présent** (§17) en fait des fils ; deux faits qui pèsent s'ajoutent à la liste de V4-220 (`contest_helped`, `contest_broken`).


---

## 20. Le fil de vie : les personnes rencontrées ont une vie qui avance (Fable, 30 décembre, V4-273)

Demande de l'auteur du 30 décembre. Aujourd'hui une personne ordinaire est une photographie : sa condition (§16) se tire de sa graine et de sa ville, et rien ne lui arrive entre deux visites. Le fil de vie fait avancer cette photographie, saison après saison, pour les personnes qui comptent dans la partie. Décision : ADR 0211. Code : V4-274.

### 20.1 Ce qui existe, et ce qui manque

| Sujet | Ce qui existe | Ce qui manque |
|---|---|---|
| La condition | aisance (cinq crans), dette, faim, travail, dépendance, statut ; la pression de 0 à 100 ; sept pentes à seuil que la psyché déplace (`worldgen/condition.ts`, §16) | qu'elle bouge avec ce qui arrive **à la personne** |
| Le toit | sept toits et les quatre marches de qui ne paie plus (`specs/societes.md` §10.4) | qui les descend, et quand |
| La routine | l'archétype de vie, l'agenda et ses quatre états datés (`life_agenda` : rendez-vous, prison, blessure, fuite) | une routine qui change avec la vie |
| La famille | le foyer calculé, les liens, les unions (V4-238, V4-49), la longévité (V4-41) | des noces, des naissances, des deuils qui arrivent |
| Le rattrapage | la ville rattrape ses semaines à l'arrivée du personnage (V3.2-201) ; une personne dépendante **rejoue** ses 120 derniers jours à graine fixe sans rien garder (`dependancePnj.ts`) | la même méthode pour toute la vie d'une personne |
| Ce que le personnage a fait | le journal de la partie, la mémoire des PNJ, les états `ruined` et `in_need` des intrigues | que cela pèse sur la suite de leur vie |

### 20.2 Qui a un fil

Trois cercles, et un plafond.

| Cercle | Qui | Depuis quand |
|---|---|---|
| les personnes rencontrées | celles qui ont une page, ou une graine que la partie connaît (on leur a parlé, on les a payées, volées, combattues) | le jour de la rencontre |
| les notables | qui tient une charge, une maison, une institution dans une ville visitée | le jour de la première visite |
| les proches | le foyer d'une personne des deux premiers cercles (V4-238), à un degré | avec elle |

**Quarante fils au plus par ville visitée, quatre cents par partie** (choix maison). Au-delà, les personnes que l'on n'a pas revues depuis le plus longtemps redeviennent calculées ; ce qui a déjà été **dit** d'elles reste vrai (§20.9). Tous les autres habitants restent ce qu'ils sont aujourd'hui : une graine et une ville.

### 20.3 Ce que porte un fil

Rien de neuf dans les mots : le fil est la **suite datée** de ce que la condition porte déjà.

| Champ | Valeurs | Reprend |
|---|---|---|
| la bourse | les cinq crans d'aisance ; jamais un compte au sou près | `AISANCES` |
| la dette | aucune, légère, lourde, et envers qui | `CREANCIERS` |
| le toit | l'un des sept toits | `specs/societes.md` §10.4 |
| le travail | en place, précaire, sans ; et son métier | `condition.ts`, l'archétype |
| la santé | valide, malade, blessée, diminuée, morte | l'agenda `injured` ; la mort datée (V4-175) |
| les liens | foyer, union, enfants, amitiés et haines | V4-238, V4-49 |
| les faits de vie | une liste datée, chaque fait avec sa cause | §20.6 |

### 20.4 Le pas : la saison, rejouée

**Le fil n'est pas gardé : il est rejoué.** À l'arrivée du personnage dans une ville, le moteur reprend chaque personne qui a un fil au jour de son départ dans le fil (la photographie du §16, la même qu'aujourd'hui) et déroule les saisons écoulées, à graine fixe : la graine de la personne et le rang de la saison. Même partie, mêmes vies. C'est la méthode de la dépendance des PNJ, étendue.

Par saison et par personne, **dans cet ordre**, et trois tirages au plus :

1. **Ce que le personnage lui a fait** dans la saison (§20.8), lu au journal. Cela pèse d'abord et sans tirage.
2. **Ce qui est arrivé à sa ville** : famine, épidémie, guerre, siège, édit, bande sur la route, prix (les faits de la ville, V4-220, V3.2-201). Chaque fait a un effet écrit sur la condition, par métier (une disette frappe l'aubergiste par ses coûts et le journalier par sa faim ; un édit de plafond des gages frappe qui vit de ses bras). Les 40 % de gens que la ville épargne (§16.7) restent épargnés.
3. **Sa condition** : la chaîne matérielle avance d'un cran au plus (§20.5).
4. **Sa conduite** : sous la pression, une pente, choisie par ses valeurs (§20.5).
5. **Un événement de vie**, s'il y a lieu (§20.6).

**Un changement par personne et par saison**, et sa conséquence. Une vie ne bascule pas en trois mois sans cause forte.

### 20.5 La chaîne matérielle

Six crans, descendus un par saison au plus, sauf choc (un vol, un incendie, un deuil du soutien du foyer) :

| Cran | Ce qui se passe | Lu sur |
|---|---|---|
| 1. le revenu baisse | le travail passe de « en place » à « précaire », ou l'affaire perd ses clients | la ville, le personnage |
| 2. la bourse baisse | l'aisance perd un cran | `AISANCES` |
| 3. le loyer n'est plus payé | la première des quatre marches | `specs/societes.md` §10.4 |
| 4. le toit se perd | un toit plus bas : chez des proches, la salle commune, la rue | les sept toits |
| 5. la faim | `faim` devient vraie, même sans famine en ville | `condition.ts` |
| 6. le corps cède | la santé baisse d'un cran ; à la rue en hiver, davantage | la santé |

**À chaque cran, la pression se recalcule** par la formule qui existe (§16.3), et **une pente est prise**. Les sept pentes existantes restent ; quatre s'ajoutent, honnêtes et à seuil bas, pour que la première réponse à la gêne ne soit pas le crime :

| Pente | Seuil | Ce qui la fait réussir | Ce que cela donne |
|---|---|---|---|
| `seek_work` chercher du travail (**nouvelle**) | 10 | le travail de la ville : le rapport de vie, l'entrée dans le métier (`specs/societes.md` §5.2, §10.3) | un travail, souvent précaire d'abord |
| `sell_goods` vendre ses biens (**nouvelle**) | 25 | avoir quelque chose : outils, meubles, la maison | une saison de répit ; l'outil vendu, le métier se perd |
| `borrow` emprunter (**nouvelle**) | 30 | le crédit du lieu (`specs/societes.md` §5.8) ; un proche, une guilde, un temple | une dette, légère puis lourde |
| `ask_help` demander de l'aide | 40 | les portes du secours de la ville (`specs/societes.md` §5.5), les proches, le personnage | un secours ; une obligation |
| `take_bribe` accepter un pot-de-vin | 45 | une offre | de l'argent, un secret de plus |
| `beg` mendier (**nouvelle**) | 50 | la coutume du lieu (l'aumône est due, admise ou punie, `specs/societes.md` §1.4) | de quoi manger ; la honte, ou rien |
| `inform` dénoncer | 55 | quelqu'un à vendre, un pouvoir qui paie (`specs/societes.md` §9.3) | de l'argent ; une haine |
| `leave` partir | 60 | une autre ville à portée où vivre vaut mieux | un départ daté ; un retour possible |
| `steal` voler | 65 | une occasion | de l'argent ; une affaire de justice si elle est prise |
| `join_gang` rejoindre une bande | 70 | une bande qui recrute sur une route de la ville | elle part avec la bande |
| `sell_self` se vendre | 90 | là où la coutume et la loi le permettent, ou sous le manteau (`specs/societes.md` §6) | de l'argent ; ce que la ville en pense |

Les seuils des quatre nouvelles sont des choix maison. **La psyché garde le dernier mot**, comme au §16.3 : les convictions déplacent chaque seuil, une ligne rouge ne cède jamais. Deux personnes dans la même gêne ne font donc pas la même chose, et c'est écrit dans leur fiche avant que cela n'arrive. La pente prise est la plus basse dont le seuil est passé, qui peut réussir ici, et qu'elle n'a pas déjà épuisée (on ne vend ses lits qu'une fois) ; si elle échoue, la suivante à la saison d'après.

**La remontée** suit le même escalier dans l'autre sens, d'un cran par saison : un travail trouvé, une dette remise, un secours, une union, un héritage, la ville qui se relève. **Le personnage peut en être la cause** : donner de quoi vivre un mois arrête la descente une saison ; payer la dette l'efface ; embaucher (V4-296) rend le travail « en place » ; loger chez soi rend un toit. La personne s'en souvient (la mémoire des PNJ), et son fil le dit.

**Garde-fous de V4-49.** La pente `sell_self` et tout ce qui touche à l'intime ne concernent que des adultes (la maturité de l'espèce **et** dix-huit ans ; âge inconnu : jamais). Le réglage des contenus matures coupe la mise en scène, pas le fait : il est dit en une phrase sobre, ou tu.

### 20.6 Les événements de vie

Dix, fermés. Aucun n'arrive sans cause, et chacun change trois choses : la routine (l'archétype de vie), l'agenda, et ce que la personne dit.

| Événement | Sa cause, lue sur | Ce qui change |
|---|---|---|
| `wedding` des noces | les règles d'union (V4-49, `demandeEnMariage`), la parenté du lieu (`specs/societes.md` §4) | le foyer, parfois la ville de résidence |
| `birth` une naissance | une union, l'âge, l'usage `children` | le foyer ; une pression de plus sur la bourse |
| `bereavement` un deuil | la mort d'un proche qui a un fil, une épidémie, une guerre | le foyer ; si c'était le soutien du foyer, un choc sur la chaîne |
| `illness` une maladie | une épidémie en ville, la faim, la rue, l'âge | la santé ; le travail devient précaire |
| `injury` une blessure | le métier (mine, armes), une rixe, le personnage | l'agenda `injured` ; parfois « diminuée » pour de bon |
| `promotion` une place meilleure | une place vacante (une mort, un départ), l'ancienneté, une faveur | l'archétype, l'aisance |
| `ruin` une ruine | la chaîne arrivée au cran 4 ; une intrigue ; un vol | l'archétype (une aubergiste devient journalière), le toit |
| `departure` un départ | la pente `leave`, une noce, une levée, un bannissement | l'agenda `fled` ou un départ dit ; elle n'est plus là |
| `return` un retour | la cause du départ a cessé ; la guerre est finie | elle revient changée : un fait de plus à raconter |
| `death` la mort | l'âge et la longévité de l'espèce (V4-41), la maladie, la faim, la violence | la mort datée (V4-175) ; l'héritage (`specs/societes.md` §4) ; la place vacante |

Une place vacante n'est pas perdue : la `promotion` d'une autre personne la prend, à la saison suivante. L'auberge a quelqu'un d'autre au comptoir.

### 20.7 Qui tient à qui, et pourquoi

Repris de Caves of Qud, pour la méthode. Une personne **de renom** (un notable, un rang de guilde A ou plus, une personne qui pèse au sens de V4-267) est aimée ou haïe de un à trois **groupes** (`specs/societes.md` §2.2), **pour une raison dite**, tirée à graine fixe d'un fait de sa vie : « les tisserands lui en veulent depuis qu'elle a témoigné contre leur doyen », « le temple l'honore pour avoir nourri le lazaret ».

Lui nuire ou l'aider déplace la réputation du personnage auprès de ces groupes, par les hauts faits qui existent (`src/core/reputation/`) : aider qui est haï d'un groupe coûte auprès de ce groupe. La raison se raconte : c'est une chose que l'on apprend en demandant.

### 20.8 Ce que le personnage a fait

Huit gestes, lus au journal de la partie, qui pèsent en premier dans la saison où ils ont lieu :

| Geste | Effet sur le fil |
|---|---|
| l'avoir payée, lui avoir donné | selon la somme, mesurée en train de vie : un mois arrête la descente ; une saison remonte la bourse d'un cran |
| l'avoir volée | selon la somme, de même : la bourse descend d'un cran, ou la chaîne saute au cran 3 |
| l'avoir blessée | `injury` ; le travail devient précaire une saison |
| l'avoir aidée (une dette payée, un toit, un travail, un soin) | la remontée correspondante |
| l'avoir dénoncée | une affaire de justice (§18) ; prison ou bannissement ; son foyer subit le choc |
| l'avoir employée, puis renvoyée | le travail « en place », puis « sans » |
| avoir tué ou ruiné un proche | `bereavement` ou le choc du soutien perdu ; une haine |
| l'avoir déshonorée ou servie auprès d'un groupe | le §20.7 |

### 20.9 Ce qui se voit, et ce qui est gardé

**À la revisite, ce qui a changé se dit**, par les voies du retour en ville : une phrase par personne connue dont le fil a bougé, la plus lourde d'abord, trois au plus (« Odile ne tient plus l'auberge ; on la dit chez sa sœur, au faubourg »). Le tamis du présent (§17) y puise comme dans les autres faits. Une personne que l'on croise porte son fil dans sa tenue, son lieu, son heure, et le dit si on le lui demande, selon ce qu'elle veut bien dire (§16.5 : la dette reste un secret).

**Le canal de chaque fait** (`specs/histoire-du-monde.md` §31.5) : un fait de vie est une décision du moteur, dite par la plume ; un départ, une mort, une place reprise changent qui est présent (l'écran) ; la raison d'un attachement (§20.7) passe par le récit.

**Le rangement.** Le fil rejoué ne demande rien. Deux choses se gardent, et elles ont déjà leur place :

- **Un fait de vie dit au personnage est épinglé** : il s'écrit au journal de la partie (`session_events`, comme « ce que le personnage a vu », §11) et, pour une personne qui a une page, dans sa page. Au rejeu suivant, ce qui est épinglé l'emporte sur ce qui se recalcule : une règle changée ne réécrit pas ce que la personne qui joue a lu.
- **Un état qui change la présence** (prison, blessure, fuite) s'écrit dans `life_agenda` avec la source `event`, que la table prévoit déjà.

**Aucune migration n'est donc proposée.** Si le code montre que le journal ne peut pas porter un fait de vie tel quel, V4-274 **s'arrête** et montre la migration entière à l'auteur.

**La main du MJ** : un fait de vie écrit à la main sur la page d'une personne est épinglé comme les autres, et l'emporte.

**Au code (V4-274, ADR 0211, « Précisions du code »)** : les vies suivies se gardent dans la scène, pas au journal ni dans `life_agenda`, pour que « Annuler ce tour » les défasse ; à chaque retour, l'état atteint est épinglé et seule l'absence suivante se rejoue ; soixante vies par partie. Une personne sans page est suivie dès qu'on lui a parlé, vendu, donné ou pris quelque chose, si on la retrouvera à sa place (qui tient le lieu, qui y travaille, qui y a ses habitudes) ; quand elle dit son nom, sa vie passe à sa page. Les notables et les proches n'entrent que lorsqu'on les rencontre.

**À l'écran (V4-361)** : la page de la personne lit les faits dits dans la scène, sans rien écrire au wiki. Le fait écrit par le MJ se garde avec les autres (`mj`, et ses mots) ; il change l'état d'où la vie repart, c'est ainsi qu'il l'emporte.

### 20.10 Le gel, le réglage et le coût

- **Ce n'est pas une couche du pas annuel** (V4-261). Le fil ne tourne qu'au présent, pour les villes visitées, et **ne change aucun agrégat de la ville** : une aubergiste ruinée ne rend pas la ville plus pauvre. La ville agit sur les personnes, pas l'inverse ; ce que le personnage change à l'échelle de la ville passe par les huit faits fermés de V4-220, comme aujourd'hui.
- **Un réglage de monde, `vies`** : `figees` (défaut : les personnes sont des photographies, comme aujourd'hui) ou `vivantes`.
- **Le coût par saison et par ville visitée**, estimé et **non mesuré** (le banc V4-262 dira ce que coûte un rattrapage aujourd'hui) :

| | Estimation |
|---|---|
| lectures en base | aucune de plus : le bloc de la ville, le journal de la partie et l'agenda sont déjà lus à l'arrivée |
| calcul | quarante fils × trois tirages par saison écoulée : un calcul pur, attendu sous la milliseconde par saison |
| écritures | une ligne de journal par fait **dit** : trois au plus par revisite ; une ligne d'agenda par état de présence |
| octets | environ 150 par fait épinglé ; au plafond de la partie (quatre cents fils, cinq faits dits chacun), 300 ko |

Une longue absence coûte en calcul, pas en base : dix ans, quarante saisons, 4 800 tirages pour une ville.

### 20.11 Un an d'une aubergiste, en deux versions

Odile tient l'auberge du Gué. Au départ du fil : aisance « juste assez », locataire de ses murs, travail en place, une dette légère envers la guilde. La ville connaît une disette à l'automne. Elle n'est pas des 40 % épargnés.

| Saison | **Odile, tournée vers l'honneur et les siens** (seuils du vol et de la dénonciation relevés ; ligne rouge : ne jamais devoir à un prêteur) | **Odile, tournée vers la richesse et elle-même** (seuils abaissés ; aucune ligne rouge) |
|---|---|---|
| Automne | Le grain double : cran 1, l'affaire perd ses clients. Pression 20. `seek_work` : elle sert au marché deux jours sur sept | De même. Pression 20. `seek_work` : elle coupe sa bière et garde ses prix |
| Hiver | Cran 2 : pauvreté, et la faim de la ville l'atteint. Pression 55. `sell_goods` : elle vend deux lits et la jument. `borrow` lui est fermé par sa ligne rouge | Cran 2, la faim aussi. Pression 55. `borrow` : la dette envers la guilde devient lourde (pression 65) |
| Printemps | Cran 3 : le loyer n'est plus payé, première marche. Pression 55, rien à vendre de plus : `ask_help`, sa sœur la prend au faubourg. Événement `ruin` : elle n'est plus aubergiste, mais journalière. Quelqu'un d'autre tient le Gué | Le loyer va manquer. `take_bribe` (seuil abaissé) : elle ferme les yeux sur ce que la bande de la route entrepose dans sa cave. L'argent paie le loyer : la chaîne s'arrête. Elle garde l'auberge ; la garde la soupçonne |
| Été | La disette finit. `seek_work` réussit : elle sert à l'auberge qu'elle tenait. Remontée d'un cran. Elle parle du Gué au passé, et ne doit rien à personne | La disette finit ; la dette reste lourde (pression 50). La garde serre : `inform`, dont son seuil est abaissé sous 50. Elle vend la bande, la prime paie la guilde. L'auberge reste à elle ; deux personnes de la bande la haïssent, et cela se sait (§20.7) |

Si le personnage, à l'hiver, lui avait laissé de quoi vivre un mois : dans les deux versions la descente s'arrête une saison, la disette finit avant le cran 3, et elle s'en souvient.

### 20.12 Ce qu'on prend aux jeux, le code, les sources

**Aux jeux** (de mémoire) : à Dwarf Fortress, des vies entières tenues par quelques faits datés ; à Caves of Qud, qui est aimé ou haï de qui, et pourquoi ; à RimWorld, le besoin qui pousse à l'acte selon le caractère ; à Kenshi, la faim comme premier moteur. On laisse la simulation de chaque habitant à chaque heure : ici, quelques dizaines de personnes, à la saison.

- **Le code** : V4-274 (le fil rejoué, la chaîne, les pentes, les événements : Opus, d'après les lignes directrices écrites dans ce ticket) et V4-361 (ce qui se voit : les phrases du retour, la page de la personne ; Sonnet).
- **Les sources.** Aucune étude n'a été relue pour cette section. Tous les seuils, plafonds et délais sont des **choix maison**, à régler au banc et en partie réelle.

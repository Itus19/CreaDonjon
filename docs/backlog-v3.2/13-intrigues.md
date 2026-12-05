# Backlog V3.2 — 13. Les intrigues et la destinée

Question de l'auteur (28 novembre) : faut-il un générateur d'intrigues, à côté de l'histoire du monde à la Dwarf Fortress, pour faire naître des quêtes qui aient de la profondeur sans tomber dans l'excès ? Et faut-il des réglages en début de partie pour doser les intrigues et dire à quel point le personnage a une destinée ?

Proposition acceptée par l'auteur le 28 novembre (fil « Concevoir le générateur d'intrigues ») : des **intrigues à étapes, décrites en données**, dont le moteur choisit les rôles parmi les vrais PNJ et qu'il fait avancer seul ; l'IA les nomme et les raconte. Le document de travail, avec l'inventaire, les jeux étudiés et les trois architectures comparées : https://claude.ai/artifact/KMTZHBYc5eu5L53zZ1MgjR

## Ce qui existe (vérifié le 28 novembre)

- **La place est réservée, vide** : `specs/vie-du-monde.md` §6.1 retient « des intrigues à plusieurs étapes, avec un avancement par semaine, qui éclatent en événement visible » (Crusader Kings), sans les concevoir.
- **Les quêtes** (V3.2-94, 95, en cours) naissent seulement quand l'IA en propose une dans le récit : rien ne les relie à la chronique ni aux envies des PNJ.
- **Les motifs** : les aspirations du bloc `personality` (`src/core/schemas/blocks/personality.ts`) sont du texte libre. Le moteur ne peut pas distribuer un rôle d'après un texte libre.
- **Les briques réutilisables** : la chronique couche 1 (`src/core/worldgen/history/`), les relations et la généalogie, la psyché et `applyDelta` (effets amortis), les découvertes et les indices (V3.2-81 à 87, ADR 0118), le savoir des PNJ (ADR 0122), le modèle « liste fermée choisie par le moteur, l'IA raconte » du moral en combat (ADR 0122), le régime d'une ville (V3.2-33) et les événements (V3.2-34, 35), spécifiés mais pas construits.

## Les décisions de la proposition

- **Une intrigue est un gabarit écrit en données** : des rôles (instigateur, cible, complice, victime), un motif tiré d'une liste fermée, des conditions de distribution des rôles, et trois à cinq étapes. Chaque étape a une durée, des effets bornés et des indices découvrables.
- **Le moteur distribue les rôles** parmi les PNJ qui remplissent les conditions (comme Wildermyth), à graine fixe, puis **fait avancer** l'intrigue d'une étape par semaine (comme les manigances de Crusader Kings), même loin du personnage. Une intrigue que personne n'arrête aboutit.
- **Une quête est le point de contact** entre une intrigue et le personnage : il trouve un indice, ou un PNJ du casting vient chercher de l'aide.
- **L'IA nomme et raconte, rien de plus** : un habillage en JSON à la naissance de l'intrigue, puis la narration. Elle ne décide ni qu'une intrigue existe, ni qu'elle avance (règles 8 et 9, ADR 0104).
- **Deux réglages de partie**, au lancement (V3.2-91) et en cours de route (V3.2-105) : la **densité d'intrigues** (paisible, ordinaire, tumultueuse) et la **destinée** (anonyme, remarquable, héroïque, élu·e). La destinée ne touche jamais aux dés. Un changement vaut pour l'avenir et ne supprime aucune intrigue en cours.

## Ordre recommandé

V3.2-107 (spec et ADR) d'abord. Puis V3.2-108 et 110 (noyau pur, sans base ni IA, testables en millisecondes), qui peuvent commencer tout de suite. V3.2-109 attend le régime d'une ville (V3.2-33). Puis 111 (habillage) et 112 (le contact avec les quêtes, après V3.2-94). V3.2-113 (les réglages) suit l'écran de nouvelle partie. V3.2-114 (le fil rouge) après 108. V3.2-115 attend les couches 2 et 3 de l'histoire.

---

### ☑ V3.2-107 — La spec des intrigues et son ADR · `S` · sans modèle IA · Modèle conseillé : Opus

- Écrire `specs/intrigues.md` d'après la proposition du 28 novembre : vocabulaire (gabarit, rôle, motif, étape, indice, contact, dénouement), format d'un gabarit, cycle de vie, ce que voient le joueur et l'IA, ce qui est stocké.
- **La décision de stockage** (ADR) : la recommandation est une entité du wiki réservée au MJ (`visibility_level`), avec un bloc `intrigue` (gabarit, rôles distribués, étape), et les dates d'avancement dans la table d'états prévue par V3.2-32. Comparer avec une table propre. Mettre `docs/SCHEMA.md` à jour si une migration en découle.
- **La liste fermée des motifs**, inspirée des neuf motifs de Doran et Parberry (savoir, confort, réputation, sérénité, protection, conquête, richesse, capacité, équipement), adaptée à un monde médiéval-fantastique (vengeance, foi, amour, devoir), et sa place dans le bloc `personality` à côté des aspirations en texte libre.
- Renvoyer depuis `specs/vie-du-monde.md` §6.1 vers la nouvelle spec.

**Critères d'acceptation**
- [x] La spec et l'ADR sont relus et acceptés par l'auteur.
- [x] Aucune contradiction avec `docs/SCHEMA.md`, ADR 0104, 0115, 0117.

**Fait.** `specs/intrigues.md`, ADR 0127, renvoi depuis `specs/vie-du-monde.md` §6.1 (PR #75, fusionnée le 29 novembre). Aucune migration : les types de bloc ne sont pas contraints en base.

### ☑ V3.2-108 — Noyau : le gabarit, le motif et la distribution des rôles · `M` · sans modèle IA · Modèle conseillé : Opus

- `src/core/intrigues/` : le schéma Zod d'un gabarit (rôles, conditions, étapes), le motif fermé ajouté au bloc `personality` (version du bloc incrémentée, valeur par défaut pour les blocs existants).
- `castIntrigue(gabarit, candidats, graine)` : une fonction pure qui cherche, pour chaque rôle, les PNJ qui remplissent ses conditions (relation hostile, motif, métier, régime de la ville, lien dans la chronique), et tire une distribution à graine fixe. Un gabarit dont un rôle ne trouve personne n'est pas retenu.
- Les conditions sont un petit langage fermé, lu par du code, jamais un interpréteur (règle 7).
- Tests d'abord.

**Critères d'acceptation**
- [x] Tests : même monde et même graine, même distribution ; un rôle impossible écarte le gabarit ; un PNJ ne tient pas deux rôles incompatibles dans la même intrigue.
- [x] `npm run test:core` passe.

**Fait (28 novembre).** `src/core/psyche/motives.ts` (treize motifs), champ `motive` du bloc `personality` (facultatif, `null` par défaut, sans changement de version), `src/core/intrigues/template.ts` (schéma du gabarit, conditions et effets fermés, un rôle ne cite qu'un rôle distribué avant lui), `src/core/intrigues/casting.ts` (`castIntrigue` avec retour arrière borné, `chooseIntrigue` pondéré). 16 tests dans `casting.test.ts`.

### ☑ V3.2-109 — Noyau : l'avancement chaque semaine, les effets et les indices · `M` · sans modèle IA · Modèle conseillé : Opus

- `advanceIntrigue(intrigue, monde, semaine)` : l'étape suivante s'applique si ses conditions tiennent encore (l'instigateur vit, la cible est là). Sinon, l'intrigue échoue ou se met en attente, selon le gabarit.
- Les effets passent par les mécanismes existants et restent bornés : agrégats du régime (V3.2-33), relations et psyché avec `applyDelta`, entrées d'agenda (V3.2-32). Une mort ou un changement durable d'un PNJ du wiki passe par l'onglet « Changements » (ADR 0114).
- Chaque étape pose ses indices dans des lieux et sur des personnes, avec les indices déjà construits (V3.2-81 à 87) : un indice caché ne part jamais au client (règles 5 et 6).
- La germination : au rattrapage hebdomadaire d'une ville (V3.2-35), s'il y a moins d'intrigues actives que la cible (densité × régime), le moteur en fait naître une avec V3.2-108. Si V3.2-35 n'existe pas encore, un rattrapage minimal propre aux intrigues, borné comme celui de la spec.

**Critères d'acceptation**
- [ ] Tests : une intrigue ignorée aboutit à la date prévue ; une intrigue dont l'instigateur meurt s'arrête ; le rattrapage d'un an d'absence reste borné.
- [ ] Le dénouement s'écrit dans la frise du monde (`world_timeline`), réservé au MJ tant qu'il n'est pas découvert.

**Dépend de.** V3.2-108, V3.2-33.

**Étape 1 faite (29 novembre) : le noyau.** `src/core/intrigues/progress.ts` : l'état d'une intrigue (`zIntrigueState`, futur contenu du bloc `intrigue`), `startIntrigue`, `advanceIntrigue` (pas bornés par le nombre d'étapes, même résultat d'un coup ou semaine par semaine), `thwartIntrigue`. Quatre états : en cours, aboutie, contrecarrée, éteinte (l'instigateur ou la cible a disparu par une autre cause, sans effet). Les effets et les indices sortent rapportés aux vraies personnes ; ceux d'un rôle facultatif vide tombent. 10 tests dans `progress.test.ts`.

**Étape 2 faite (29 novembre) : le serveur.**
- `src/core/intrigues/catchUp.ts` : le rattrapage d'une ville, semaine par semaine. Les intrigues avancent, puis une nouvelle germe sous la cible (densité × taille × régime).
  - Il est borné à 26 semaines ; une première visite donne 8 semaines d'avance.
  - Il est rejouable sans doublon après un tour annulé.
  - L'état des personnes (mort, disparition…) se relit des intrigues (`personStatesOf`, règle 16).
- `src/core/intrigues/pool.ts` : le vivier lu dans le wiki. Ce sont les PNJ `works_at` ou `located_in` d'un lieu de la ville, leur motif et leurs pôles, leurs relations, et le personnage joué.
- Bloc `intrigue` au registre, toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`), hors palette, écarté des liens publics ; lecture seule (`IntrigueView`).
- `src/server/services/intrigues.ts` (`faireVivreLesIntrigues`), appelé quand un tour solo franchit une semaine (`turnLoop.ts`) et à l'arrivée dans un lieu (`setScene`). Il écrit :
  - la fiche de l'intrigue (entité `event`, masquée) ;
  - le régime de la ville par `applyRegimeEffect`, le bloc naissant de `initialRegime` s'il manque ;
  - les attitudes par le journal de psyché ;
  - les relations, réservées au MJ ;
  - le dénouement dans la frise du monde, réservé au MJ, quand le calendrier a une date de départ.
- Semaine de jeu : `weekOfDay` (jour 1 = semaine 0). La semaine rattrapée par ville vit dans la scène (`intrigueWeeks`).
- **Les habitants calculés tiennent aussi des rôles** (décision de l'auteur, 29 novembre). Les détails :
  - `src/core/intrigues/notables.ts` tire les notables d'une ville à graine fixe : 8 à 24 selon la taille, toujours un noble, un marchand, un prêtre, un garde et un malfrat. Chacun a un motif, des pôles et un libellé, et ils sont reliés par un réseau de liens (famille, amitié, rivalité, haine, amour, service, mentorat, association).
  - Le vivier joint les PNJ du wiki et les notables sans page (`withNotables`).
  - Un notable choisi par une intrigue reçoit à sa naissance une page réservée au MJ, avec sa personnalité.
  - Son lien `located_in` vers la ville porte l'identifiant du notable. Son vrai nom est tiré au générateur PNJ et reste secret, le libellé servant de nom pour la table, comme en V3.2-45.
  - Ses liens vers les autres notables devenus pages sont écrits, réservés au MJ.
- 22 tests (`catchUp.test.ts`, `pool.test.ts`, `notables.test.ts`).

**Critères** : les trois tests sont écrits et passent (aboutissement à la date prévue, arrêt à la mort de l'instigateur, rattrapage borné). Le dénouement s'écrit dans la frise, réservé au MJ.

**Étape 3 faite (29 novembre) : les indices.** `src/core/intrigues/clues.ts`.
- Chaque indice d'une étape ouverte devient un signe dissimulé (V3.2-81) : un paragraphe `gm` avec sa difficulté (facile 10, moyen 15, difficile 20).
- Il va sur la page de la personne, sur un lieu du bon type dans la ville (taverne ou auberge, temple, marché, atelier), sinon sur la ville pour la rue et une maison.
- Son identifiant vient de l'intrigue et de l'indice : le reposer ne le double pas.
- Un jet de Perception ou d'Investigation réussi sur cette page le fait découvrir. Sans cible, quand personne d'autre n'est dans la pièce, le jet fouille le lieu lui-même (`revealCluesFromCheck`).
- 6 tests de plus (`clues.test.ts`, `checkClues.test.ts`).

**Écarts corrigés (29 novembre)** :
- ~~Une fouille sans cible depuis un lieu qui ne cache plus rien remonte à ceux qui le contiennent.~~ Retiré par V3.2-121 : un indice ne se dévoile qu'à portée des sens.
- Un sort durable (mort, prison, fuite, ruine, disparition) s'écrit sur la fiche de la personne : un paragraphe réservé au MJ (`stateSegment`), et pour une mort datée la date de mort du bloc `character`, qui la fait entrer dans la frise.
- Les réglages viennent de V3.2-113.

**Écarts restants** :
- ~~L'archétype d'un PNJ du wiki n'est pas encore connu (V3.2-37).~~ Corrigé le 5 décembre : le vivier lit l'archétype comme le radar de la fiche, choisi à la main (`routine`) ou déduit du métier de l'infobox (`archetypesOfSheets`). Un aubergiste écrit à la main peut tenir un rôle de personnel de lieu. Coût : l'infobox vient dans la même lecture que la personnalité.
- Un tour annulé ne retire pas les écritures déjà faites, comme les notes du monde.

### ☑ V3.2-110 — La banque des gabarits de départ · `M` · sans modèle IA · Modèle conseillé : Opus

- Une vingtaine de gabarits, écrits en données, qui couvrent les motifs : complot contre le pouvoir, dette impayée, héritage contesté, rivalité de guildes, vengeance d'un vieux grief, chantage, culte clandestin, disparition, contrebande, amour interdit, trahison d'un associé…
- Chaque gabarit a trois à cinq étapes, des indices pour chaque étape, et au moins une issue où le personnage peut intervenir.
- Ce sont des données de jeu, pas du contenu de règles : elles vivent dans le code, comme les archétypes de routine (`src/core/worldgen/archetypes.ts`) : tranché par l'ADR 0127.

**Critères d'acceptation**
- [x] Chaque gabarit passe le schéma de V3.2-108.
- [x] Sur le monde de test (`mondeEssai`), au moins dix gabarits trouvent une distribution.

**Fait (28 novembre).** Vingt gabarits dans `src/core/intrigues/gabarits.ts`, qui couvrent les treize motifs ; un vivier de test, Hornver avec vingt-trois habitants (`vivierEssai.ts`), où dix-neuf gabarits trouvent preneur. Tests dans `gabarits.test.ts`.

**Dépend de.** V3.2-108.

### ☑ V3.2-111 — L'habillage d'une intrigue par l'IA · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 29 novembre ; reste à vérifier avec le modèle local**

- À la naissance d'une intrigue, l'IA reçoit le gabarit distribué (rôles avec leurs noms, motif, étapes en clair) et rend, en sortie structurée (V3.2-102), un nom, une phrase d'explication et le libellé de chaque indice.
- Passage par `ai_proposals` (règle 9) : le moteur refuse toute personne, tout lieu ou tout fait hors du casting et de la chronique, avec une seule nouvelle tentative au plus. Sans réponse valable, l'intrigue garde des libellés tirés du gabarit : elle ne bloque jamais.
- Le contenu du wiki inséré dans le prompt est encadré comme de la donnée (règle 10) ; `ai_usage_log` est écrit à chaque appel (règle 13).

**Critères d'acceptation**
- [x] Tests avec un faux fournisseur : un nom de PNJ inventé est refusé ; un échec de l'IA laisse l'intrigue jouable.
- [ ] Vérifié avec le modèle local (LM Studio).

**Dépend de.** V3.2-109, V3.2-102.

**Code fait (29 novembre), reste la vérification avec le modèle local.**
- `src/core/intrigues/dressing.ts` : les messages (données encadrées, règle 10), le schéma de l'outil `habiller_intrigue` et la validation.
  - Chaque indice doit recevoir un libellé, sans indice inconnu.
  - Un mot à majuscule au milieu d'une phrase doit appartenir au vocabulaire connu (noms du casting, ville, textes du gabarit). Sinon, c'est « noms hors du casting ».
- `src/server/ai/intrigueDressing.ts` : l'appel en sortie structurée, avec une nouvelle tentative au plus qui rappelle les raisons du refus. Le motif `dress_intrigue` est journalisé à chaque appel (règle 13).
- Dans le rattrapage (`habillerUneIntrigue`), une intrigue par passage est habillée : celle qui vient de naître, sinon une intrigue en cours restée sans habillage. Le modèle reçoit les vrais noms du casting, la sortie étant réservée au MJ.
- La sortie est consignée dans `ai_proposals` (règle 9), appliquée ou refusée avec ses raisons. L'habillage vit dans le bloc `intrigue` (`dressing`, facultatif).
- Il sert au nom de la fiche née, au titre et au résumé du dénouement dans la frise, aux libellés des indices posés, et à la vue MJ.
- 8 tests (`dressing.test.ts`, `intrigueDressing.test.ts`).
- Écart corrigé (29 novembre) : une intrigue habillée après sa naissance renomme sa fiche avec le nom donné par l'IA.

### ☑ V3.2-112 — Le contact : une quête née d'une intrigue · `M` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 29 novembre ; reste à vérifier en jouant**

- Le personnage croise une intrigue de deux façons : il découvre un de ses indices, ou un PNJ du casting (la victime, un allié) vient lui demander de l'aide, quand la destinée le permet (V3.2-113).
- Le moteur ouvre alors une offre de quête liée à l'intrigue, par le chemin de V3.2-94. Les objectifs viennent de l'étape en cours et restent vérifiables par le moteur (aller, parler, obtenir, protéger, livrer), comme V3.2-95.
- La narration reçoit les intrigues que le personnage a déjà touchées. Elle reçoit aussi, à part et encadrée, l'étape secrète des PNJ présents, avec la consigne de ne pas la dire (ADR 0117, règle 11). Une quête proposée par l'IA peut citer une intrigue par son identifiant, choisi parmi trois au plus.
- **Tranché par l'auteur (29 novembre)** : les quêtes libres de l'IA restent de petites courses (enjeu « modeste ») ; une quête « sérieuse » ou « grande » naît d'une intrigue ou du fil rouge. Fait : `ENJEU_DUNE_QUETE_LIBRE` ramène l'enjeu proposé par l'IA à « modeste ».
- Contrecarrer l'intrigue (arrêter l'instigateur, prévenir la cible) la fait échouer ; l'aider la fait aboutir plus tôt. Le dénouement et ses conséquences passent par V3.2-109.

**Critères d'acceptation**
- [x] Tests : découvrir un indice ouvre une offre liée ; une étape secrète n'apparaît jamais dans le contexte visible du joueur (`contact.test.ts`, `checkClues.test.ts`).
- [ ] Vérifié en jouant : une intrigue complète, de l'indice au dénouement.

**Dépend de.** V3.2-111, V3.2-94, V3.2-95.

**Étape 1 faite (29 novembre) : l'indice ouvre la quête, la quête réussie déjoue l'intrigue.**
- `src/core/intrigues/contact.ts` : `intrigueSeedOfSegment` retrouve l'intrigue d'un paragraphe d'indice ; `questFromClue` fait une annonce sans donneur, enjeu « sérieux », dont le titre ne cite que l'indice découvert et la ville (aucun nom, aucune étape secrète : la quête est visible du joueur).
- `checkClues.ts` rend les indices d'intrigue découverts ; la phrase dit « indice : … » au lieu de « signe distinctif ». La route du tour appelle `ouvrirQuetesDIntrigue` (une quête au plus par intrigue, notée `questBlockId` sur le bloc `intrigue`).
- Quête réussie (`cocherEtapeDeQuete`, V3.2-95) : `contrecarrerIntrigueDeQuete` déjoue l'intrigue, avec son dénouement par V3.2-109. Intrigue aboutie ou éteinte : sa quête échoue (`echouerQueteLiee`).
- 3 tests (`contact.test.ts`), plus `checkClues.test.ts`.

**Étape 2 faite (29 novembre) : la narration sait.** `intrigueSecrets` (`contact.ts`) donne, dans les secrets du MJ du tour (ADR 0117), le rôle de chaque PNJ présent dans une intrigue active avec l'étape en cours, et au plus trois intrigues que le personnage a touchées (une quête en est née). Rien de cela n'entre dans le contexte visible du joueur. Coût : une requête par tour en scène. 4 tests.

**Étape 3 faite (29 novembre) : la demande d'aide.** `helpSeeker` (`contact.ts`) : un PNJ présent qui tient le rôle de cible, de victime ou d'allié dans une intrigue active sans quête demande de l'aide ; jamais en anonyme, à partir de la deuxième étape en remarquable, dès la première en héroïque et élu·e. `demanderDeLAide` pose l'offre confiée par ce PNJ (`questFromHelp`, enjeu sérieux, ne nomme que lui) après la narration du tour, si le récit n'a proposé aucune quête, et la note sur le bloc. Les intrigues viennent du contexte du tour : aucune lecture de plus quand personne ne demande. 4 tests.

**Étape 4 faite (29 novembre) : aider fait aboutir plus tôt.** La narration reçoit les intrigues touchées avec un repère (« I1 », trois au plus, `touchedIntrigues`) et peut rendre `intrigue_help` (enum fermé sur ces repères) quand le récit montre le personnage servir sciemment l'intrigue. Le moteur termine alors l'étape en cours cette semaine (`hastenIntrigue`, `aiderIntrigue`) : l'intrigue avance au prochain passage. 5 tests.

**Annuler ce tour (29 novembre).** Chaque changement d'une intrigue pendant un tour (quête née d'un indice ou d'une demande d'aide, intrigue aidée ou déjouée) écrit d'abord un relevé `intrigue_before` (un `world_update` sans note, que le fil ne montre pas) ; « Annuler ce tour » remet les blocs (`restaurerIntrigues`), et l'état des personnes, relu des intrigues, revient avec eux. Ce que l'intrigue déjouée a écrit ailleurs est relevé aussi (`intrigue_effect` : régime changé ou créé, entrée de frise, liens, attitudes) et défait (`defaireEffetsDIntrigue`) ; l'historique des attitudes garde sa ligne, il est en ajout seul. Le critère « vérifié en jouant » reste à faire par l'auteur.

### ☑ V3.2-113 — Les réglages « densité d'intrigues » et « destinée » · `S` · sans modèle IA · Modèle conseillé : Sonnet

- Deux réglages de partie, dans l'écran « Nouvelle partie » (V3.2-91) et dans les réglages en cours de partie (V3.2-105), même route que les autres (`table_settings`, Zod).
- **Densité d'intrigues** : paisible (0 à 1 intrigue active par ville moyenne, long temps mort après un dénouement), ordinaire, par défaut (1 à 2), tumultueuse (2 à 4, temps mort court). Le régime de chaque ville module ce chiffre. Valeurs de départ, à ajuster en jouant.
- **Destinée** : anonyme (les intrigues ignorent le personnage), remarquable, par défaut (il peut tenir un rôle secondaire : témoin, créancier, rival), héroïque (un fil rouge, V3.2-114), élu·e (fil rouge, et une prophétie ou une marque connue de certains PNJ).
- Un changement vaut dès la semaine suivante et ne supprime aucune intrigue en cours (le wiki l'emporte).

**Critères d'acceptation**
- [x] Tests du noyau : en « paisible », la cible d'intrigues actives est plus basse qu'en « tumultueuse » pour la même ville ; en « anonyme », aucun rôle n'est donné au personnage.
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.

**Dépend de.** V3.2-91, V3.2-105, V3.2-108.

**Noyau fait (29 novembre).** `src/core/intrigues/settings.ts` : `intrigueTarget` (base du réglage × taille × trouble du régime), `canGerminate` (cible et répit après un dénouement), `destinyCastOptions`, `destinyHasThread`. Les deux critères du noyau sont couverts par `settings.test.ts`. **Fait (29 novembre).** `solo_intrigue_density` et `solo_destiny` dans `table_settings` (lecture tolérante, écriture Zod stricte, `tableSettings.test.ts`) ; section « Les intrigues » du composant partagé `ReglagesPartie` (Nouvelle partie et volet Réglages), deux groupes de pastilles avec une phrase d'aide ; `faireVivreLesIntrigues` lit les deux réglages avec la graine, en une lecture. Planche « Nouvelle partie » mise à jour (`Ecrans.dc.html`).

### ☑ V3.2-114 — Le fil rouge des destinées héroïque et élu·e · `M` · **avec modèle IA** (l'habillage) · Modèle conseillé : Opus

- Au lancement d'une partie en destinée héroïque ou élu·e, le moteur tire un **fil rouge** depuis la chronique : un ennemi ancien, une lignée, un artefact, une guerre mal finie. C'est une intrigue longue, à chapitres, sur le modèle des méchants de Wildermyth.
- Ses chapitres s'ouvrent avec les niveaux du personnage ; entre deux chapitres, le monde vit ses intrigues ordinaires.
- En élu·e, une prophétie ou une marque est connue de certains PNJ (savoir des PNJ, ADR 0122), ce qui attire alliés et ennemis.
- En attendant les couches 2 et 3 de l'histoire, le fil rouge se tire des guerres et des fins de règne de la couche 1.

**Critères d'acceptation**
- [x] Tests : même graine, même fil rouge ; en destinée remarquable ou anonyme, aucun fil rouge.
- [x] Passer en « anonyme » en cours de partie met le fil rouge en sommeil sans l'effacer.

**Dépend de.** V3.2-108, V3.2-111.

**Noyau fait (29 novembre).** `src/core/intrigues/redThread.ts` : `drawRedThread` tire l'origine (ennemi ancien, lignée, artefact, guerre mal finie) d'un fait de la chronique (guerre ou fin de règne), jamais inventée ; sans fait utilisable, pas de fil rouge. Cinq chapitres, ouverts aux niveaux 1, 4, 8, 12 et 16 (`openChapters`, valeurs de départ). Élu·e porte une prophétie. `redThreadStatus` : en remarquable ou anonyme, le fil dort sans être effacé. Les deux critères sont couverts par `redThread.test.ts` (7 tests).

**Enregistré (29 novembre).** En héroïque ou élu·e, le premier passage du moteur des intrigues (le lancement, ou la semaine qui suit le changement de réglage) tire le fil depuis les entrées que la chronique a écrites dans la frise (`redThreadSourcesFromTimeline`) et le garde dans la scène de la partie (`redThread`, secret du MJ, avec l'identifiant de l'entrée d'où il vient). Une frise retouchée ensuite ne le change pas. Choix : la scène plutôt qu'une page du wiki, tant que le fil n'a pas de contenu à montrer au MJ ; la page viendra avec les chapitres.

**Chapitres, habillage et prophétie (29 novembre, proposition acceptée par l'auteur).**
- Un chapitre est une intrigue du catalogue où le personnage tient un rôle (`castChapter`, option `fated` de `castIntrigue` : le destin l'y place, sans les conditions du rôle). Son bloc porte `redThreadChapter`, et sa fiche s'appelle « Fil rouge, chapitre N : … ».
- L'instigateur est l'ennemi du fil (`enemyId`, l'instigateur du premier chapitre) quand il vit dans la ville ; sinon quelqu'un d'ici.
- Les enjeux montent : gabarits rangés par gravité (`templateSeverity`) en trois bandes, parcourues de la plus légère à la plus lourde (`chapterBand`). La quête née d'un chapitre est « sérieuse » puis « grande » (`chapterStakes`).
- Un chapitre à la fois : le suivant s'ouvre quand le niveau y est (`nextChapter`) et que le précédent est fini, au passage d'une semaine pendant un tour, dans la ville du personnage.
- L'habillage par l'IA reçoit le chapitre, l'origine et le titre du fait de la chronique (`threadForDressing`, encadré `fil_rouge`), et ce titre devient un nom permis. Le fil garde ce titre (`sourceTitle`), figé au tirage.
- En élu·e, l'instigateur et les alliés de chaque chapitre apprennent la prophétie (`prophecyFacts`, facette `prophecy` du savoir des PNJ) : la narration la reçoit pour les PNJ présents (ADR 0117).
- Tests : `redThread.test.ts`, `dressing.test.ts`, `contact.test.ts`.

**Limites connues** : levées par V3.2-144 (chapitre à l'arrivée) et V3.2-145 (annulation).

### ☑ V3.2-121 — Les indices à portée des sens · `M` · sans modèle IA · Modèle conseillé : Opus

Retour de l'auteur (29 novembre) : un indice ne doit jamais se dévoiler hors de portée des sens. Une fouille dans une taverne ne révèle pas ce qui se passe dans la rue ou ailleurs en ville. Idée de l'auteur : un indice dont le lieu n'a pas encore de page attend en silence, et se range dans la page du lieu quand on y arrive.

- La remontée de V3.2-109 (écart) est retirée : une fouille sans cible fouille le lieu où l'on est, et lui seul.
- Un indice ne va plus jamais sur la page de la ville.
- Un indice de lieu peut nommer la personne près de qui il se trouve (`of` dans le gabarit) : son logis (`located_in`), son travail (`works_at`), sa rue. Les sept indices « maison » et « rue » du catalogue la nomment.
- À la pose : la page de la personne, ou celle de son logis ou de son travail s'ils sont connus. Sinon, l'indice attend dans l'intrigue, sans rien stocker de plus : les indices des étapes ouvertes se relisent du gabarit (`openedClues`, règle 16).
- À l'arrivée dans un lieu de la ville (`setScene`), les indices en attente qui lui conviennent s'y posent en paragraphe dissimulé (`cluesOnArrival`) :
  - le logis ou le travail de la personne, et aucun autre ;
  - une taverne, un temple, un marché pour un indice de ce type ;
  - pour une rue près d'une personne, sa rue ou une rue du même quartier ; sans quartier connu, n'importe quelle rue.
- Le genre du lieu se lit dans son type d'infobox ou son nom (« Rue des Tanneurs », « Maison de Garin », `outdoorKindOf`). L'intrigue note où chaque indice a été posé (`placedClues`), pour ne le poser qu'une fois.

**Critères d'acceptation**
- [x] Tests : une fouille depuis un lieu ne révèle pas l'indice d'un autre lieu ; un indice de logis ne se pose que chez la bonne personne ; une rue d'un autre quartier ne reçoit pas l'indice ; un indice posé ne l'est qu'une fois.
- [x] Aucune migration : `placedClues` est un champ facultatif du bloc `intrigue`.

**Coût.** À chaque arrivée dans une ville, les blocs `intrigue` du monde (une lecture). S'il reste des indices en attente, les liens du monde, le nom et l'infobox du lieu, puis une écriture par page.

**Limite.** Un indice dont aucun lieu correspondant n'apparaît jamais reste en attente, et l'intrigue suit son cours.

### ☑ V3.2-144 — Un chapitre du fil rouge s'ouvre aussi à l'arrivée dans une ville · `S` · sans modèle IA · Modèle conseillé : Opus

Demande de l'auteur (5 décembre) : lever la limite de V3.2-114. Un chapitre ne s'ouvrait qu'au passage d'une semaine pendant un tour, parce qu'à l'arrivée la scène ne dit pas qui joue, et le personnage n'était donc pas dans le vivier.

- À l'arrivée dans un lieu (`setScene`), le moteur lit le personnage joué de la partie (le PJ de `campaign_characters`) et le met dans le vivier, comme pendant un tour.
- Une ville dont la semaine est déjà rattrapée fait quand même un passage complet à l'arrivée quand le fil a encore un chapitre à ouvrir (`hasChaptersLeft`). Le rattrapage n'y fait rien de plus : aucune semaine à simuler.

**Critères d'acceptation**
- [x] Tests : tant qu'il reste un chapitre, une arrivée le cherche ; plus aucun, elle ne fait rien de plus.

**Coût.** À l'arrivée seulement : une lecture des personnages de la partie ; dans une ville déjà rattrapée, le passage complet (liens, intrigues, réglages, calendrier, notables) tant que le fil a un chapitre à ouvrir.

### ☑ V3.2-145 — « Annuler ce tour » défait ce que le moteur a fait vivre pendant le tour · `M` · sans modèle IA · Modèle conseillé : Opus

Demande de l'auteur (5 décembre). Pendant un tour, le passage d'une semaine fait vivre les intrigues : elles avancent, naissent, posent des indices, écrivent des effets (régime, attitudes, liens, frise, fiches). Seule l'intrigue déjouée par une quête était relevée (V3.2-112) ; le reste survivait à l'annulation.

- Le rattrapage déclenché par un tour relève chaque écriture dans le journal du tour, comme l'intrigue déjouée : l'état d'avant de chaque bloc `intrigue` changé, les intrigues nées (leur fiche), les indices posés, les effets de bord.
- « Annuler ce tour » les défait : blocs remis, fiches nées retirées, paragraphes d'indice retirés.
- Le fil rouge (`chaptersOpened`, `enemyId`) vit dans la scène, déjà remise par l'annulation.

**Critères d'acceptation**
- [x] Tests : un tour qui fait naître une intrigue, puis annulé, la retire ; un indice posé pendant le tour est retiré ; un bloc avancé revient à son état d'avant (`turnUndo.test.ts`).

**Fait (5 décembre).**
- Le passage d'une semaine pendant un tour (`turnLoop`) et un déplacement proposé par la narration (`moveSceneAfterNarration` → `setScene`) donnent leur session au moteur des intrigues, qui relève chaque écriture (`releveDuTour`).
- Relevés : l'état d'avant de chaque bloc `intrigue` changé (`intrigue_before`), toute fiche née (`entity_created` : l'intrigue, la page d'un notable), les blocs texte où un indice est posé (`block_before`, `block_created`), la quête liée passée en échec (`block_before`), en plus des effets déjà relevés (régime, attitudes, liens, frise).
- La prophétie apprise pendant le tour porte un relevé du tour comme source : elle s'oublie avec lui, comme tout savoir des PNJ.
- « Annuler ce tour » retire une fiche née pendant le tour (suppression douce) et tous ses liens, ce qui rend aussi le notable à son état calculé.
- Hors d'un tour (le panneau de scène, l'ouverture), rien n'est relevé : il n'y a pas de tour à annuler.

**Limites.** Le nom donné par l'habillage à une fiche déjà née n'est pas remis (il le sera au prochain habillage) ; la proposition d'IA consignée dans `ai_proposals` reste, comme journal.

### ☑ V3.2-146 — L'histoire du monde : figures, maisons et trahisons (couches 2 et 3) · `M` · sans modèle IA · Modèle conseillé : Opus

Demande de l'auteur (5 décembre), pour débloquer V3.2-115. Spec : `specs/generation-du-monde.md` §9.2.

- **Couche 2, les figures** : chaque État a ses maisons ; chaque règne a un souverain nommé, d'une maison. La succession va d'ordinaire à un descendant de la même maison.
- **Couche 3, les conséquences en chaîne** : une succession peut être une usurpation (une autre maison prend le trône) ; la maison déchue part en exil dans une ville voisine, et sa lignée y vit encore au présent. Une guerre perdue peut aussi coûter le trône.
- Fonction pure, à graine fixe, à la suite de la couche 1 ; mêmes plafonds.
- La frise reçoit les souverains nommés, les usurpations et les exils, réservés au MJ, avec des identifiants stables que le moteur relit (`history:usurpation:…`, `history:exile:…`).
- L'explication après coup par l'IA reste pour plus tard : la couche ne crée que des faits.

**Critères d'acceptation**
- [x] Tests : même monde, même graine, même histoire ; une usurpation est suivie de l'exil de la maison déchue ; la maison au pouvoir au présent est celle du dernier souverain (`lineages.test.ts`, `timeline.test.ts`).

**Fait (5 décembre).** `src/core/worldgen/history/lineages.ts`, appelé par `simulateHistory` (la chronique porte `lineages`) ; la frise reçoit les maisons, les souverains nommés, les usurpations et les exils (`specs/generation-du-monde.md` §9.2 ter). `npm run apercu:histoire` les montre.

**Limite.** Seuls les mondes créés après ce ticket (nouvelle carte importée, nouveau monde généré) ont ces entrées ; la frise d'un monde déjà créé ne change pas.

### ☑ V3.2-115 — Trouver des intrigues dans la chronique (tamisage) · `M` · sans modèle IA · Modèle conseillé : Opus

- Plus tard. Quand la chronique saura produire des figures et des trahisons (couches 2 et 3, `specs/generation-du-monde.md` §9.2), un tamis cherche des motifs d'histoire dans ses faits (« A a trahi B ; un descendant de B vit ; A est au pouvoir ») et les donne comme conditions de distribution aux gabarits (méthode de Felt et Winnow, Kreminski : l'idée, pas le code).
- Le tamis est une fonction pure de la chronique figée : il ne crée aucun fait.

**Critères d'acceptation**
- [x] Tests sur une chronique de test : une trahison suivie d'une descendance vivante donne une rancune utilisable par un gabarit de vengeance (`sifting.test.ts`).

**Fait (5 décembre).**
- `src/core/intrigues/sifting.ts` : `siftGrudges` cherche dans la frise le motif « la maison A a renversé la maison B ; la lignée de B vit en exil ; A règne encore » (entrées `history:house`, `history:usurpation`, `history:exile` de V3.2-146). Une entrée écrite à la main n'en est pas une.
- `grudgeNotables` rend chaque rancune en deux notables de la ville d'exil : une personne de la lignée déchue (motif vengeance) et un·e émissaire de la maison au pouvoir (motif devoir), liés par une haine. Le gabarit « La vengeance » y trouve son vengeur et sa cible ; une intrigue qui les choisit leur donne une page, comme aux autres notables.
- `faireVivreLesIntrigues` ajoute ces notables au vivier d'une ville tirée d'une carte (`settlement.siteId`).

**Coût.** Les blocs `timeline` du monde, à chaque rattrapage d'une ville tirée d'une carte.

**Limite.** Seuls les mondes créés après V3.2-146 ont des maisons dans leur chronique. Un seul motif pour l'instant ; d'autres (une guerre perdue, une lignée éteinte) viendront avec d'autres couches.

**Dépend de.** V3.2-146 (couches 2 et 3 de l'histoire), V3.2-108.

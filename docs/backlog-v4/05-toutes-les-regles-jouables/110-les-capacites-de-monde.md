# ☑ V4-110 — Les capacités de monde · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Septième du classement de V4-54, environ 85 règles, surtout des espèces, des objets et des états. Une partie de ce qu'une règle accorde n'est ni un jet ni un nombre : respirer sous l'eau, tomber lentement, marcher sur l'eau, se reposer en quatre heures (Transe), se cacher derrière une créature plus grande, ne rien entendre (Assourdi). Le moteur sait lire les sens et les vitesses spéciales, pas ces capacités : la survie, le voyage, la scène et la perception les ignorent. Une fois le ticket fait, une capacité de monde est une étiquette fermée que ces systèmes lisent.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **E12, la capacité de monde** : une cible de modificateur de plus, dans une liste fermée (pas de texte libre) : `breathe.water`, `fall.slow`, `walk.water`, `rest.trance`, `hide.behind_larger`, `hearing.none`, et la suite au troisième cas concret. Chacune a **un** lecteur : la noyade et la chute (`survival.ts`, V4-92), le repos (`restEffects.ts`, `sleepRest.ts`), la discrétion (V4-90), la perception (`perception.ts`).
- Ne pas faire ici : les déplacements spéciaux (grimper, nager, voler : V4-91), les dangers du milieu (V4-92). Ce ticket pose les étiquettes et les branche aux lecteurs qui existent ; les autres s'y brancheront.
- Exemples à faire passer en test : Transe, Anneau de feuille morte, Cape de la raie manta, Discrétion naturelle, Assourdi.

**Sous-tâches Haiku** : relever dans les traits d'espèce et les objets magiques du SRD les capacités de ce genre, pour fixer la liste.

**Critères d'acceptation**
- [x] Une créature qui respire sous l'eau ne se noie pas ; une chute avec Anneau de feuille morte ne blesse pas.
- [x] Un elfe termine son repos long en quatre heures.
- [x] La liste des capacités est fermée et chacune a un lecteur testé.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. S'accorde avec V4-90, V4-91 et V4-92, qui en lisent une partie.

**Ce qui a été fait** (10 décembre 2026).
- **La liste fermée** (`src/core/rules/capacitesDeMonde.ts`) : sept étiquettes, chacune une cible de modificateur (catégorie `world`, `set` à 1, ou une portée en mètres pour la vue), rassemblées par `characterSheet()` dans `worldCapabilities`, avec leur lecteur nommé (`LECTEUR_DE_CAPACITE`). La septième, `sight.darkness` (Vision du diable), remplace l'approximation de V4-136 par une vision dans le noir.
- **Les lecteurs** : `milieuAquatique` (respirer sous l'eau, marcher sur l'eau), `souffleEnMinutes` et `degatsDeChute` (chute lente) dans `survival.ts` ; `dureeDuReposLong` (Transe, 4 h) dans `sleepRest.ts` ; `peutSeCacherEnCombat` (Discrétion naturelle : une alliée plus grande au contact le voile) dans `cache.ts` ; `estSourd` (Assourdi) lu par `premierReveil`, et `canSee` (Vision du diable) dans `perception.ts`.
- **Les données** : Transe, Discrétion naturelle, Vision du diable, Présent des profondeurs (respire sous l'eau) dans `modifiers-2024.json` ; Anneau de feuille morte, Anneau de marche sur l'eau, Cape de la raie manta (et sa nage de 18 m) dans `objets-2024.json` ; l'état Assourdi pose `hearing.none` (`etats.ts`).
- **Le solo** : un elfe qui écrit qu'il dort (ou « entre en transe ») finit son repos long en 4 h ; un personnage Assourdi ne se réveille pas au bruit de la nuit (une attaque le réveille) ; un halfelin se cache en combat derrière une alliée plus grande, même au contact d'un ennemi. **La table et le solo** : la Vision du diable voit clair dans les ténèbres à 36 m (`combatPerception.ts`).
- **Compléments (11 décembre, demandés par l'auteur avant la fusion)** :
  - Un test de Perception qui demande l'ouïe (« j'écoute à la porte », « je tends l'oreille ») rate d'office pour qui n'entend rien, sans dé (`testDemandeLOuie`, et `auto_fail` dans `proposeIntentRequest`). Assourdi devient jouable en entier.
  - Respiration aquatique, Feuille morte et Marche sur l'onde posent leur capacité : en solo par un genre de sort nouveau, `buff` (un effet qui dure sur chaque cible nommée, jusqu'à dix ou cinq, soi par défaut) ; à la table par leur carte (`activation`, jusqu'à dix ou cinq cibles).
  - Maître des ombres : l'invisibilité n'est gratuite que dans la lumière faible ou les ténèbres (`free_cast.in_lighting`, lu par `lancerSansEmplacement`) ; la lumière est celle de sa case en combat, toutes les lumières portées comprises (`lumiereDuLanceurEnPlace`, combatPerception), sinon celle de la scène et de ce qu'il porte (`lumiereDuLanceur.ts`).
- **Seconds compléments (11 décembre)** :
  - La chute et la plongée se déclenchent en solo par la phrase (`consequencesDuMilieu`, `survival.ts`) : « je saute du toit, 6 m » lance 2d6 contondants au serveur (à terre en combat), rien avec la chute lente ; « je plonge » dit le souffle à retenir (1 + Constitution minutes), ou que le personnage respire sous l'eau. La Vision du diable perce aussi les ténèbres magiques d'une zone (V4-108).
  - Le Pétrifié ne vieillit plus : quand les années passent (la relève), une personne pétrifiée ne meurt pas de l'âge et n'a pas d'enfant (`tirerLesMorts`, `tirerLesNaissances`).
- **Troisièmes compléments (11 décembre)** : la suffocation se suit d'un tour à l'autre (`souffleSousLEau`, `survival.ts`, gardé dans la scène, `sousLEau`, sans migration) : plonger ouvre le suivi, le souffle (1 + Constitution minutes) se dépense au temps de chaque tour (6 secondes en combat), puis un niveau d'Épuisement par tour à bout de souffle, 6 au plus ; remonter (« je refais surface ») les retire tous. Qui respire sous l'eau n'est jamais suivi.
- **Limites** : la hauteur d'une chute et l'entrée dans l'eau doivent être écrites dans la phrase (le terrain ne les donne pas encore : V4-92) ; l'âge affiché d'un pétrifié reste l'âge du calendrier.

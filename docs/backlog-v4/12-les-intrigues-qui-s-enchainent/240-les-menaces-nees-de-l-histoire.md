# ☑ V4-240 — Les menaces nées de l'histoire : morts qui se relèvent, repaires, fléaux · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Toutes les intrigues sont humaines. L'auteur veut aussi « des zombies », des histoires qui naissent du monde lui-même (21 décembre 2026). Une fois le ticket fait, une menace peut naître d'une cause que la simulation a vraiment produite, grossir de semaine en semaine, et forcer la ville à réagir.

**À faire.**
- Dans `src/core/intrigues` (ou un module voisin, selon V4-234), tests d'abord :
  - **Des causes réelles** : un champ de bataille ou une fosse d'épidémie de l'histoire (`history/sim`), une ruine, un culte clandestin qui a abouti, un artefact (`artefacts.ts`), une terre abandonnée. Pas de menace sans cause.
  - **Des genres de menace**, liste fermée : morts qui se relèvent, bête ou monstre qui s'installe, culte qui s'étend, malédiction d'un lieu, fléau.
  - **Une vie par étapes**, comme une intrigue : signes (bêtes mortes, disparitions, rumeurs), premières victimes, routes coupées, quartier ou village perdu. Elle avance loin du personnage et s'arrête si on la détruit à sa source.
  - **La ville réagit** selon son régime et ses moyens (V4-36) : milice, prime, appel à un temple, fuite, déni. Les victimes écrivent des torts et des deuils (V4-235).
- Les créatures viennent des fiches du ruleset ; leurs chiffres viennent des règles (ADR 0104). Aucune fiche inventée.
- Une menace est une source de quêtes (indices, demande d'aide), comme une intrigue.
- Ce qu'elle détruit revient dans la simulation par V4-220.
- V4-42 fait peser monstres et magie sur l'**histoire passée** ; ce ticket les fait vivre au **présent**. V4-43 donne les lieux où la menace a sa source.

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §17.

*Le noyau.* Un module `src/core/threats/` : `THREAT_KINDS` (cinq genres), `zThreatState` (genre, source, cause, étape, dates, réponse de la ville), `causesDeMenace(instantané, ville, intrigues)` (les causes réelles du §17.2, chacune avec l'identifiant de son fait), `germerUneMenace(causes, réglage, graine)`, `avancerLaMenace(état, ville, semaine)`, `reponseDeLaVille(régime, notables)`, `creaturesDeLaMenace(genre, étape, fiches)`.

*Le stockage.* Une page réservée au MJ avec un bloc `threat`, comme une intrigue (ADR 0127). Aucune table.

*Les créatures.* `creaturesDeLaMenace` reçoit les fiches du ruleset de la partie et choisit par type de créature et indice de dangerosité borné par l'étape. Liste vide : la menace ne naît pas. Aucun chiffre de jeu dans ce module (règle 8).

*Les torts.* Une victime écrit un tort `death` ou `abduction` avec `authorId = null` et `threatId` (V4-235). `reponseAuTort` n'offre alors ni vengeance ni plainte : le porteur demande de l'aide (une offre de quête, `contact.ts`) ou ne fait rien.

*Le serveur.* La menace avance dans `catchUpCity`, après les intrigues. Ses indices et ses demandes d'aide passent par les chemins des intrigues.

*Le retour dans la simulation.* `choc_de_regime`, `reserves_detruites`, `mort_de_notable` (V4-220). Si un village perdu demande un fait absent de la liste fermée, s'arrêter et demander. Tant que V4-220 n'est pas fait, s'en tenir aux deltas du régime.

*Pièges.* Pas de menace sans cause : tester un monde d'essai sans bataille, ruine ni épidémie. Une réponse de la ville ralentit, elle ne détruit pas. Ne pas doubler V4-42 : ce module ne touche pas à l'histoire passée.

*Tests en plus.* Les cinq du ticket, plus : une seule menace active par ville ; le débit moyen par densité tient sur vingt graines.

*Écran.* Aucun.

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Aucune menace ne naît dans un monde sans cause qui la permette (test).
- [x] Une menace ignorée passe ses étapes, et la ville réagit d'après son régime (tests).
- [x] Détruire la source l'arrête ; ne tuer que ses créatures la ralentit (tests).
- [x] Toute créature rencontrée a une fiche du ruleset (test).
- [x] Le même monde et la même graine donnent la même menace (test).

**Dépend de.** V4-234, V4-235. S'enrichit avec V4-42 et V4-43.

**Ce qui a été fait** (25 décembre 2026, sans migration). Règles retenues : `specs/intrigues.md` §17.3.
- `src/core/threats/` : `threats.ts` (causes, germination, étapes, réponse de la ville, torts, semaine du rattrapage), `creatures.ts` (les fiches du ruleset, par type et par indice de dangerosité), `contact.ts` (rumeurs, indices, quêtes, prime, secrets du récit). Vingt-cinq tests, dont le débit sur vingt graines.
- Le bloc `threat`, sur une page réservée au MJ, hors palette et écarté des liens de partage.
- Le rattrapage (`catchUp.ts`) : les menaces avancent après les intrigues, leurs victimes entrent dans la mémoire des torts, un proche peut demander de l'aide.
- Les rencontres : le genre « menace » des imprévus de la route et du campement ; la source défendue quand le personnage entre dans la ruine ; après un combat gagné, la menace recule ou s'éteint.
- `src/server/services/menaces.ts` lit et écrit, `rencontresDeMenace.ts` fait surgir les créatures ; `effetsDIntrigue.ts` réunit les écritures que les intrigues et les menaces partagent. « Annuler ce tour » défait tout. `menaces.test.ts` suit un repaire de bout en bout dans un monde en mémoire.
- Laissé aux tickets voisins : la mort d'un notable et les réserves détruites (V4-220) ; les lieux d'aventure comme source (V4-43).

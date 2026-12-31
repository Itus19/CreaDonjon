# ☑ V4-358 — Les énigmes que le moteur vérifie (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Huit mécanismes d'énigme dont le moteur tient l'état, tire la solution d'un fait du monde et vérifie la réponse (`specs/histoire-du-monde.md` §32.5).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `MECANISMES` (huit), chacun : son état, `estResolue(etat, solution)`.
2. `solutionDe(lieu, niveau, mécanisme)` : tirée à graine fixe d'un fait (frise, généalogie, motif, calendrier) ; l'indice est ce fait.
3. Les sources d'indice, dont l'inscription (lue par qui connaît la langue : `lireLInscription`, V4-383) et la légende déformée.
4. Le jet qui donne un indice de plus, deux au plus ; jamais la réponse ; pas de réussite automatique.
5. Les cinq autres chemins et leur coût ; l'erreur qui déclenche un piège ou remet à zéro, jamais d'impasse.
6. Les gestes sur le plan et les demandes : brancher sur les formes existantes.

À ne pas faire : demander à un modèle de juger une réponse ; une énigme sans autre chemin.

**Critères d'acceptation**
- [x] Chaque mécanisme a un test : résolu par la bonne réponse, pas par une autre.
- [x] Chaque énigme tirée cite le fait dont sa solution sort.
- [x] Sur mille niveaux tirés, aucune porte sans autre chemin.

**Dépend de.** V4-356.

**Ce qui a été fait** (31 décembre). Noyau pur, aucune migration.
- **Les mécanismes** (`src/core/rules/mecanismes.ts`) : l'état de chacun, le geste qui le change (`jouerLeGeste`), et `estResolue`, qui ne lit que l'état. `essayer` rend les écarts à garder : la bonne réponse ouvre la porte ; une erreur fait partir le piège une fois, et remet toujours à zéro.
- **La solution** (`src/core/worldgen/history/donjons/enigmes.ts`) : `solutionDe` la tire à graine fixe d'un fait que le wiki dit déjà : les pouvoirs qui ont tenu la ville, ses malheurs, les capitales d'un État, le dernier maître, une figure, un ancien nom, un compte, une année, les signes ou les fêtes d'un peuple. Qui a posé l'énigme ne sait rien d'après la fin du lieu. Deux niveaux d'un lieu ne posent pas la même question tant qu'il en reste une autre.
- **Les indices** : l'inscription (par `lireLInscription`), la page du monde, la légende fausse d'un cran quand le fait a plus de deux siècles, et l'inscription qui la dément. Un jet (Investigation ou Histoire) en donne deux au plus : un bout du mécanisme ou la page où chercher, puis deux réponses possibles. Un échec ferme la compétence jusqu'au lendemain.
- **Les autres chemins** (`autresChemins`) : forcer, crocheter, un sort du SRD, toujours ; le tour quand le niveau en a un ; qui vit là et pense, au prix de son besoin.
- **Où elle est** : dans la salle de l'épreuve, et elle ouvre la porte de ce qu'on gagne. `niveauVivant` la rend, `piecesDuNiveau` montre le mécanisme et les clés, `vueDeLEnigme` (`src/i18n/enigmesFr.ts`) est la seule porte vers l'écran : ni la réponse, ni le fait, ni le piège n'y sont.
- Le réglage du monde `enigmes` ; les écarts `mechanism` et `clue`.

**Mesuré** (Anteau, trois histoires de 1 000 ans, 632 niveaux de 269 lieux profonds) : une énigme par niveau, 0,4 ms en médiane, 5 ms au pire. Les leviers et le mot de passe sont rares (13 et 30) : il leur faut une ville passée de main en main, ou une figure du pays.

**À savoir.**
- **Rien n'est encore branché en jeu** : c'est V4-359, qui pose les demandes et les gestes sur le plan (`Enigme.forme` dit lequel), vérifie qu'une clé tournée est bien dans le sac, et tire la famille d'une offrande du nom de la chose (`familleDeLOffrande`).
- Un lieu d'un seul niveau n'a pas d'énigme : il n'a pas de porte à ouvrir.
- La lumière à mener est une énigme fermée (quatre feux, un miroir) : elle ne lit pas la lumière simulée de la pièce, ni le jour du calendrier. La dalle compte des pains de plomb, pas une gerbe.
- Les DD, les dix minutes et la solidité d'une porte par profondeur sont des choix maison, sur l'échelle des règles.

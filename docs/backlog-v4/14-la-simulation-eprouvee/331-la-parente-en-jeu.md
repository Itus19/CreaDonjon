# ☑ V4-331 — La parenté en jeu : demander une union, vivre sous un toit, hériter, adopter (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que le personnage voit et peut faire de la parenté, avec les mêmes règles pour les PNJ (`specs/societes.md` §4.9).

**Lignes directrices** (Fable, 30 décembre).
1. Le bloc « Ville » dit les axes qui s'écartent de la ville d'origine du personnage, à la suite des usages ; les facettes de connaissance suivent `facetteDeLUsage`.
2. La demande d'union annonce **avant** qui répond et ce qui s'échange ; le montant vient des trains de vie (un an), jamais de l'IA ; un prix impayé est une dette entre maisons ; `service` se joue comme un emploi.
3. La seconde union : accord des conjoints, mêmes seuils que V4-49.
4. Le toit et ses obligations selon la résidence.
5. L'héritage du personnage selon la règle de la ville de la maison ; la contestation d'un partage devant qui juge.
6. L'adoption proposée par une maison sans héritier.
7. Les faits pour la plume (§31.5) : une phrase par usage singulier, jamais une liste d'axes.

L'écran (annonce de l'échange, famille à plusieurs conjoints) est délégué à Sonnet après esquisses ; les règles restent à Opus. Adultes seulement ; les réglages de contenu coupent la mise en scène, pas les faits.

Laissé par V4-329 : `situationIntimeDe` doit apprendre le genre de la personne, pour que les hommes sans épouse (`partSansConjoint`) le soient aussi en scène ; `toitDe` (`family/heritage.ts`) attend son écran.

**Critères d'acceptation**
- [x] Dans les quatre sociétés du §4.10, le personnage vit ce que la spec décrit (un test de bout en bout par société).
- [x] Un PNJ demande, hérite et adopte par les mêmes fonctions que le personnage.
- [x] Aucun montant ne vient d'un modèle.

**Dépend de.** V4-329 ; V4-97 (trains de vie), V4-49.

**Ce qui a été fait** (30 décembre 2026).
- **Les règles** (`src/core/family/unionEnJeu.ts`) ne savent pas qui est le personnage : `termesDeLUnion` (qui donne quoi à qui), `aDroitAUneAutreUnion`, `toitQuiSOuvre`, `partDHeritage`, `contesterLePartage`, `proposeraitDAdopter`. Un PNJ qui se déclare passe par `repondreALaDemande`, comme le personnage ; un adopté hérite par `heritiersDe`, comme un enfant.
- **La demande** : la première phrase (« Mira, veux-tu m'épouser ? ») annonce qui répond, ce qui s'échange et si la bourse y suffit, sans rien demander. La seconde demande pour de bon. Une demande sans prix, là où chaque personne répond pour elle-même, n'a rien à annoncer et se fait d'un coup.
- **Les montants** : un an du train de vie SRD de la maison qui reçoit, d'après l'aisance de la personne qui la représente. Le jour des noces, on paie tout ou l'on doit tout. Une dette du personnage se paie quand il le dit ; au bout d'un an elle se réclame, et le toit se ferme. Une maison qui doit au personnage rend mois par mois, quand il est dans la ville.
- **Le service** : 90, 180 ou 360 jours selon l'aisance de la maison ; chaque jour passé dans la ville compte, et les noces attendent la fin.
- **La seconde union** : il faut le droit (`many_wives` : un homme qui en a les moyens ; `many_husbands` : une femme) et l'accord des conjoints déjà là, aux seuils de V4-49. Sous la loi `one_spouse`, elle se vit sans noces.
- **Le toit** : le personnage y vit au train de vie de la maison sans le payer. Chaque mois, la maison attend trois jours de travail ou le prix d'une semaine ; trois oublis ferment la porte. Une grande maison donne la place de qui part un an.
- **La semaine** (`semaineDeLaMaison`, au passage des intrigues) : la mort d'un parent ou d'un conjoint, et ce qui revient au personnage selon la ville de la maison ; quelqu'un qui l'aime le demande en mariage ; une maison sans enfant lui propose de l'adopter. Une proposition attend un mois, et un refus n'a pas de suite.
- **L'état** vit dans la scène (`scene.maisons`, champ facultatif, sans migration) : « Annuler ce tour » le défait, les liens écrits aussi.
- **L'écran** : la carte « Ta maison » en tête du volet « Ta réputation ». Trois esquisses pesées : (A) une carte dans ce volet, (B) un onglet de plus au rail, (C) des cartes dans le fil. A retenue par le fil : le rail est déjà long, et le fil dit déjà chaque fait. Ses boutons écrivent la phrase dans « Que fais-tu ? ».
- **La page de la ville** dit les axes singuliers à la suite des usages, au MJ tous, au personnage ceux qu'il a appris (facettes `kinship:<axe>`). Le récit en reçoit deux phrases au plus.
- **`situationIntimeDe`** connaît le genre : là où quelques maisons ont plusieurs épouses, des hommes n'en ont aucune, en scène comme dans les foyers.

**Choix à connaître.**
- Le jeu ne sait pas de quelle ville vient un personnage : « singulier » se compare à une parenté ordinaire (`PARENTE_ORDINAIRE`), et `axesSinguliers` accepte une autre origine le jour où la fiche la dira.
- Entre deux personnes de même genre, ou quand le genre n'est pas dit, celle qui demande tient la place de l'époux.
- Un conjoint calculé, sans page, a un avis tiré une fois pour toutes sur une seconde union.
- `toitDe` (qui vit sous le même toit) n'est pas montré : la carte dit la maison, pas la liste de ses membres, que le personnage n'a pas forcément rencontrés.

**Coût** (`docs/QUOTAS.md`). Rien dans un monde simple, et rien de plus à un tour ordinaire. Une fois par semaine de jeu : trois lectures. Une demande : la bourse en plus, et les attitudes des conjoints pour une seconde union. À l'ouverture du volet : la partie et la scène, puis les unions et leurs noms.

**Tests.** Une histoire de bout en bout par société du §4.10, avec les vrais services sur une base en mémoire (`maisonDuPersonnage.test.ts`). Pas encore vécu dans une vraie partie.

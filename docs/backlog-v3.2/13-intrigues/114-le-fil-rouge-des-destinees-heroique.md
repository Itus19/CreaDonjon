# ☑ V3.2-114 — Le fil rouge des destinées héroïque et élu·e · `M` · **avec modèle IA** (l'habillage) · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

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

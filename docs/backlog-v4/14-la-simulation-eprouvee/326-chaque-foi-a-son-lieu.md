# ☑ V4-326 — Chaque foi a son lieu : temples, chapelles et cultes cachés · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les couches `religions` et `courants` gardent ce que chaque ville pratique (quatre fois au plus), mais hors des pèlerins seul le récit le reçoit : aucun lieu, aucun geste, aucune loi ne lit un courant. Une fois le ticket fait, chaque foi pratiquée a son lieu, on y obtient ou non un soin selon ce qu'on est, et une foi persécutée se cache et se découvre.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- Les lieux de culte d'une ville se déduisent de `history_present.faiths` et se matérialisent à la découverte, sur le modèle de `lieuxDuVice.ts` : le temple de la foi la plus suivie, une chapelle par foi admise, un lieu caché par foi persécutée (secret du MJ, découvert comme un lieu du vice interdit).
- Les soins et les sorts payants (V4-97) se demandent au lieu d'une foi : prix et accueil selon la foi du personnage et les rapports entre fois (§25.4).
- « Demander les coutumes » dit la foi du lieu et celles qu'on y tolère.
- Les fêtes de la foi attendent V4-271 (`specs/societes.md` §1.9).
- Tout écran nouveau passe par des esquisses ; aucun n'est attendu.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [x] Une ville à deux fois a deux lieux de culte, et une foi persécutée n'a qu'un lieu caché (tests du noyau).
- [x] Le prix d'un soin change selon la foi du lieu et celle du personnage (test).
- [x] Un monde sans `faiths` se comporte comme avant.

**Dépend de.** V4-263. Indépendant du banc.

**Ce qui a été fait** (30 décembre 2026).
- **Les lieux ouverts** (`lieuxOrdinaires.ts`) : là où V4-363 fait naître un temple, chaque autre foi admise a sa chapelle, avec sa foi dans l'infobox. Le nom d'une chapelle suit la foi : il ne change pas quand une autre naît ou s'éteint. Une partie d'avant garde son temple et gagne ses chapelles à la prochaine arrivée en ville ; une page du wiki qui dit déjà cette foi n'est jamais doublée.
- **Le lieu caché** (`lieuxDeCulte.ts`) : un par foi pourchassée, sans enseigne. « Où se cache le culte interdit ? » n'a de réponse que d'une personne de cette foi : toujours pour qui partage sa religion, une fois sur trois pour les autres. Sa page ne naît qu'à ce moment, et le silence ne dit pas s'il y a quelque chose à taire.
- **« Où prier ? »** indique le temple et les chapelles, chacun avec sa foi. **« Quelles sont vos coutumes ? »** dit la foi du lieu et celles qu'on y admet ; une foi pourchassée n'est pas nommée.
- **Les soins et les sorts payants** (`servicesDuLieu.ts`, V4-97) : auprès du clergé d'un lieu dont la page dit la foi, un quart de moins pour les siens, un quart de plus pour une autre foi, le prix de la table entre courants d'une même religion ou sans foi dite. Une foi pourchassée est refusée au grand jour et reçue dans l'ombre. L'écart « ne se mêle pas aux gens d'une autre foi » ferme la maison aux autres, « accueille quiconque veut prier » l'ouvre à tout le monde. La raison se dit avec le prix.
- **La foi du personnage** est l'entrée « Foi », « Religion », « Culte » ou « Divinité » de son infobox. Sans elle, rien ne change au prix, sauf chez une foi qui ne soigne que les siens.
- **Coût** : aucune requête de plus pour les prix (les infobox du lieu et du personnage viennent dans la lecture des présents). Une question sur les cultes coûte quatre lectures, comme celle d'un tripot, et une écriture par lieu appris. Une ville à quatre fois fait naître trois pages de plus, une seule fois.
- **Aucun écran nouveau.** Les fêtes attendent V4-271.

**Complément : la foi dès la création** (30 décembre 2026).
- **L'étape Identité** de l'assistant propose « Foi » (esquisse A, une liste ; les écartées : des pastilles, une étape à part) : « Aucune », les fois du monde de la plus répandue à la moins répandue, « Autre… » pour une saisie libre. Dessous, le nombre de villes et ce qu'on y pratique. Un monde sans histoire n'a que la saisie.
- **Une foi qui ne se pratique qu'en cachette n'est pas dans la liste** : ce serait dire un secret. Elle s'écrit à la main.
- **La page fait foi** : le choix s'écrit dans l'entrée « Foi » de l'infobox, seul endroit que les temples lisent (`foiDuPersonnage.ts`). Un PJ ouvert sans fiche garde le libellé et la place de l'entrée qu'il avait. L'assistant relancé sur une fiche en place ne la demande pas : l'infobox est sur la même page.
- **Les personnages tirés au sort** ont une foi du monde trois fois sur quatre, selon le nombre de villes qui la suivent ; leur carte la dit. Les autres tirages ne changent pas.
- **Corrigé au passage** : « on y ne change pas » devient « on n'y change pas » partout où les écarts se disent ; créer un personnage sans classe marchait mal (message en anglais), la fiche se crée maintenant comme l'écran le promet.
- **Coût** : une lecture d'environ 25 Ko à l'ouverture de l'assistant ou du choix d'un personnage solo, une seconde pour un monde rangé à l'ancienne ou sans histoire ; à la création, une écriture.

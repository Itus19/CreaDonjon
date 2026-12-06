# ☑ V3.2-163 — Marcher dans les rues de la ville, d'un tronçon à l'autre · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Le plan de ville existe (V3.2-130 à 132), et ses rues sont déjà découpées en espaces d'au plus 40 m (`espacesDesRues`, V3.2-131). Pourtant, la scène solo ne s'en sert pas : quand le personnage est dans la ville et pas dans un lieu, il n'a ni position dans une rue, ni plan de rue, ni chemin vers le lieu où il va. Une fois ce ticket fait, sortir d'un lieu le pose sur le tronçon de rue devant sa porte, et l'on va d'un lieu à l'autre en suivant les rues du plan. Demande de l'auteur du 6 décembre, fil « Coder les plans d'espace » (ADR 0132 §10 : « les rues de B deviennent des morceaux de ce plan »).

**À faire.**
- **Noyau pur** (`src/core/worldgen/ville/`) :
  - le graphe des tronçons : deux tronçons sont voisins s'ils se touchent, et la place touche les rues qui y arrivent ;
  - le chemin le plus court entre deux tronçons, avec sa longueur en mètres, pour le temps de marche ;
  - le plan d'un tronçon (`drawSpacePlan`, gabarit `rue`, ou `place` pour la place), sa longueur prise sur le tronçon. Les sorties vont vers les tronçons voisins et vers les portes des lieux connus qui y donnent (`rueDevant`).
- **Scène solo** :
  - un identifiant d'espace de rue (`rue-<rue>-<tronçon>`, `place`) vaut comme pièce quand la scène est sur la ville elle-même ;
  - sortir d'un lieu pose le personnage sur sa rue ;
  - aller vers un lieu connu de la même ville suit le chemin et avance l'heure selon sa longueur ;
  - les positions sur le plan (V3.2-125) et l'onglet Plan marchent dans un tronçon comme dans une pièce.
- **Récit** : le contexte de narration reçoit le tronçon où l'on est, les lieux connus qui y donnent et les rues voisines, dans la clôture `plan-de-la-piece` (règle 10, V3.2-128).
- **Carte** : l'onglet Ville (V3.2-132) marque le tronçon où l'on est, et une rue parcourue devient connue. Il faut choisir où la mémoriser (une découverte, ou un champ de l'état de scène) en vérifiant `docs/SCHEMA.md` ; s'il faut une migration, montrer le SQL à l'auteur avant d'écrire.
- Règles 5, 8 et 16 ; ADR 0132, 0117.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sortir d'un lieu pose le personnage sur le tronçon devant sa porte ; l'onglet Plan montre ce tronçon.
- [x] Aller d'un lieu connu à un autre suit les rues du plan, et l'heure avance du temps de marche.
- [x] Une rue parcourue apparaît ensuite dans l'onglet Ville ; une rue jamais parcourue ni devant un lieu connu n'est jamais envoyée.

**Dépend de.** V3.2-131, V3.2-132.

**Ce qui a été fait.**
- Noyau : `src/core/worldgen/ville/ruesDeVille.ts` (graphe des tronçons : deux tronçons sont voisins quand le bout de l'un touche le tracé de l'autre à moins de 1,5 m ; plus court chemin de Dijkstra, du milieu d'un tronçon au milieu du dernier ; entrée de la ville par la première porte de la muraille, sinon par le bout de rue le plus loin du centre ; porte d'un lieu sur un tronçon ou sur la place ; direction en huit vents ; temps de marche à 80 m par minute, le rythme normal de voyage). Mesuré sur 30 villes de 500 à 40 000 âmes : le graphe est toujours d'un seul tenant (6 à 172 tronçons).
- `marcheEnVille.ts` : la rue de la scène (`street`) et les tronçons parcourus (`streetsWalked`), deux champs facultatifs de l'état de scène, **sans migration** (une facette découverte aurait demandé de changer la contrainte de forme de `entity_facet_discoveries`). `passerEnVille` dit ce que devient la rue à chaque changement de lieu ; `rueDuPlanCourant`, `gabaritDuTroncon` (la rue a la longueur de son tronçon, 6 à 40 m), `sortiesDuTroncon` (voisins, puis huit portes au plus : une porte se voit de la rue, connue ou non), `rueDuRecit`.
- Scène : `setScene` appelle `marcherEnVille` (`src/server/services/ruesDeLaScene.ts`) à chaque changement de lieu, avant de lire la vie du lieu : sortir d'un lieu (ou de sa cave) pose le personnage devant sa porte, aller vers un lieu de la ville suit les rues et avance l'heure, revenir dans la rue oublie les places d'un passage d'avant. `planDepuisBlocs` tire le plan du tronçon quand la scène est sur la ville, hors de toute pièce ; le personnage y entre par la porte du lieu d'où il sort. `lireLaVille` (dans `villeConnue.ts`) est partagé avec l'onglet Ville.
- Récit : dans la rue, `piece-actuelle` dit « Une rue de <ville> » (ou la place), sa longueur, les lieux connus qui y donnent et les rues voisines ; les sorties de `plan-de-la-piece` se nomment « la suite de la rue », « la place » ou le nom d'un lieu connu, jamais celui d'un lieu inconnu. Une lecture des découvertes de plus par tour, dans la rue seulement.
- Carte : `vueDeVilleConnue` ajoute les tronçons parcourus et marque celui où l'on se tient (`here`, `plazaHere`) ; `PlanDeVille.tsx` le dessine à l'accent. Planche Solo et sommaire du catalogue mis à jour.
- Coût (`docs/QUOTAS.md`) : au changement de lieu dans une ville, une à trois lectures (blocs de la chaîne, lieux et infobox en parallèle) ; rien de sondé.
- Pas fait : marcher d'un tronçon à l'autre sans but (« je descends la rue ») ; on va de lieu en lieu, et le plan d'un tronçon montre ses sorties. À vérifier par l'auteur : une partie dans une ville, sortir de l'auberge (onglet Plan, onglet Ville), puis aller au temple (heure, rues parcourues).


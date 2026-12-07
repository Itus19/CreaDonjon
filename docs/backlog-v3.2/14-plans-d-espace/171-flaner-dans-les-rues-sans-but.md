# ☐ V3.2-171 — Flâner dans les rues, d'un tronçon à l'autre, sans but · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Depuis V3.2-163, le personnage marche dans les rues de la ville, mais seulement pour aller d'un lieu connu à un autre. Il ne peut pas « descendre la rue », « prendre la rue vers le nord » ni « aller voir la place » : le tronçon où il se tient montre ses sorties, mais rien ne le fait passer sur un tronçon voisin. Une fois ce ticket fait, on se promène en ville d'un tronçon à l'autre. Les rues parcourues entrent dans l'onglet Ville, et l'on remarque en passant les lieux qui ont une enseigne. Demande de l'auteur du 7 décembre, dans le fil « Coder les plans d'espace ».

**À faire.**
- **Noyau pur** (`src/core/worldgen/ville/marcheEnVille.ts`) :
  - `flanerVers(rue, cible)` : la cible est un tronçon voisin, une direction en huit vents (« vers le nord » prend le voisin le plus proche de cette direction) ou « la place » (le chemin vers elle, par `cheminDesRues`) ;
  - la fonction rend le nouveau tronçon, les tronçons parcourus et la longueur, sur le modèle de `passerEnVille` ;
  - aucun voisin dans cette direction : un refus, que le récit dit (« la rue ne va pas par là ») ;
  - « je continue » suit la même rue, c'est-à-dire le tronçon voisin `rue-<s>-<k±1>` dans le sens de la marche.
- **Ce que le joueur écrit** (le moteur décide, ADR 0104 §2) :
  - une phrase de flânerie est lue par une liste fermée de verbes (descendre, remonter, longer, continuer, prendre la rue, aller vers) et de directions ou repères (les huit vents, la place, la porte de la ville). Le libellé français vit dans `src/i18n/fr.ts` ;
  - sans verbe reconnu, rien ne bouge ;
  - le récit peut aussi proposer `walk_street` avec l'identifiant d'un tronçon voisin (énumération fermée dans le schéma de sortie, règle 9). Le moteur l'applique comme la phrase.
- **Onglet Plan** : toucher une sortie vers un tronçon voisin y fait passer le personnage, par la même fonction.
- **Scène** :
  - le tronçon change (`street`), le personnage entre par la sortie d'où il vient (`from` = le tronçon quitté) ;
  - les places du tronçon d'avant sont oubliées, et l'heure avance du temps de marche ;
  - les présents qui le suivent changent de tronçon avec lui ; les autres restent (comme `changerDePiece`).
- **Lieux remarqués en passant** : sur le nouveau tronçon, les lieux dont la porte y donne et qui ont une enseigne passent `mentioned` (auberge, taverne, temple, marché, atelier : `placeTypeOf`), et le récit les reçoit dans `piece-actuelle`. Une maison sans type reste une porte sans nom. Une découverte par lieu, une seule fois.
- Règles 5, 8, 9 et 10 ; ADR 0132, 0117, 0104.

**Sous-tâches Haiku** : planche « Plan de la pièce » du catalogue si le toucher d'une sortie change l'écran.

**Critères d'acceptation**
- [ ] « Je descends la rue vers le sud » fait passer le personnage sur le tronçon voisin au sud. L'onglet Plan le montre entré par le côté du tronçon quitté, et l'heure avance.
- [ ] « Je vais voir la place » suit les rues jusqu'à la place, et chaque tronçon parcouru apparaît dans l'onglet Ville.
- [ ] Une direction sans rue est refusée ; le personnage ne bouge pas et le récit le dit.
- [ ] Toucher une sortie vers un tronçon voisin dans l'onglet Plan fait la même chose qu'écrire la phrase.
- [ ] En passant devant une auberge inconnue, elle devient connue de nom et le récit peut la citer. Une maison sans enseigne n'est jamais nommée.
- [ ] Dix tours de promenade avec LM Studio : le récit ne cite aucune rue ni aucun lieu absents du plan.

**Dépend de.** V3.2-163.

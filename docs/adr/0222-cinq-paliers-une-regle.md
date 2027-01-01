# 0222 — Cinq paliers, une seule règle : la carte se tire à la demande, du monde à la pièce, et seules les retouches sont gardées

**Date :** 2026-12-31
**Statut :** proposée (V5-10). Étend l'ADR 0132 (un plan par espace, tiré à la demande) à toutes les échelles ; à lire avec l'ADR 0133 (la géométrie dessinée), l'ADR 0210 (le donjon) et l'ADR 0214 (le présent sort de l'histoire). Les deux points du § Décision, 9 ont été tranchés par l'auteur le 1er janvier 2027 : il a pris le défaut recommandé.

## Contexte

La carte se parcourt par deux vues qu'un bouton alterne (monde, ville), le plan d'une pièce vit dans un autre onglet, et il n'y a rien entre une cellule de 40 km et un plan de ville de 400 m (`docs/audit/2026-12-30-generation-de-carte.md` §4.5, §4.6, §4.8). Le MJ ne retouche la carte que dans Azgaar, avant l'import. L'auteur a choisi le 30 décembre : Azgaar pour la terre seule, et des paliers plutôt qu'un zoom continu.

L'ADR 0132 a posé la bonne règle pour une pièce. Il faut dire qu'elle vaut partout, et ce qu'elle exige de plus quand on monte d'échelle : des bords qui se raccordent, des retouches qui survivent à un changement du générateur, et une place qui ne bouge pas pour ce qui a une page.

## Options

- **Un zoom continu**, à la manière d'une carte en ligne : un moteur de rendu, contraire au cap (`docs/CAP.md`, le graphisme n'est pas une priorité). Écarté par l'auteur.
- **Tout générer à l'import et le garder** (toutes les contrées, tous les plans) : simple à lire, mais des mégaoctets par monde en base (`docs/QUOTAS.md`), et la règle 16 dit que rien de dérivé ne se stocke.
- **Cinq paliers tirés à la demande, une règle commune.** Retenu.

## Décision

1. **Cinq paliers** : Monde, Contrée, Ville, Lieu, Pièce. Chacun a une maille, une étendue, ce qu'il reçoit du dessus et ce qu'il rend au dessous (`specs/generation-du-monde.md` §12). **Un palier peut manquer** : un relais ou un lieu d'aventure pend directement d'une contrée, sans ville. **Il n'y a pas de sixième palier** : un niveau de donjon est un Lieu de plus, relié au précédent par un escalier, et ses salles sont des Pièces (ADR 0210).
2. **Tiré, jamais stocké.** Un palier est une fonction pure du palier du dessus, du wiki et d'une graine dérivée (`deriveSeed`) de la graine du monde et de l'identité de ce qu'on tire. Même entrée, même carte. Rien de tiré ne va en base (règle 16).
3. **L'unité de tirage est plus petite que la vue, et ne dépend pas d'elle.** Une contrée se tire **cellule du monde par cellule**, sur un quadrillage d'un kilomètre posé une fois pour toutes sur le monde ; la vue n'est qu'une fenêtre sur ces cellules. Deux fenêtres qui se recouvrent montrent donc la même chose.
4. **Les bords se raccordent par construction, pas par réparation.** Ce qui traverse un bord (relief, rivière, côte, route, chemin) se tire d'une identité **partagée par les deux côtés** : la position dans le monde pour un champ, le numéro de la rivière ou de la route et de son tronçon pour un tracé, la paire de cellules pour le point où un chemin passe d'une cellule à l'autre. Aucun bâtisseur ne lit le tirage fin d'une cellule voisine.
5. **Le wiki l'emporte, et une page fixe sa place.** Un lieu qui a une page est posé avant tout tirage. Quand une chose tirée reçoit une page (on la découvre, on y entre), sa place est notée sur la page, une fois : dès lors elle ne dépend plus du générateur. C'est la matérialisation de l'ADR 0104, pas une valeur dérivée gardée.
6. **Seules les retouches sont gardées**, dans **un** type de bloc nouveau, `map_edits`, réservé au MJ (`GM_ONLY_BLOCK_TYPES`), écarté des liens de partage, hors palette : sur la fiche du monde pour le palier Monde, sur la page de la ville pour sa contrée et son plan. Le Lieu et la Pièce gardent `rooms` et `space_plan`, inchangés. Une retouche est une ligne d'une liste ordonnée ; la retirer rend le tirage d'origine. `block_type` n'étant pas contraint en base (`docs/SCHEMA.md`), aucune migration n'est attendue ; V5-14 le vérifie.
7. **Une retouche s'ancre à un endroit, jamais à un rang.** Un point du quadrillage pour la contrée, un point en mètres depuis le centre pour la ville, l'identifiant d'une ville ou d'une cellule pour le monde. Jamais « le troisième bâtiment du quartier 4 », qui change dès que le générateur change.
8. **Chaque palier a une version de tirage.** Un changement de générateur qui change les cartes monte cette version. Un bloc de retouches note la version sous laquelle il a été écrit. Une retouche qui ne trouve plus son ancre n'est jamais perdue en silence : elle est listée au MJ comme **orpheline**, à reposer ou à retirer. Les pièces qui ont des retouches écrites sous l'ancien tirage gardent l'ancien tirage.
9. **Ce que la simulation fait d'une retouche** (choix de l'auteur, 1er janvier 2027 : « ruine datée, le réimport garde tout ») :
   - **la retouche vaut à partir d'aujourd'hui.** Le passé n'est pas rejoué. Une ville retirée devient une ruine datée du jour de la retouche (un lieu d'aventure du genre « ville morte ») : sa chronique reste, rien ne pointe dans le vide. Une ville ajoutée est fondée aujourd'hui, sauf année donnée par le MJ, auquel cas la chronique gagne une ligne et rien d'autre. Les pas suivants de la simulation lisent le monde retouché.
   - **une carte réimportée garde le monde.** Pour un monde mené par une personne, réimporter remplace la géométrie, garde les pages et rejoue les retouches ; celles qui ne s'ancrent plus sont orphelines. Une partie solo en cours ne se réimporte pas : elle a sa copie du monde (ADR 0126) et une histoire déjà écrite.
10. **Le serveur n'envoie que le connu** (règle 5), à chaque palier. Pour la contrée : ce qui est à portée de vue d'un trajet fait (une route parcourue, une marche hors des routes dont la scène garde la trace), plus les lieux connus par ailleurs, montrés comme des points. La connaissance se déduit des traces ; aucune « case vue » n'est stockée.
11. **À l'écran, un fil d'Ariane de lieux nommés** (« Anteau › Pays de Paignter › Paignter › Le Cerf d'Or › Salle commune ») remplace le bouton « Ville | Monde » ; toucher une chose de la carte descend, toucher un cran du fil remonte. Les retouches du MJ prennent la forme « le geste sur le plan » de `specs/grammaire-des-mecaniques.md` §2.3 : la même barre, le même mode de pose, et la liste des retouches à côté. Esquisses : `/mnt/project-files/carte-paliers/esquisses.html` ; A et R1 sont prises (autonomie du 27 décembre), l'auteur corrige après coup.
12. **On n'embarque aucun générateur de watabou et rien de `maphub`.** Les cinq outils fermés servent de référence de méthode et de rendu. `maphub` (voluminor, MPL-2.0) n'est pas une réécriture : son LISEZMOI dit partir de la version web en JavaScript publiée par watabou, dont le code n'a jamais été ouvert. Sa licence ne peut donc pas couvrir ce code, et on n'en reprend rien.

## Conséquences

- Coût en base : nul pour le tirage ; un bloc `map_edits` par page retouchée, borné à 400 retouches et 64 ko. Coût en requêtes : une lecture à l'ouverture d'un palier, puis rien ; aucune par tour.
- La contrée est le seul palier à écrire en entier (V5-11). La ville reçoit son site et sa société (V5-13). Le Lieu gagne l'emboîtement de ses pièces dans l'empreinte de son bâtiment, qui n'existe pas aujourd'hui (`specs/generation-du-monde.md` §12.6).
- Les plans de ville et les dimensions de pièces changeront à V5-13 : la version de tirage monte, les lieux qui ont une page gardent leur place (point 5), les pièces retouchées gardent leur plan (point 8).
- `docs/SCHEMA.md` gagne le bloc `map_edits` avec V5-14, et deux champs facultatifs de `rooms` (`floor`, `next_to`) avec V5-13, sans changer `__v`.
- Rien ici ne change une histoire : la contrée se tire à la lecture et n'entre dans aucun pas annuel. Les routes qui naissent (V5-16 à 18) restent derrière le banc de partie entière.
- Hors périmètre : un monde souterrain continu, la vue depuis une hauteur, les cartes comme objets (audit §7.7).

# ADR 0162 — La zone qui dure est portée par un effet, et se fige à la pose

**Statut :** proposée (10 décembre 2026, V4-108).

**Contexte.** Une zone n'existait qu'à l'instant où on la posait (une Boule de feu) : rien ne restait au sol, rien n'agissait sur qui entre ou finit son tour dedans, rien ne changeait la vue ni le terrain, et un effet qui dure ne savait pas blesser son porteur à chaque tour. Environ 105 règles en dépendent (briques D5, D6, D11 : Esprits gardiens, Toile d'araignée, Ténèbres, embrasement, Régénération).

**Options.**
1. Une table des zones posées sur le plan : une migration, une seconde vie à côté des effets qui durent (durée, concentration, fin) qu'il faudrait refaire.
2. Un champ propre à chaque sort : contraire à `specs/editeur-de-fiche.md` §2.4.
3. La zone est une **brique de l'effet qui dure** (`zone`), comme l'effet de chaque tour (`periodic`) : elle naît, dure et finit avec lui (concentration comprise), et se range dans le `payload` existant.

**Décision.** Option 3. `zZoneBrick` : une forme ronde ou carrée (`zEffectArea`, sans cône ni ligne), un ancrage (`bearer` : elle suit le porteur ; `spell_object` : elle est là où est l'objet du sort de V4-107, posé et déplacé par son jeton), qui elle touche (`affects`, le porteur seulement si `self`), ce qu'elle fait (`hits` : à l'entrée une fois par tour et par créature, au début ou à la fin du tour ; sauvegarde, dégâts, états) et ce qu'elle change (`scene` : visibilité réduite ou nulle, ténèbres magiques ou non, terrain difficile, silence). `zPeriodicBrick` : dégâts ou soins au début ou à la fin du tour du porteur. À la pose, `figerZone` et `figerPeriodiques` remplacent les références par les nombres de la source (le DD du lanceur, le niveau d'emplacement) ; les dés restent des dés, lancés par le serveur à chaque coup (règle 8). Les fonctions pures sont dans `src/core/rules/zones.ts` ; la perception lit les zones sur la ligne de vue (`canSee`), le pas compte double en terrain difficile (`coutDuPas`).

**Conséquences.** Aucune migration. À la table, les coups se jouent au pas d'une créature (ou de la zone qui la suit) et à la bascule de tour (`zonesALaTable.ts`), datés dans `turn_usage.once` de la ligne frappée ; les zones de vue ne se lisent que si un objet de sort est posé (le cas courant reste sans lecture). La pose d'une zone n'est pas une entrée (la Toile prend au début du tour, comme le dit la règle). Les murs et les zones en ligne, le silence appliqué : V4-143, ADR 0172 ; le solo, qui ne lance pas encore un sort par sa fiche (V4-120).

**Complément.** Une zone peut laisser le lanceur désigner les créatures qu'elle épargne (`spare_chosen`) : la liste se fige au lancement (`spared`, en clés de porteur) et remplace alors `affects` (tout le monde sauf elles). Un coup peut ne valoir que dedans (`while_inside`) : sortir de la zone retire ses états.

**Complément (V4-149, Nimbe sacré).** Une zone peut être en lumière du soleil (`scene.sunlight` : la situation `in_sunlight` vaut pour qui s'y tient). Sa taille peut être retouchée par une autre règle (`durable_effect.<id>.zone_size`, Aura étendue). En solo sans plan, une zone qui suit un porteur se lit à la distance de la zone de combat (`zonesDuPorteurADistance`) ; le tour des PNJ joue ses coups au début de leur tour.

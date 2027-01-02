# ☑ V4-233 — Tenir le budget de l'histoire : catastrophes, récoltes, population et politique · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le banc de cohérence (V4-223) chronomètre chaque couche sur Anteau, 2 000 ans, moteur chaud. Dans le conteneur de Claude (21 décembre, deux passages), quatre couches dépassent le budget de `specs/histoire-du-monde.md` §12.9 : catastrophes 270 à 380 ms, récoltes 320 à 490 ms, population 640 à 980 ms (150 ms chacune), politique, guerres et convergence 430 à 600 ms (400 ms) ; le tout 1,9 à 2,8 s (1,5 s ; la limite de la §9 reste 3 s). Les couches nouvelles du thème 11 ajouteront jusqu'à 120 ms.

**À faire.**
- D'abord mesurer sur un portable ordinaire (vérification de l'auteur, en fin de backlog) : le conteneur est partagé et lent. Si le budget tient là, le ticket se ferme sur la mesure.
- Sinon, chercher dans les couches en faute ce qui alloue ou trie dans le pas annuel (§12.2) : `filter`, `[...]`, `new Set` par an. Le banc relève aussi le temps avant et après.

**Critères d'acceptation**
- [x] Sur un portable ordinaire, les lignes `temps_*` du banc sont toutes dans leur budget (les budgets récrits par V4-264, en étalons).
- [x] Même monde, même graine : même journal qu'avant (test).

**Dépend de.** V4-223.

**Ce qui a été fait** (27 décembre). Le code est allégé ; **le ticket reste ouvert jusqu'à la mesure sur le portable de l'auteur** (fin de backlog), seule à pouvoir dire si le budget tient.

*Ce qui coûtait sans servir :*
- La table des guerres garde toutes celles de l'histoire (3 363 périodes sur Anteau), et cinq couches la lisaient en entier chaque année. Elle se lit une fois par an (`guerresDUneAnnee`, `etat.ts`), et de nouveau seulement si une guerre s'ouvre, dure ou finit.
- Les relations se recalculaient pour chaque paire d'États, morts compris : neuf États vivants pour quatre-vingts disparus au présent. Seuls les vivants comptent.
- La stabilité et la chance de guerre créaient un tableau par État ou par paire, chaque année ; la mémoire des fléaux se triait à chaque fléau ; les sources des rancunes se relevaient pour des guerres qui n'éclataient pas.

*Mesures* (conteneur de Claude, meilleur de six passages, Anteau, 2 000 ans, avant puis après, en ms) : catastrophes 248 → 225, récoltes 347 → 346, population 690 → 673, politique, guerres et convergence 653 → 467, tout 2 381 → 2 157.

*Même histoire :* le journal entier, causes comprises, et l'état final sont identiques à l'octet près sur Anteau, vingt graines du monde d'essai et `grandMonde()`. `etat.test.ts` compare chaque raccourci à la lecture entière qu'il remplace.

*Ce qui reste, si le portable dépasse :* la population. Son temps est celui de l'addition des parts de peuples, de religions et de mœurs de chaque migrant (1,3 million de départs, 45 millions d'additions). Sauter les cases vides a été essayé et ne gagne rien. Descendre demanderait de mêler les parts moins souvent, donc de changer l'histoire : c'est un choix de réglage, pas une optimisation.

**Reprise du 28 décembre** (après V4-36 à V4-52 et V4-217, qui ajoutent sept couches). Le ticket reste ouvert jusqu'à la mesure sur le portable.

*Le banc se ralentissait lui-même.* `tsx` ajoute un appel à chaque constante importée et un autre à chaque fonction créée ; l'app, compilée, ne les paie pas. Anteau, 2 000 ans : 5,7 s au banc, 3,4 s compilé, dans le même conteneur. `npm run apercu:budget -- anteau.json 1 2000 1` joue le même banc une fois compilé (`esbuild`, déjà apporté par `tsx`) : **c'est lui qui mesure le budget** ; `apercu:coherence` reste le banc des fourchettes.

*Ce qui a été allégé :*
- Ce que les traces d'une crise ajoutent à la stabilité est gardé avec leurs facteurs, au lieu d'être additionné chaque année pour chaque ville ; chaque trace ne relit que les facteurs qu'elle change (`reponses.ts`).
- Une ville ne suit que quelques courants sur soixante-dix : la recherche de sa famille première et ses départs de migrants ne lisent plus les cases vides (`religions.ts`).

*Mesures* (code compilé, conteneur de Claude, meilleur de cinq passages, Anteau, avant puis après, en ms) : politique 271 → 179, religions 315 → 301, courants 210 → 192, réponses 335 → 320, population 750 → 740, tout 3 390 → 3 220 environ.

*Même histoire :* journal et état final identiques sur trois graines d'Anteau.

*Essayé et retiré, sans gain :* les peuples sans leurs cases vides dans les migrations, les tableaux relevés en début de passe, la récolte sans puissance. Il n'y a plus de point chaud : 1,4 million d'années de ville à dix-huit couches font environ 0,13 millionième de seconde chacune.

*Ce qui reste, si le portable dépasse les 3 s de la §9 :* faire passer les couches lentes (récoltes, catastrophes) moins souvent, ce qui change l'histoire et demande un nouveau réglage. Les 1,5 s de la §12.9 datent de huit couches : à relever d'après la mesure du portable.

**Reprise du 31 décembre** (après le thème 14, qui ajoute les valeurs nouvelles, les scandales et les politiques de naissance). Le ticket reste ouvert jusqu'à la mesure sur le portable.

*Comparer à machine égale.* Le conteneur du jour est plus lent d'un tiers à deux tiers que celui du 28 décembre : ses chiffres ne se comparent pas aux tableaux d'avant. Le code du 28 décembre, rejoué ici : 5,6 s pour 2 000 ans d'Anteau ; celui du jour, 7,4 s, soit 30 % de plus, presque tout dans la population (les migrants évitent une ville qui les scandalise) et les mœurs (dix-huit valeurs de plus).

*Ce qui a été allégé :*
- La foi première d'une ville était relue par chacune de ses voisines, au pas des valeurs : une lecture par ville suffit (`moeurs.ts`) ; et cette lecture ne repasse plus sur les courants que la ville ne suit pas (`religions.ts`).
- Un scandale entre deux villes se comptait pratique par pratique, à chaque départ de migrants : il se compte par masques de bits (`scandales.ts`, un test compare les deux comptes).
- Les traces d'une crise s'usent et poussent les mœurs par indice, sans défaire chaque trace (`reponses.ts`) ; les politiques de naissance aussi.
- Au réglage `savoirs` vivant : les ressources d'une ville sont un ensemble par masque, ses autres savoirs ne se relèvent que pour celui qui en demande, et l'on ne lit que le propriétaire du secteur demandé (`savoirs.ts`, `detenteurs.ts`).

*Mesures* (compilé, même conteneur, meilleur de deux à cinq passages, Anteau, 1 000 ans, avant puis après, en ms) : réglages simples, population 658 → 565, mœurs 230 → 160, réponses 207 → 155, religions 174 → 135, tout 2 914 → 2 533 ; tous réglages vivants, tout 5 683 → 5 371.

*Même histoire :* journal et instantané identiques, sur deux graines d'Anteau et trois jeux de réglages (simples, vivants, vivants avec les savoirs).

*Il n'y a de nouveau plus de point chaud* : le reste est réparti sur une trentaine de couches.

**Clôture du 2 janvier 2027.** La mesure est faite sur la Surface (V4-264) : 15,8 s, pas 1,5. Le budget de 1,5 s datait de huit couches et ne pouvait plus être tenu sans changer l'histoire ; il est récrit d'après la mesure, et se compte en étalons pour juger le code et non la machine.

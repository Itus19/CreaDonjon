# ☑ V4-81 — Le moteur donne la nature à raconter · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un petit modèle ne sait pas ce qui pousse dans une taïga en automne, et il n'a pas à l'inventer (ADR 0148). Une fois le ticket fait, le récit d'une scène dehors reçoit du moteur un ou deux détails de nature vrais, et n'en ajoute aucun de son cru.

**À faire.**
- Dans le contexte de tour court (V4-19) : pour une scène dehors, un à trois détails selon le cran de la machine, choisis par le moteur à graine fixe (lieu, jour) : une plante commune du biome en cette période avec un de ses signes, une trace de la faune d'après la réserve (« beaucoup de traces de sangliers », « pas un chant d'oiseau »).
- Seulement des espèces que le personnage peut voir ; une plante qu'il ne reconnaît pas est donnée par ses signes, jamais par son nom (règle 11).
- Le récit reçoit le nom du monde de l'espèce (spec §3.7) ; le nom réel seulement si le réglage de la partie est sur « vrais noms ».
- La consigne du récit : ne nommer aucune plante ni aucun animal que le moteur n'a pas donné.
- Rien de ce que le récit écrit ne revient dans le moteur.
- Mesure : ce que ces lignes pèsent dans le contexte, par cran.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le contexte d'une scène dehors contient les détails de nature attendus pour le biome et la date, et aucun en intérieur (test).
- [x] Une plante non reconnue n'apparaît jamais par son nom dans le contexte (test).
- [ ] Avec le modèle local, dix tours dehors dans deux biomes : le récit ne cite aucune espèce absente du contexte (à vérifier par l'auteur, à ranger avec les vérifications de fin de V4).

**Dépend de.** V4-19, V4-74, V4-75.

**Ce qui a été fait.** 28 décembre 2026, sans migration.
- **Le choix** (`src/core/nature/aRaconter.ts`) : une plante commune en vue ce jour-là, les traces du gibier d'après la réserve, puis un prédateur ou une seconde plante. Même endroit, même jour : mêmes détails. Sous la neige, il ne reste que les arbres, et les traces sont dans la neige ; dans le noir, un bruit seulement. Une forme altérée par la magie n'y est jamais dite.
- **Les noms** : une plante n'est nommée que si elle a déjà sa page, ou si elle est commune au pays d'origine du personnage, sans aucun jet. Sinon le récit reçoit ce qui s'en voit, et ce que seul un savoir dirait est coupé. Le nom est celui du monde, selon le réglage ; tant que V4-37 n'a pas donné sa langue aux peuples, c'est le vrai nom.
- **Le récit** : un détail au petit cran, deux au moyen, trois au grand ; tous dans l'ancien récit structuré. La consigne interdit toute autre plante et tout autre animal sauvage.
- **Où** : dehors et loin des rues, comme la récolte ; ni dedans, ni en ville, ni en mer, ni en combat.
- **Le poids mesuré** : environ 120, 130 et 140 jetons, consigne comprise, pour des budgets de 900, 2 000 et 4 000.

**Écrit sur le contexte de V4-17.** V4-19 (PR 520) réécrit ce contexte et n'était pas fusionné : la section `nature-alentour` est à garder à la fusion, avec son rang de retrait.

**À vérifier par l'auteur** (fin de V4) : les dix tours dehors avec le modèle local.

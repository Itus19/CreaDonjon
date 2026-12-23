# ☑ V4-84 — L'abondance d'une denrée dans une ville : produire, consommer, recevoir par les routes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le commerce de l'histoire porte de la richesse, pas des denrées. Une fois le ticket fait, le noyau sait dire, pour une ville et une famille de denrées, « pénurie, rare, ordinaire, abondant ou surabondant », d'après son milieu et ses routes.

**À faire.**
- `src/core/economie/abondance.ts`, pur, tests d'abord, d'après `specs/economie-des-denrees.md` §4 : production (tables de V4-83, ressources de V4-40 quand elles existent, réserves de la nature de V4-75 pour les familles sauvages), besoin (population, richesse), apports des routes (réutiliser le volume et l'ouverture des liens de `sim/economie.ts`), présent de l'histoire (famine, guerre, siège, embargo).
- Une denrée nommée (spec §3.1) a son propre niveau, calculé de la même façon ; le lieu de production d'une denrée liée à une ville se tire à graine fixe dans le monde de la partie.
- Règle 16 : rien n'est stocké ; le calcul part du monde de la partie et de son présent.
- L'import d'Azgaar garde, quand la carte en porte, le rendement de chaque bien par biome (aujourd'hui seule leur somme entre dans le monde) ; sans biens, les tables suffisent. Un changement du format du monde gardé en base se dit dans le ticket ; **s'il faut une migration, s'arrêter et demander**.
- Mesurer le coût du calcul sur Anteau (681 sites) : il doit rester négligeable devant un tour.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le sel est abondant dans une ville côtière et rare dans une ville de montagne à dix jours de route (test sur un monde écrit à la main).
- [x] Une guerre qui coupe la seule route d'une ville y fait tomber les denrées qu'elle ne produit pas (test).
- [x] Un monde sans biens d'Azgaar donne un résultat complet (test).
- [x] Même monde, même date : même abondance (test).

**Dépend de.** V4-83. V4-75 et V4-40 l'affinent sans le bloquer.

**Ce qui a été fait.** 23 décembre 2026 :
- `src/core/economie/familles.ts` : les dix-sept familles, la table de production de `docs/economie/denrees.md` §2 recopiée telle quelle, les corrections du relief, la correspondance des biens d'Azgaar (§7) et les dix denrées nommées (§5). `drugs` n'a pas de colonne dans la table : en attendant le catalogue de la nature (V4-74), elle prend la valeur des remèdes, qui viennent des mêmes plantes.
- `src/core/economie/abondance.ts` (pur, 19 tests) : `calculerAbondance(monde, { graine, present })` rend, pour chaque ville, famille et denrée nommée, un solde en crans, son niveau (pénurie à surabondant) et d'où vient la denrée (ville d'origine, km). Solde = production (0 à 4) − besoin (2 ; +1 en nourriture et bois au-dessus de 20 000 âmes ; +1 en luxe, métaux précieux et épices pour une ville réputée, −1 en luxe et métaux précieux pour une ville modeste) − famine. Une ville reçoit le solde d'une autre moins un cran tous les cinq jours de route (~193 km ; la mer compte moitié, le sentier une fois et demie, la drogue porte deux fois plus loin) et moins un cran chaque fois que l'ouverture du lien est divisée par deux (`ouvertureDuLien` de l'histoire, réutilisée) ; elle garde le meilleur. Une capitale fabrique (`craft`, `luxury` +2, une ville +1). Le relief : collines dès 1 000 m, montagne dès 2 400 m, les seuils du voyage.
- Les denrées nommées : 3 dans leur zone, 4 dans les villes tirées à graine fixe (graine de la partie : l'appelant passe `seedForGame`), toute la région pour l'épice et la teinture rares. Le sel et le fer nommés ne descendent jamais sous leur famille. Un monde sans collines tire son vin réputé parmi ses seules villes tempérées.
- Le présent : `presentDuCommerce(résumé)` lit les famines, les maîtres des villes, et les guerres en cours **par camps** : le résumé de l'histoire garde désormais `present.wars` (`[attaquants, défenseurs, villes prises dans l'année]`), parce que l'identifiant d'une guerre ne dit pas les camps. Un résumé plus ancien n'a pas les camps : chaque État en guerre y resserre ses routes sans les fermer. Siège, embargo et port abîmé sont lus s'ils sont donnés (l'histoire ne garde pas encore les embargos ni les ports abîmés au présent).
- **Format du monde gardé en base** (bloc `generated_world`, JSON, sans migration) : deux champs facultatifs, `world.goodsByBiome` (ce que chaque biome produit de chaque famille d'après les biens de la carte, 0 à 4, une douzaine de lignes) et `history.present.wars`. Un monde importé avant les lit absents et garde la table seule. Les biens d'Azgaar n'affinent la table que vers le haut : leurs rendements par biome ignorent gisements et relief (le fer d'Anteau n'est « que » dans les marais).
- **Mesure sur Anteau** (681 villes, 779 liens) : 14 ms par calcul complet (17 familles et 10 denrées nommées pour toutes les villes), négligeable devant un tour.
- Laissé aux tickets suivants : les ressources de V4-40 et les réserves de la nature de V4-75 n'existent pas encore (la production lit la table seule) ; rien ne lit encore l'abondance en jeu, c'est V4-85 (les prix), qui devra éviter de compter deux fois la famine et la guerre, déjà dans l'abondance.

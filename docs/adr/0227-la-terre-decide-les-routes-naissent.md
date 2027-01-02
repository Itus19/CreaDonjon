# 0227 — La terre décide des tailles, les routes naissent de l'usage : ce que la simulation sait de la carte lui est résumé à la création du monde

**Date :** 2026-12-31
**Statut :** acceptée le 1er janvier 2027 (l'auteur a retenu l'option B). Écrite par V5-16. Versant spatial de l'ADR 0214 (le présent sort de l'histoire) ; à lire avec l'ADR 0222 (cinq paliers, une règle) et l'ADR 0225 (un fait de la carte facultatif, dont l'absence garde l'ancien calcul).

## Contexte

L'auteur a choisi le 30 décembre qu'Azgaar ne donne plus que la terre. L'ADR 0214 a rendu à l'histoire les États et les populations d'un monde généré. Deux choses restent décidées par la carte : la capacité d'une ville (1,15 fois la population qu'Azgaar lui a donnée, ou une table par biome) et l'ensemble des liens (les routes qu'Azgaar a dessinées). Deux villes que la carte n'a pas reliées ne le seront jamais, et aucun tracé ne passe par un col ou un gué (`docs/audit/2026-12-30-generation-de-carte.md` §4.7, §7.4, §7.5).

Une contrainte pèse sur tout : la simulation ne lit pas la géométrie (470 ko), et ne doit pas la lire à chaque pas (`docs/QUOTAS.md`).

## Options

Détail et mesures sur Anteau : `specs/histoire-du-monde.md` §35.2.

- **A. Les emplacements de la carte, notre mesure, nos routes.** Les villes de la carte générée deviennent des emplacements candidats ; notre capacité d'accueil dit leur taille ; aucune route à l'an zéro, des liens possibles entre pays voisins que l'usage trace. Recommandée d'abord.
- **B. Tout de notre main** : nos propres emplacements, tirés de la terre seule. Un ticket `L` de plus (noms, ports, régions du climat) et le banc à refaire. **Retenue par l'auteur** : rien de la société ne doit venir d'Azgaar.
- **C. La mesure seule** : les liens restent ceux de la carte. Le plus sûr, mais une ville fondée hors carte reste au bout d'un seul sentier.

## Décision

1. **Une capacité d'accueil par cellule**, croisement de champs (chaleur, eau du sol, drainage, pente, eau proche), sans table par biome : `specs/histoire-du-monde.md` §35.3. **Une seule fertilité** (`fertiliteDe`, `milieu.ts`), lue par l'histoire, la nature, l'économie et la contrée.
2. **La capacité d'une ville** est un sixième du terroir de son emplacement (§35.4). Le pays de chaque emplacement est fixé une fois, entre tous les emplacements, habités ou non. La capitale d'un État vit aussi de ses villes.
3. **Les liens possibles** joignent les emplacements dont les pays se touchent, par le chemin le moins coûteux sur les cellules (§35.6). Les routes naissent par une **extension de la couche `routes`** : aucune couche nouvelle. La règle du sentier et de la route (V4-214) ne change pas. *Modifié par V5-18* : mesurés, ses seuils fixes faisaient un chemin de presque chaque lien ; dans ces mondes, le seuil d'une route suit le passage moyen du pays, et relier deux morceaux du réseau compte plus que raccourcir (§35.7).
4. **Ce que la simulation sait de la carte lui est résumé une fois, à la création du monde**, dans le monde abstrait : par emplacement `land` (trois faits de la terre et le terroir), par lien `effortKm` (*V5-18* : ni `cols` ni `gues`, que la simulation ne lit pas). Ce sont des faits de la carte au même titre que `distanceKm` et `climate`, pas des valeurs dérivées au sens de la règle 16 : la simulation ne peut pas les recalculer sans la géométrie. Tout ce qui s'en déduit (capacité, plafond, fertilité) reste recalculé. Régler plus tard la formule ne change donc pas l'histoire d'un monde déjà créé.
5. **Le tracé d'un lien, les cols, les gués et les ponts ne se gardent pas** : ils se relisent de la géométrie à la demande. Un passage a une identité partagée par les liens qui le prennent (`passage:col:<cellule>`), et devient un lieu du wiki à la découverte.
6. **Un drapeau `terreLibre`** dans le monde abstrait, écrit à la création d'un monde généré dont le présent sort de l'histoire, jamais changé. Sans lui et sans `land`, le calcul est celui d'aujourd'hui, à l'octet près.
7. **Une carte importée garde ses villes, leurs tailles et ses routes au présent** (choix H1). Importée après V5-17, elle lit la nouvelle fertilité, et gagne ses passages comme lieux.
8. **Le garde-fou du monde raté** (ADR 0214) reçoit trois invariants de plus (§35.8) ; au troisième échec, le monde est livré avec les tailles et les routes de la carte, et le dit.

9. **Les emplacements de villes sont les nôtres** (choix B) : tirés une fois de la terre par une règle sans hasard (attrait de la cellule, écart selon l'accueil), `specs/histoire-du-monde.md` §35.11. Une seule sorte d'emplacement. Le départ de l'histoire (peuples, États, fois de la carte générée) reste lu par cellule, tant que l'auteur n'a pas choisi de partir de rien (ADR 0214, option B).

## Conséquences

- Les histoires des mondes générés changent : tailles des villes, réseau, commerce. Aucun monde existant ne change.
- Le monde abstrait grossit d'une centaine de kilo-octets (plus de liens), une fois, à la création. V5-18 mesure et s'arrête au-delà de 150. *Mesuré* : 37 ko de plus sur Anteau (2 467 liens), et les tracés des chemins de terre sortent de la géométrie.
- La géométrie d'un monde où les routes naissent ne garde plus les routes dessinées par Azgaar.
- Le partage provisoire des ruraux de la contrée (V5-11) est remplacé par la même mesure.
- Un ticket de plus, V5-68, entre V5-17 et V5-18 ; les bancs du présent libre se rejouent sur les cartes du générateur.
- Écrire notre propre relief reste hors de portée de cette décision : la question se repose après V5-18.

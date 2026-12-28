# ☑ V4-77 — Reconnaître une plante et s'en servir · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une plante trouvée ne sert encore à rien d'autre qu'à manger. Une fois le ticket fait, le personnage reconnaît ou non ce qu'il cueille, peut se tromper avec un sosie, et tire de ses plantes de la nourriture, un remède, un poison ou de l'argent, avec les chiffres des règles.

**À faire.**
- **Reconnaître** : un test de Nature (Intelligence) à la cueillette, DD d'après la rareté ; réussite automatique pour une plante commune du biome d'origine du personnage (le moteur choisit la compétence et le DD, ADR 0104). Reconnue : nom et usages s'affichent. Sinon : « plante inconnue » avec ses signes (comme les inconnus de la scène, ADR 0144).
- **Le sosie** : sur un échec, une plante qui a un `lookalike` peut être prise pour lui. Le personnage croit tenir la bonne ; le moteur sait la vraie (règle 5 : la vraie nature ne part pas au client tant qu'elle n'est pas sue).
- **Apprendre autrement** : une herboriste ou un PNJ du métier la nomme ; y goûter révèle l'effet.
- **S'en servir**, chiffres pris dans les règles (règle 8, ADR 0149 §6) : manger (`edible` : nourriture de `src/core/rules/survival.ts`) ; `toxic` : un des gabarits de poison des règles ; `medicinal` : ingrédient des recettes du matériel d'herboriste (potion de soins, antitoxine) telles que V4-89 (fabriquer des objets) les rend jouables ; les poisons suivent V4-94 ; vendre (prix d'après la rareté et la réserve).
- **D'où l'on part** (V4-76) : une plante inconnue est au sac avec `wild.known: false` et ses signes ; sa clé est dans `inventory_item_secrets` (`species`). La reconnaître fait naître sa page et remplace la ligne sans page des « Trouvailles » du lieu. Aujourd'hui, tout ce qui est `common` est reconnu, ainsi que toute bête : ce ticket remplace cette règle (`known` dans `src/core/nature/recolte.ts`).
- Les variantes altérées par la magie sont l'objet de V4-99 : ne pas les faire ici.
- Interface : esquisses d'abord (consigne de l'auteur du 7 décembre) pour l'affichage d'une plante inconnue ou reconnue dans l'inventaire et le wiki.

**Sous-tâches Haiku** : libellés, planche du catalogue de l'interface.

**Critères d'acceptation**
- [x] Une plante rare non reconnue s'affiche par ses signes, sans son nom ni ses usages, y compris dans le JSON envoyé au navigateur (test).
- [x] Manger un sosie toxique applique le poison des règles ; l'effet révèle la vraie plante (test).
- [x] Une potion de soins se fabrique avec des herbes `medicinal` et le matériel d'herboriste, au coût et au temps des règles (test).
- [x] Aucun chiffre d'effet ne vit dans `data/nature/` (test).

**Dépend de.** V4-76 ; V4-89 (fabriquer des objets, dont les potions de guérison) et V4-94 (poisons).

**Ce qui a été fait.**

27 décembre 2026. Aucune migration.

- **Reconnaître** (`src/core/nature/reconnaitre.ts`) : Intelligence (Nature), DD 10, 15 ou 20 d'après la rareté, un seul dé par récolte, lancé par le serveur. Reconnues d'office : les bêtes, une espèce qui a déjà sa page, une plante commune du biome d'où vient le personnage (celui de son premier tour, gardé dans la scène, `terroir`). Avec le matériel d'herboriste au sac, le DD est celui du SRD : 10.
- **Le sosie** : manquer le DD de cinq ou plus fait prendre une plante pour son `lookalike`. Au sac, sur les pages et dans le JSON, elle est exactement le sosie ; la vraie n'est que dans `inventory_item_secrets`. Le jet de Nature n'est jamais dit, au récit non plus : il trahirait l'erreur.
- **Apprendre autrement** (`src/server/services/plantes.ts`) : goûter une bouchée (sauvegarde avec l'Avantage si la plante est toxique, la dose étant partielle), l'étudier (une réponse par plante et par jour), la montrer à un PNJ du métier. La page naît, les lignes du sac et du lieu prennent leur nom ; une erreur de sosie se corrige de même.
- **S'en servir** : le repas du soir et « je mange… » passent par le même calcul ; une plante toxique applique le poison d'ingestion du SRD. Les herbes `medicinal` paient les matières d'un ouvrage du matériel d'herboriste, les `toxic` celles du matériel d'empoisonneur, au coût et au temps des règles, le reste en pièces. Une plante connue se vend au comptoir ; une inconnue, non.
- **À l'écran** (esquisse A, `components/blocks/PlanteDuSac.tsx`) : la ligne du sac dit à quoi sert une plante reconnue ; une inconnue porte la pastille « plante inconnue » et, en solo, « Goûter » et « Étudier », qui écrivent la phrase dans le champ du tour.

Choix pris en route : une seule sorte de poison (celui du sang d'assassin) pour toute plante toxique, les autres poisons d'ingestion du SRD étant bien plus meurtriers ; le prix d'une portion de simples part de celui des herbes en gros, triplé pour une plante peu commune, décuplé pour une rare, et suit le cours de la ville, donc la réserve du pays. Annuler un tour rend le sac, pas ce que les pages ont appris (comme en V4-76). À la table avec un·e MJ, l'atelier garde son coût en pièces : la cueillette n'existe qu'en solo.

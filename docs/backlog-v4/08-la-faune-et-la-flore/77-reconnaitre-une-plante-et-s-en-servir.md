# ☐ V4-77 — Reconnaître une plante et s'en servir · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une plante trouvée ne sert encore à rien d'autre qu'à manger. Une fois le ticket fait, le personnage reconnaît ou non ce qu'il cueille, peut se tromper avec un sosie, et tire de ses plantes de la nourriture, un remède, un poison ou de l'argent, avec les chiffres des règles.

**À faire.**
- **Reconnaître** : un test de Nature (Intelligence) à la cueillette, DD d'après la rareté ; réussite automatique pour une plante commune du biome d'origine du personnage (le moteur choisit la compétence et le DD, ADR 0104). Reconnue : nom et usages s'affichent. Sinon : « plante inconnue » avec ses signes (comme les inconnus de la scène, ADR 0144).
- **Le sosie** : sur un échec, une plante qui a un `lookalike` peut être prise pour lui. Le personnage croit tenir la bonne ; le moteur sait la vraie (règle 5 : la vraie nature ne part pas au client tant qu'elle n'est pas sue).
- **Apprendre autrement** : une herboriste ou un PNJ du métier la nomme ; y goûter révèle l'effet.
- **S'en servir**, chiffres pris dans les règles (règle 8, ADR 0149 §6) : manger (`edible` : nourriture de `src/core/rules/survival.ts`) ; `toxic` : un des gabarits de poison des règles ; `medicinal` : ingrédient des recettes du matériel d'herboriste (potion de soins, antitoxine) telles que V4-59 les rend jouables ; vendre (prix d'après la rareté et la réserve).
- Les plantes magiques choisies par l'auteur (V4-72) reçoivent leur règle ici, dans le vocabulaire d'effets commun (V4-61). Esquisses à l'auteur avant de coder leur fiche (consigne du 9 décembre).
- Interface : esquisses d'abord (consigne de l'auteur du 7 décembre) pour l'affichage d'une plante inconnue ou reconnue dans l'inventaire et le wiki.

**Sous-tâches Haiku** : libellés, planche du catalogue de l'interface.

**Critères d'acceptation**
- [ ] Une plante rare non reconnue s'affiche par ses signes, sans son nom ni ses usages, y compris dans le JSON envoyé au navigateur (test).
- [ ] Manger un sosie toxique applique le poison des règles ; l'effet révèle la vraie plante (test).
- [ ] Une potion de soins se fabrique avec des herbes `medicinal` et le matériel d'herboriste, au coût et au temps des règles (test).
- [ ] Aucun chiffre d'effet ne vit dans `data/nature/` (test).

**Dépend de.** V4-76 ; V4-59 et V4-61 pour la fabrication et les plantes magiques.

**Ce qui a été fait** (à remplir à la clôture).

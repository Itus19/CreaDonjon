# Backlog V4 — 8. La faune et la flore

Demande de l'auteur (9 décembre 2026) : simuler la faune et la flore, avec des plantes de **tous les biomes** de ses cartes, pas seulement de l'Europe tempérée. Le SRD suffit pour la faune (85 bêtes) ; il n'a aucune flore.

Conception : `specs/faune-et-flore.md`, ADR 0149. À lire avant tout ticket de ce thème, à la section concernée.

## Les règles qui tiennent

- **Par réserves au loin, par espèces de près** : une contrée a un niveau par famille (gibier, prédateurs, poisson, fruits, racines, champignons, herbes, bois) ; l'espèce naît à la découverte, par tirage à graine fixe.
- **Le niveau se recalcule**, seule la pression se garde (règle 16).
- **Aucune carte fixe** : tout part du biome, du climat et du relief de la carte de la partie.
- **Les chiffres viennent des règles**, jamais du catalogue ni de l'IA (règle 8). L'IA ne nomme aucune espèce d'elle-même.
- Le noyau vit dans `src/core`, pur, tests d'abord. La donnée vit sous `data/nature/`.
- **Hors du chemin critique** (`docs/CAP.md` §4), sauf les deux listes (V4-72, V4-73), qui sont de la rédaction et peuvent partir tout de suite.

## Ordre

V4-72 et V4-73 (les listes, Fable, relues par l'auteur), puis V4-74 (la donnée), V4-75 (la réserve), V4-76 (chercher), V4-77 (reconnaître et s'en servir), V4-78 (les bêtes), V4-80 (les étals), V4-81 (le récit). V4-79 (l'histoire du monde) peut venir à tout moment après V4-75. La magie ensuite : V4-98 (l'empreinte), V4-99 (plantes altérées), V4-100 (bêtes altérées), V4-101 (terres perdues et fossiles).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-71](71-concevoir-la-faune-et-la-flore.md) | ☑ | Fable | sans | Concevoir la simulation de la faune et de la flore : note, ADR et tickets |
| [V4-72](72-la-liste-des-plantes-par-biome.md) | ☐ | Fable | sans | La liste des plantes, biome par biome, sauvages et cultivées, et les plantes magiques à choisir |
| [V4-73](73-la-liste-des-animaux-par-biome.md) | ☐ | Fable | sans | La liste des animaux par biome : l'habitat des bêtes du SRD et le petit gibier |
| [V4-74](74-le-catalogue-de-la-nature-en-donnees.md) | ☐ | Sonnet | sans | Le catalogue de la nature en données : schéma, fichiers, tests de couverture |
| [V4-75](75-la-reserve-d-une-contree.md) | ☐ | Opus | sans | La réserve d'une contrée : un niveau par famille, qui suit la saison et s'épuise |
| [V4-76](76-cueillir-chasser-pecher.md) | ☐ | Opus | sans | Cueillir, chasser et pêcher puisent dans la réserve, et ce qu'on trouve a un nom |
| [V4-77](77-reconnaitre-une-plante-et-s-en-servir.md) | ☐ | Opus | sans | Reconnaître une plante et s'en servir |
| [V4-78](78-les-betes-suivent-le-biome-et-la-reserve.md) | ☐ | Opus | sans | Les bêtes de la route suivent le biome et la réserve ; traquer le gros gibier |
| [V4-79](79-la-nature-dans-l-histoire-du-monde.md) | ☐ | Opus | sans | La nature dans l'histoire du monde : gibier, prédateurs, hivers des loups (lignes directrices : Fable) |
| [V4-80](80-les-etals-suivent-la-saison-et-le-pays.md) | ☐ | Sonnet | sans | Les étals et les menus suivent la saison et le pays |
| [V4-81](81-donner-la-nature-a-raconter.md) | ☐ | Opus | **avec** | Le moteur donne la nature à raconter |
| [V4-98](98-l-empreinte-magique-d-une-contree.md) | ☐ | Opus | sans | L'empreinte magique d'une contrée (lignes directrices : Fable) |
| [V4-99](99-les-plantes-alterees.md) | ☐ | Opus | sans | Les plantes altérées par la magie |
| [V4-100](100-les-betes-alterees.md) | ☐ | Opus | sans | Les bêtes altérées par la magie |
| [V4-101](101-les-terres-perdues-et-les-fossiles.md) | ☐ | Opus | sans | Les terres perdues et les fossiles |

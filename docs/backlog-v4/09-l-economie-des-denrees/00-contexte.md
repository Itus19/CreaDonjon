# Backlog V4 — 9. L'économie des denrées

Demande de l'auteur (9 décembre 2026) : une denrée peut être rare à un endroit et commune à un autre ; des États peuvent régler le prix de certains objets, ou de tous.

Conception : `specs/economie-des-denrees.md`, ADR 0150. Ce qui existe : richesse des villes, commerce par les liens, trésor des États (`src/core/worldgen/history/sim/economie.ts`), prix renchéris par la famine et la guerre (`history/present.ts`).

## Les règles qui tiennent

- **Par familles de denrées**, pas objet par objet ; cinq niveaux d'abondance, recalculés, jamais stockés (règle 16).
- **Les prix de base restent ceux des règles** ; le moteur n'applique qu'un facteur borné.
- **Aucune carte fixe** : les biens d'Azgaar affinent, ils ne sont jamais requis.
- **Une politique d'État a une cause** au journal (V4-36).
- **Hors du chemin critique** (`docs/CAP.md` §4), sauf la liste (V4-83). À mener avec la monnaie (V4-48), la loi et le crime (V4-47), le milieu de vie (V4-40) et les réserves de la nature (V4-75).

## Ordre

V4-83 (la liste, Fable), puis V4-84 (l'abondance), V4-85 (les prix), V4-86 (le commerce du personnage), V4-87 (les États), V4-88 (le marché noir), puis V4-102 (le marché des connaisseurs) et V4-103 (les denrées altérées).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-82](82-concevoir-l-economie-des-denrees.md) | ☑ | Fable | sans | Concevoir l'économie des denrées : note, ADR et tickets |
| [V4-83](83-les-familles-de-denrees.md) | ☐ | Fable | sans | Les familles de denrées : la famille de chaque objet, la production de chaque biome |
| [V4-84](84-l-abondance-d-une-denree-dans-une-ville.md) | ☐ | Opus | sans | L'abondance d'une denrée dans une ville : produire, consommer, recevoir par les routes |
| [V4-85](85-les-prix-suivent-la-rarete.md) | ☐ | Opus | sans | Les prix suivent la rareté : le même objet ne coûte pas pareil partout |
| [V4-86](86-acheter-ici-vendre-la-bas.md) | ☐ | Opus | sans | Acheter ici, vendre là-bas : vivre du commerce |
| [V4-87](87-les-etats-reglent-les-prix.md) | ☐ | Opus | sans | Les États règlent les prix : prix fixés, monopoles, taxes, interdits (lignes directrices : Fable) |
| [V4-88](88-le-marche-noir.md) | ☐ | Opus | sans | Le marché noir et la contrebande |
| [V4-102](102-le-marche-des-connaisseurs.md) | ☐ | Opus | sans | Le marché des connaisseurs : objets magiques, fossiles et pièces rares |
| [V4-103](103-les-denrees-alterees.md) | ☐ | Opus | sans | Les denrées altérées par la magie |

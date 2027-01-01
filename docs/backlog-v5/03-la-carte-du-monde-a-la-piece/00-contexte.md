# Backlog V5 — 3. La carte, du monde à la pièce

Demande de l'auteur (30 décembre 2026, fil « Auditer la génération de carte ») : une carte qu'on parcourt du monde jusqu'à l'intérieur d'une pièce, en passant par le plan d'une ville (dedans ou découverte) ; un relief qui fait la météo ; des conditions matérielles qui décident de la vie (peu ou beaucoup de monde, des cultures adaptées au biome et à sa fertilité) ; des routes qui naissent, se fréquentent et s'effacent ; une carte que le MJ retouche. Rangé au backlog V5 à sa demande. L'audit est dans `docs/audit/2026-12-30-generation-de-carte.md`.

## Ce que l'audit a trouvé

- **Aucun projet ouvert ne remplace Azgaar** à l'échelle du monde, et aucun ne descend plus bas. Le défaut est ce qu'on lui demande : il décide des villes, des États et des routes à la place de notre histoire, et on jette son climat par cellule.
- **Il manque un maillon entier, la contrée** : rien entre une cellule de 40 km et un plan de ville de 400 m.
- **La météo ne voit pas la carte** : un ciel par ville, sans vent ni déplacement.
- **Les routes vivent à moitié** : fréquentation simulée (V4-214), mais ni création ni tracé sur le relief.
- **Le MJ ne retouche la carte que dans Azgaar**, avant l'import.
- Deux tables différentes disent le climat d'un biome (`weather/climate.ts`, `worldgen/milieu.ts`).

## Les règles qui tiennent

- **Une seule règle à toutes les échelles** (ADR 0132, étendue) : un tirage à la demande, à graine fixe, depuis le palier du dessus et le wiki ; rien de tiré n'est stocké (règle 16) ; seules les retouches sont gardées ; le wiki l'emporte.
- Le serveur n'envoie que ce que le personnage connaît (règle 5).
- Le monde abstrait (`src/core/worldgen/world.ts`) reste notre format : toute source de carte le remplit.
- Le graphisme n'est pas une priorité (`docs/CAP.md`) : des paliers, pas un moteur de zoom.
- Ce qui change les histoires attend le banc de partie entière (V4-262) et le oui de l'auteur ; le gel de la largeur (V4-261) vaut ici aussi.
- Tout chantier dit ce qu'il coûte en octets et en requêtes (`docs/QUOTAS.md`).

## Les choix de l'auteur (30 décembre 2026)

- **Azgaar pour la terre seule** : il donne les terres, les eaux, le relief, le climat par cellule, les biomes et les emplacements habitables ; notre histoire décide des villes, des populations, des États, des frontières et des routes (avec V4-265 et V4-266). Une carte dessinée par l'auteur garde ses villes et ses États. Écrire notre propre relief n'est pas prévu : la question se repose après V5-18, si le relief d'Azgaar se révèle la limite.
- **Cinq paliers** (Monde, Contrée, Ville, Lieu, Pièce) avec un sélecteur, pas un zoom continu (recommandation de l'audit, prise par défaut).
- **La conception des paliers** (V5-10, 31 décembre) : ADR 0222 et `specs/generation-du-monde.md` §12. Esquisses A (fil d'Ariane) et R1 (outil « Carte » de la barre du plan) prises par défaut ; choix de l'auteur du 1er janvier 2027 pour les retouches : une ville retirée devient une ruine datée, une carte réimportée garde le monde et ses retouches.
- **La terre et les routes** (V5-16, 31 décembre) : ADR 0227 et `specs/histoire-du-monde.md` §35. **L'auteur a retenu B le 1er janvier 2027** (tout de notre main : les emplacements de villes aussi sont tirés de la terre par nous, §35.11), d'où V5-68 entre V5-17 et V5-18. Le même jour, il a choisi de **partir de rien** : ni peuples, ni États, ni fois de la carte au début de l'histoire (ADR 0233, §36, V5-81).

## Ordre

```
Tout de suite   V5-8 (une table du climat)        V5-9 (climat et vent par cellule)
                V5-10 (concevoir paliers et retouches, esquisses)
Ensuite         V5-11 (la contrée) ─▶ V5-12 (l'écran des paliers)
                V5-13 (le plan de ville)   V5-14 (les retouches du MJ)   V5-15 (la météo qui se déplace)
Après le banc   V5-16 (concevoir, avec V4-265) ─▶ V5-17 (capacité d'accueil) ─▶ V5-68 (nos emplacements) ─▶ V5-81 (partir de rien) ─▶ V5-18 (les routes naissent)
```

Ce thème ne dépend pas de la base embarquée (V5-1 à 5).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V5-7](07-auditer-la-generation-de-carte.md) | ☑ | Fable | sans | Auditer la génération de carte : Azgaar, les projets ouverts, le zoom du monde à la pièce, le relief et la météo, les routes, les retouches du MJ |
| [V5-8](08-une-seule-table-du-climat-par-biome.md) | ☑ | Opus | sans | Une seule table du climat par biome |
| [V5-9](09-garder-le-climat-et-le-vent-de-chaque-cellule.md) | ☑ | Opus | sans | Garder le climat et le vent de chaque cellule ; lire le climat d'un endroit quelconque |
| [V5-10](10-concevoir-les-paliers-et-les-retouches.md) | ☑ | Fable | sans | Concevoir les cinq paliers et les retouches du MJ : ADR, spécification, esquisses |
| [V5-11](11-la-contree-a-la-demande.md) | ☑ | Opus | sans | La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs |
| [V5-12](12-l-ecran-des-paliers.md) | ☑ | Sonnet | sans | L'écran des paliers : du monde à la pièce dans l'onglet Carte |
| [V5-13](13-le-plan-de-ville-lit-son-site-et-sa-societe.md) | ☑ | Opus | sans | Le plan d'une ville lit son site et sa société |
| [V5-14](14-les-retouches-du-mj.md) | ☑ | Opus | sans | Le MJ retouche la carte : le monde, la contrée et la ville |
| [V5-15](15-la-meteo-se-deplace.md) | ☑ | Opus | sans | La météo se déplace, et la saison ferme des passages |
| [V5-16](16-concevoir-les-routes-qui-naissent.md) | ☑ | Fable | sans | Concevoir les routes qui naissent et la capacité d'accueil d'une terre |
| [V5-17](17-une-terre-qui-dit-ce-qu-elle-nourrit.md) | ☐ | Opus | sans | Une terre qui dit ce qu'elle nourrit : la capacité d'accueil par cellule |
| [V5-18](18-les-routes-naissent-du-commerce.md) | ☐ | Opus | sans | Les routes naissent du commerce, sur le relief |
| [V5-68](68-nos-emplacements-de-villes.md) | ☐ | Opus | sans | Nos emplacements de villes : tirés de la terre, plus rien d'Azgaar dans la société |
| [V5-81](81-partir-de-rien.md) | ☐ | Opus | sans | Partir de rien : les peuples naissent de la terre, sans États ni fois de la carte |
| [V5-63](63-importer-un-donjon-dessine-ailleurs.md) | ☑ | Sonnet | sans | Importer un donjon dessiné ailleurs comme un lieu du wiki |
| [V5-64](64-regler-l-histoire-sur-les-cartes-generees.md) | ☑ | Opus | sans | Régler les épidémies et la drogue sur les cartes que l'app génère |

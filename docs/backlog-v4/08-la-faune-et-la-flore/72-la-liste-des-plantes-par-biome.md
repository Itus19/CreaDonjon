# ☑ V4-72 — La liste des plantes, biome par biome, sauvages et cultivées, et les plantes magiques à choisir · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le jeu n'a aucune plante. L'auteur en veut pour tous les biomes de ses cartes. Une fois le ticket fait, une liste de 150 à 200 espèces réelles, relue par l'auteur, couvre les treize biomes, et une dizaine de plantes magiques maison lui sont proposées.

**À faire.**
- Rédiger la liste en tableaux, un par biome, dans `docs/nature/flore.md`, au format de `specs/faune-et-flore.md` §3.3 : nom français, nom latin, identifiant Wikidata, famille de réserve, biomes, relief, périodes, rareté, parties, usages, deux ou trois signes visibles, sosie.
- De 12 à 20 plantes par biome ; dans chaque biome, au moins une comestible, une médicinale et une toxique par période où quelque chose pousse ; au moins trois sosies toxiques dans l'ensemble.
- Les signes et les usages sont **écrits pour le jeu**, dans nos mots : rien n'est copié de Wikipédia (ADR 0104 §8). Wikidata ne sert qu'à l'identifiant et aux noms ; vérifier chaque identifiant.
- **Les plantes cultivées** (choix de l'auteur, 9 décembre) : une trentaine, dans un tableau à part, avec les biomes où on les cultive et la famille de denrées qu'elles nourrissent (spec §3.6).
- Les noms sont les noms réels : le nom du monde se tire en jeu (spec §3.7, V4-76).
- Proposer une dizaine de plantes magiques maison (nom, biome, rareté, idée d'effet en une ligne, sans chiffres) : l'auteur choisit, et les effets retenus deviennent des règles dans V4-77.
- Aucun contenu de règles sous droit (pas de plantes reprises d'un supplément de D&D).

**Sous-tâches Haiku** : vérifier que chaque identifiant Wikidata répond et porte bien le nom latin de la ligne.

**Critères d'acceptation**
- [x] Les treize biomes ont leur tableau ; `glacier` et `marine` peuvent être courts, et le disent.
- [x] Chaque ligne a tous ses champs ; chaque identifiant Wikidata est vérifié.
- [x] L'auteur a relu la liste. (Plantes magiques : choix fait le 9 décembre, les 12 propositions deviennent la table des propriétés altérées, V4-99.)

**Dépend de.** Rien (l'auteur a choisi la liste rédigée, 9 décembre).

**Ce qui a été fait.** 9 décembre 2026, PR 265 : `docs/nature/flore.md`, 200 plantes sauvages, 37 cultivées, 12 plantes magiques proposées ; 234 noms latins vérifiés sur Wikidata par la propriété « nom scientifique du taxon » ; 14 sosies toxiques ou confondus. Écart : `glacier` n'a aucune plante médicinale (4 espèces, voulu). Liste relue et validée par l'auteur le 9 décembre 2026 ; les douze propriétés magiques sont devenues la table des plantes altérées (V4-99).

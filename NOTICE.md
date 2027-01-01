# NOTICE

Ce projet utilise du contenu du System Reference Document (SRD) de Wizards
of the Coast LLC, sous licence Creative Commons Attribution 4.0
International (CC-BY-4.0). La licence est irrévocable : une fois publié
sous CC-BY-4.0, le contenu reste disponible à ces conditions.

## SRD 5.1

> This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

## SRD 5.2.1

> This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

## Wikidata

Les identifiants et les noms latins des plantes de `data/nature/flore.json` viennent de Wikidata (https://www.wikidata.org), dont les données sont sous CC0 1.0 (domaine public). Les signes, les usages, les biomes et les périodes sont écrits pour le jeu.

## Azgaar's Fantasy Map Generator

`src/core/worldgen/azgaar/` lit le format d'export JSON d'Azgaar's Fantasy Map Generator (https://github.com/Azgaar/Fantasy-Map-Generator), logiciel sous licence MIT, © 2017-2024 Max Haniyeu (Azgaar). Le noyau n'en reprend aucune ligne : seul son format de fichier est lu.

`public/azgaar/` contient une copie de ce logiciel, allégée et modifiée par `scripts/azgaar/copier.ts` (mesure d'audience, icônes et écrans d'édition retirés, `pont.js` ajouté) ; sa licence est jointe dans `LICENSE.txt` (ADR 0191). Les cartes importées appartiennent à la personne qui les a générées.

## TownGeneratorOS (Medieval Fantasy City Generator)

`src/core/worldgen/ville/` est un portage en TypeScript de TownGeneratorOS de Oleg Dolya (watabou), https://github.com/watabou/TownGeneratorOS, logiciel sous licence GNU GPL-3.0. Les fichiers portés gardent cet en-tête et cette licence ; CreaDonjon est un outil personnel qui n'est pas distribué, ce que la GPL permet (ADR 0132, amendement du 6 décembre 2026).

## Drugs and Addiction (GameMastery Guide)

La règle de la dépendance (`src/core/rules/dependance.ts`, V4-218) reprend des mécaniques de *Drugs and Addiction*, contenu de jeu ouvert du *Pathfinder Roleplaying Game GameMastery Guide*, sous Open Game License 1.0a. **Contenu de jeu ouvert** dans ce projet : les trois degrés de dépendance, le DD qui monte à chaque prise rapprochée et baisse chaque jour sans prise, la suite de réussites qui guérit et la rechute. Le texte de la licence et les avis de droit d'auteur sont dans `docs/licences/OGL-1.0a.md`. Aucun texte ni nom propre n'est repris.

## La base installée avec l'app

L'installateur (V5-66, ADR 0232) emporte des programmes libres, non modifiés : PostgreSQL 17 (licence PostgreSQL) dans la construction d'EnterpriseDB, avec ses bibliothèques (ICU, OpenSSL, libxml2, gettext et libiconv sous LGPL, zlib, LZ4, Zstandard), pgvector (licence PostgreSQL) et PostgREST (MIT), ainsi que les bibliothèques C redistribuables de Microsoft. Leurs licences sont dans le paquet, dossier `resources/base/licences`.

## Rappels

- Aucune autre attribution à Wizards of the Coast que celle prescrite ci-dessus.
- « Dungeons & Dragons » et « D&D » ne sont pas utilisés comme nom de produit ni pour suggérer un aval ou une affiliation.
- `data/srd/traductions-fr.json` porte les traductions françaises des fiches officielles : le texte des SRD français ci-dessus, et quelques textes d'ambiance écrits pour ce projet (marqués `invented_lore`, hors SRD).
- Le contenu importé est strictement celui du SRD (voir `scripts/ingest-srd.ts`) : aucun élément propre à un univers de campagne officiel (créatures et décors sous marque) n'est inclus.

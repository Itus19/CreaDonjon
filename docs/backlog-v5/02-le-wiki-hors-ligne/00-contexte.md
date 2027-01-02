# Backlog V5 — 2. Le wiki de la table hors ligne

L'auteur prépare rarement sans Internet mais veut en avoir l'option : modifier le wiki de la table hors ligne, puis comparer au retour avec ce que les joueurs ont modifié en ligne, bloc par bloc, et arbitrer les vrais conflits (ADR 0141). C'est le chantier le plus coûteux du plan local ; il vient en dernier. La conception est faite (V5-6) : `specs/wiki-hors-ligne.md` et l'ADR 0243 sont la ligne directrice des tickets V5-86 à 96.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- Un conflit ne se règle jamais seul contre un joueur ; la version écartée reste dans l'historique.
- Le retour passe par les services existants (`canEditEntity`, Zod, version attendue).
- Séances, combats et jets de la table restent en ligne seulement ; les fiches des personnages joueurs sont en lecture seule sur la machine.
- La table fait foi, le repère décide (pas les dates), et le retour n'élargit jamais une visibilité de lui-même (invariants W1 à W10 de la spécification).
- Aucune migration ; aucune requête ne lit les deux bases.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V5-6](06-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☑ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets |
| [V5-86](86-le-noyau-de-comparaison.md) | ☐ | Opus | sans | Le noyau de comparaison : ce qui monte, ce qui descend, ce qui demande |
| [V5-87](87-la-liste-le-registre-les-comptes-temoins.md) | ☐ | Opus | sans | Ce qui s'emporte est écrit noir sur blanc : la liste des tables, le registre, les comptes témoins |
| [V5-88](88-emporter-un-monde-sur-la-machine.md) | ☐ | Opus | sans | Emporter le monde de sa table sur la machine |
| [V5-89](89-le-monde-emporte-s-ouvre-et-se-modifie.md) | ☐ | Sonnet | sans | Sur la machine, le monde emporté s'ouvre, se modifie, et dit ce qui attend |
| [V5-90](90-le-retour-comparer-sans-rien-ecrire.md) | ☐ | Opus | sans | Le retour, d'abord : comparer avec la table sans rien écrire |
| [V5-91](91-le-retour-ecrire-sans-rien-perdre.md) | ☐ | Opus | sans | Le retour, ensuite : écrire par les services, ne rien perdre, réaligner la machine |
| [V5-92](92-l-ecran-du-retour.md) | ☐ | Sonnet | sans | L'écran du retour : un résumé, puis chaque conflit côte à côte |
| [V5-93](93-cartes-images-et-relations-traversent.md) | ☐ | Opus | sans | Cartes, épingles, images et relations traversent aussi |
| [V5-94](94-reglages-du-monde-modeles-et-stations.md) | ☐ | Sonnet | sans | Réglages du monde, modèles de fiche et stations de radio reviennent aussi |
| [V5-95](95-essai-de-bout-en-bout.md) | ☐ | Opus | sans | Essayer le voyage entier, coupures comprises |
| [V5-96](96-a-verifier-par-l-auteur.md) | ☐ | Sonnet | sans | À vérifier par l'auteur : préparer hors ligne sur la Surface, puis revenir |

## L'ordre

V5-86 et V5-87 ensemble ; puis V5-88 et V5-89 (lire et écrire hors ligne) ; puis V5-90, V5-91 et V5-92 (le retour) ; puis V5-93 et V5-94 ; V5-95 prouve le tout ; V5-96 est l'essai de l'auteur, en fin de backlog.

# 0236 — Les règles officielles du poste dans un seul fichier, posées d'un bloc

**Date :** 2027-01-01
**Statut :** acceptée (V5-71). Complète l'ADR 0232.

## Contexte

La base du poste naît vide. L'import du SRD (`ingest-srd.ts`) est un script de développement de 3 000 lignes, suivi de quatre autres.

## Options

- **Livrer les scripts et leurs données**, et les jouer sur chaque machine : plus lent, et un outil de développement chez la personne.
- **Livrer une base déjà remplie** : rapide la première fois, mais inutile quand les règles changent sous des parties existantes.
- **Livrer le résultat de l'import**, tiré d'une base neuve à la construction.

## Décision

Le résultat, dans un fichier : une ligne par fiche, bloc, traduction ou renvoi, désignés par leur clé, jamais par un identifiant. Son empreinte est gardée en base (`poste.regles`) ; si elle diffère de celle du fichier livré, tout est reposé en une transaction.

- **Une fiche garde son identifiant** quand elle change, car des révisions d'entités la citent. Celles qui sont citées restent même si le SRD les retire.
- **Les deux rulesets officiels ont les identifiants de la base en ligne** : une partie descendue de là-bas retrouvera ses règles (V5-73, V5-74).
- **Le verrou des règles officielles** (règle 18) se lève le temps de la transaction, comme pour l'import (`app.allow_official_writes`). Aucune autre écriture ne le fait.

## Conséquences

- Coupée au milieu, la pose ne laisse rien : la base garde ses règles d'avant, et recommence à l'ouverture suivante.
- Une colonne ajoutée par une migration suit sans retouche.
- Le fichier se tire d'une base montée sur la machine qui construit : aucune clé, aucune lecture en ligne.

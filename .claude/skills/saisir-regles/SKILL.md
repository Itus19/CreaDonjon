---
name: saisir-regles
description: Saisir ou compléter des fiches de règles CreaDonjon (sous-classes, dons, historiques, espèces, monstres, objets) à la demande de l'auteur, y compris d'après un contenu qu'il fournit. À charger avant toute saisie de règle.
---

# Saisir des règles

Déplacé de `CLAUDE.md` le 5 décembre 2026 (V3.2-152) : ne sert que lors d'une saisie.

Tu peux créer, structurer et compléter des fiches de règles — sous-classes, dons, historiques, espèces, monstres, objets — à la demande de l'auteur, y compris à partir de contenu qu'il te fournit.

Deux points de méthode, purement architecturaux :

**Le contenu de règles est de la donnée, pas du code.** Il va en base, ou dans un fichier de `data/personnel/` (ignoré par Git) destiné à être importé. Jamais dans une migration, un script de seed ou un fichier suivi par Git — au même titre qu'on ne commiterait pas le contenu d'un wiki.

**Structure la mécanique, et mets le texte entier.** Les valeurs, formules, propriétés et effets vont dans les blocs typés. Le texte complet de la règle va dans le bloc `description` : décision de l'auteur du 9 décembre 2026 (`specs/ruleset-personnel.md` §1.0), la table lit les fiches livres fermés. Il va **en base**, jamais dans Git.

**Pour un lot** (plusieurs fiches d'un livre) : écris un fichier JSON dans `data/personnel/` (ou dans le dossier du projet `regles-personnelles/`), au format de `data/srd/srd-2024.json` (familles `Feats`, `Spells`, `Monsters`, `Magic-Items`, `Subclasses`, `Backgrounds`, `Species` et `Traits` — les traits d'une espèce sont des fiches à part qu'elle référence —, `Substances` et `Dependence` pour les drogues, V4-218, entrées à `index`, `name`, `name_en`, `source`), puis lance `scripts/importer-regles-personnelles.ts --ruleset=<id> --dossier=<chemin>` : simulation d'abord, `--write` ensuite. Le script refuse les doublons du SRD et des fiches maison, et liste les fiches incomplètes.

**Pour un jeu de règles entier** (V5-23 : compétences, dons, origines d'un jeu sans classes) : un seul fichier au format d'export de l'app, `{ name, baseSystem, entries, retire, patches }`, que l'auteur importe lui-même depuis Règles actives, « Créer un nouveau ruleset personnel ». `entries` porte les fiches (`entry_key`, `name`, `entry_type`, `blocks`), `retire` les clés héritées dont le jeu ne veut plus (les classes), `patches` les blocs hérités à retoucher (`{ entry_key, block_type, patch }`, les dons d'une espèce). Les types `skill`, `gift`, `origin` et `language` ne passent que par là : la table `ruleset_entries` ne les connaît pas.

Une fiche créée ainsi appartient à un ruleset `personal_reference`, jamais à une base officielle (règle absolue 18).

**À lire selon la fiche**, par section : `specs/ruleset-personnel.md` (le cadre), `specs/regles-blocs.md` (blocs typés, primitives), `specs/regles-couche.md` (renvois, surcharge), `docs/etude-regles-jouables.md` (rendre la règle jouable par le moteur).

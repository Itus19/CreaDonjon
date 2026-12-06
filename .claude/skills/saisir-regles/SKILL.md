---
name: saisir-regles
description: Saisir ou compléter des fiches de règles CreaDonjon (sous-classes, dons, historiques, espèces, monstres, objets) à la demande de l'auteur, y compris d'après un contenu qu'il fournit. À charger avant toute saisie de règle.
---

# Saisir des règles

Déplacé de `CLAUDE.md` le 5 décembre 2026 (V3.2-152) : ne sert que lors d'une saisie.

Tu peux créer, structurer et compléter des fiches de règles — sous-classes, dons, historiques, espèces, monstres, objets — à la demande de l'auteur, y compris à partir de contenu qu'il te fournit.

Deux points de méthode, purement architecturaux :

**Le contenu de règles est de la donnée, pas du code.** Il va en base, ou dans un fichier de `data/personnel/` (ignoré par Git) destiné à être importé. Jamais dans une migration, un script de seed ou un fichier suivi par Git — au même titre qu'on ne commiterait pas le contenu d'un wiki.

**Structure la mécanique, référence la prose.** Les valeurs, formules, propriétés et effets vont dans les blocs typés. Pour les longues descriptions d'ambiance, préfère une référence de page (« MdJ 2024, p. 178 ») : c'est plus rapide à saisir, plus léger en base, et l'auteur a les livres à portée de main.

Une fiche créée ainsi appartient à un ruleset `personal_reference`, jamais à une base officielle (règle absolue 18).

**À lire selon la fiche**, par section : `specs/ruleset-personnel.md` (le cadre), `specs/regles-blocs.md` (blocs typés, primitives), `specs/regles-couche.md` (renvois, surcharge), `docs/etude-regles-jouables.md` (rendre la règle jouable par le moteur).

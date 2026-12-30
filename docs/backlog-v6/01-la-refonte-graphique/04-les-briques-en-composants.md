# ☐ V6-4 — Les briques en composants : bouton, panneau, titre de page, champ, puce, à variantes fermées · `L` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Objectif.** La charte décrit des recettes de classes que chacun recopie. Une fois le ticket fait, les briques sont des composants (`Button`, `Panel`, `PageTitle`, `Field`, `Chip`) et une règle ESLint signale les classes écrites à la main ; changer une brique change toute l'app.

**À faire.**
- Écrire les composants d'après V6-3, dans `components/shared/`.
- Ajouter la règle ESLint en avertissement, avec un compteur qui ne doit pas monter.
- Convertir les 41 `<select>` et les 24 cases natives vers `Dropdown` et `Checkbox`.
- Mettre à jour les planches 2 à 4 du catalogue.

**Critères d'acceptation**
- [ ] Les composants ont leurs tests de rendu et leurs états (repos, survol, focus, désactivé).
- [ ] Plus aucun `<select>` ni case native dans `app/` et `components/`.
- [ ] Le compteur de classes en dur est posé et suivi.

**Dépend de.** V6-3.

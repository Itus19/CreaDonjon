# ☑ V5-49 — Montrer les fiches du ruleset à l'auteur, famille par famille · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Règle de l'auteur du 9 décembre : pour chaque famille de fiches, des esquisses avec un exemple simple et un exemple complexe. Une fois le ticket fait, la fiche d'une compétence, d'un don, d'une origine, d'une recette et d'une prière sont choisies.

**À faire.**
- Une planche d'esquisses par famille, dans le tableau soigné quand il convient.
- Reporter les choix dans la spec et dans V5-23.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'auteur a choisi pour les cinq familles : choix pris par défaut (consigne du 27 décembre 2026), à corriger après coup s'il en veut un autre.

**Dépend de.** rien.

**Ce qui a été fait** (2 janvier 2027).
- Forme : les puces et le tableau soigné, déjà choisis pour les sorts, les espèces et les objets. Le détail par famille est dans `specs/regles-sans-classes.md` §9.1.
- En préparant les exemples, un trou est apparu : la page d'une compétence, d'un don, d'une origine ou d'un gabarit n'affichait que son titre et sa description. Le ticket a donc codé les fiches, pas seulement leurs esquisses : `FicheSansClasse`, `fichesSansClasseFr`, et `clesCitees` pour nommer et ouvrir ce qu'une fiche cite (une lecture de noms par page de ces familles, `QUOTAS`).
- Une recette dit aussi ce qu'elle demande et qui l'a trouvée.
- Les textes d'un gabarit montraient les noms techniques de leurs nombres (« {souffle} ») : ils se lisent en mots.
- La fiche d'un gabarit dit la faiblesse et le repaire des créatures qui le portent : elle reste au MJ, absente de la liste et de la page de la table, comme un monstre encore caché (V5-62).
- Essayé sur les 243 fiches de l'auteur, et regardé sur ordinateur et téléphone. Pas vu dans l'application connectée.

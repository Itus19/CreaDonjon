# ☐ V5-91 — Le retour, ensuite : écrire par les services, ne rien perdre, réaligner la machine · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois les choix faits, ce qui monte doit passer par les mêmes contrôles qu'une modification faite à la main, la version écartée doit rester dans l'historique, et la machine doit finir copie exacte de la table. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0242, `specs/wiki-hors-ligne.md`.

**À faire.**
- Le pas 4 (table) : montées et choix appliqués par `createEntity`, `updateEntity`, `deleteEntity`, `restoreDeletedEntity`, `createBlockWithData`, `saveEntityBlocks`, `deleteBlock`, avec la version attendue lue au pas 2 (W4). La table relit ses lignes : elle ne croit pas le plan sur parole (§8).
- `createEntity` accepte un identifiant fourni (uuid validé, refusé s'il existe) ; le numéro de page est donné par la table (§5.2).
- Un `PT409` redevient un conflit rendu à l'écran, les autres unités s'écrivent (W5). Un refus de Zod ou de `canEditEntity` est rendu tel quel.
- `inscrireLaVersionEcartee` (`src/server/services/entityHistory.ts`) : une révision `import` dont l'instantané porte le bloc tel qu'il était sur la machine (W6, §6.2). Sans elle, l'unité n'est pas réglée.
- « Garder les deux » : bloc neuf sous celui de la table, visibilité la plus fermée ; pas proposé pour un type de bloc unique par fiche (citer la liste du code). Bloc supprimé en ligne gardé : identifiant neuf (§5.3).
- Le pas 5 (machine) : réaligner d'un seul tenant, mettre le registre à jour, effacer le retour en cours. Une révision par fiche touchée en ligne (§4.7).
- Périmètre : fiches et blocs. Cartes, images, relations : V5-93.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Une montée sur une version périmée n'écrase rien et revient en conflit (test d'intégration).
- [ ] La version écartée se relit et se rétablit par l'écran d'historique en ligne.
- [ ] Un bloc `gm` monte `gm` ; « garder les deux » entre `gm` et `players` donne `gm`.
- [ ] Après le pas 5, une nouvelle comparaison ne rend rien à faire.
- [ ] Coupé entre les pas 4 et 5, le retour suivant ne rend que des convergences.
- [ ] Aucun fichier du retour n'importe le client service-role (test de structure).

**Dépend de.** V5-90.

**Ce qui a été fait** (à remplir à la clôture).

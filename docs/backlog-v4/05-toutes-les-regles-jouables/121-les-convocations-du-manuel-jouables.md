# ☐ V4-121 — Les convocations du Manuel jouables : huit sorts, huit esprits, leurs variantes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. La variante de la table (« DnD 2024 », `personal_reference`) a huit sorts de convocation du Manuel et les huit esprits qu'ils appellent. Ces fiches sont importées par V4-53, mais seulement en texte : les esprits n'ont pas de bloc `stat_block`, et les sorts n'ont pas d'effet `summon`. Une fois le ticket fait, chaque sort convoque son esprit avec un profil qui suit le niveau (`profile_formulas`), et sa fiche montre la carte de V4-117.

**À faire.**
- **Lire d'abord** : `specs/regles-blocs.md` §5 (« La créature convoquée »), le skill `saisir-regles` (le contenu de règles reste en base, jamais dans Git), `scripts/importer-regles-personnelles.ts`.
- **Les esprits en `stat_block`** : la CA, les PV, le nombre d'attaques, le bonus d'attaque et le DD en formules, lus dans le `custom_table` déjà en base. Le travail passe par un script idempotent qui lit et écrit la base, sans aucune donnée dans le dépôt.
- **Les variantes** (air, terre, eau, feu ; bête de l'air, de terre ou de l'eau…) : un choix contraint au lancer, qui change la vitesse, les résistances, le type de dégâts et des traits. On en fait une brique commune du profil, `stat_block.variants`, et pas un champ propre à une fiche (règle des trois : huit esprits sur huit en ont). Le choix d'affichage dans la carte demande des **esquisses d'abord**.
- **Les sorts** : une activation `summon` vers leur esprit, avec la concentration et la durée.
- Tests du noyau sur des règles du SRD seulement : le profil à variantes se teste sur une fiche d'exemple écrite dans le test.

**Critères d'acceptation**
- [ ] Les huit sorts convoquent leur esprit à la table, avec la CA et les PV du niveau d'emplacement et de la variante choisie.
- [ ] La carte du sort montre le sélecteur de variante retenu par l'auteur.
- [ ] Aucune donnée du Manuel n'entre dans le dépôt.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-117.

**Ce qui a été fait** (à remplir à la clôture).

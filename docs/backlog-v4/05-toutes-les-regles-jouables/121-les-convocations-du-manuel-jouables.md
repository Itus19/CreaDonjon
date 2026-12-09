# ☑ V4-121 — Les convocations du Manuel jouables : huit sorts, huit esprits, leurs variantes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. La variante de la table (« DnD 2024 », `personal_reference`) a huit sorts de convocation du Manuel et les huit esprits qu'ils appellent. Ces fiches sont importées par V4-53, mais seulement en texte : les esprits n'ont pas de bloc `stat_block`, et les sorts n'ont pas d'effet `summon`. Une fois le ticket fait, chaque sort convoque son esprit avec un profil qui suit le niveau (`profile_formulas`), et sa fiche montre la carte de V4-117.

**À faire.**
- **Lire d'abord** : `specs/regles-blocs.md` §5 (« La créature convoquée »), le skill `saisir-regles` (le contenu de règles reste en base, jamais dans Git), `scripts/importer-regles-personnelles.ts`.
- **Les esprits en `stat_block`** : la CA, les PV, le nombre d'attaques, le bonus d'attaque et le DD en formules, lus dans le `custom_table` déjà en base. Le travail passe par un script idempotent qui lit et écrit la base, sans aucune donnée dans le dépôt.
- **Les variantes** (air, terre, eau, feu ; bête de l'air, de terre ou de l'eau…) : un choix contraint au lancer, qui change la vitesse, les résistances, le type de dégâts et des traits. On en fait une brique commune du profil, `stat_block.variants`, et pas un champ propre à une fiche (règle des trois : huit esprits sur huit en ont). Le choix d'affichage dans la carte demande des **esquisses d'abord**.
- **Les sorts** : une activation `summon` vers leur esprit, avec la concentration et la durée.
- Tests du noyau sur des règles du SRD seulement : le profil à variantes se teste sur une fiche d'exemple écrite dans le test.

**Critères d'acceptation**
- [x] Les huit sorts convoquent leur esprit à la table, avec la CA et les PV du niveau d'emplacement et de la variante choisie.
- [x] La carte du sort montre le sélecteur de variante retenu par l'auteur.
- [x] Aucune donnée du Manuel n'entre dans le dépôt.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-117.

**Ce qui a été fait** (9 décembre 2026).
- **Brique commune** : `profile_formulas.variants` (`zCreatureVariant` : CA et PV propres, déplacements, résistances, immunités, type de dégâts, traits et actions propres). Noyau : `varianteDuProfil`, `entreesDeLaVariante`, `creatureProfile(…, variante)`, `attaquesDuConvoque(…, variante)` ; l'effet `summon` porte `variant`, que la table pose dans le nom et le profil de la créature (`combatForms.ts`) et que le solo lit dans la phrase (`convocationsDeLActivation`, la forme nommée, sinon la première, annoncée).
- **Carte du sort** : la rangée « Variante » au-dessus de l'emplacement (esquisse A de l'auteur) ; CA, PV, vitesse, résistances, immunités, type de dégâts et actions suivent la forme choisie.
- **Les esprits du Manuel** : `espritDuTexte` (noyau, testé sur une fiche d'exemple écrite dans le test) lit le tableau de champs des fiches en texte (« 11 + niveau du sort », « 50 + 10 par niveau de sort au-delà du 4e », « (terre) »…) ; `scripts/convertir-esprits-convoques.ts` (idempotent, à blanc par défaut, sans texte de règle dans sa sortie) a écrit en base, dans « DnD 2024 », le `stat_block` des huit esprits, les dés de leurs attaques, et l'activation de leurs huit sorts (une variante d'activation par forme, la concentration et la durée de la fiche). Relancé : aucun changement.
- **Limites** : l'humeur de l'esprit féerique (dans le texte de son action bonus) n'est pas lue comme une variante ; les traits à sauvegarde et les soins des esprits restent du texte, comme le Souffle de V4-123.

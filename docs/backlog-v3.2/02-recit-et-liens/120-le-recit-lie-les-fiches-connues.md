# ☑ V3.2-120 — Le récit lie les fiches connues · `M` · sans modèle IA — **fait le 29 novembre**

Thème : [02-recit-et-liens](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

*Modèle conseillé : Opus (noyau et câblage courts, mieux faits d'un trait avec le contexte de l'ADR 0129).*

**Ce qu'il faut faire.**
- `src/core/linker/recit.ts`, pur, tests d'abord : `lierRecit(texte, index)` rend des morceaux (texte nu, ou texte et `slug`). S'appuie sur `detectEntityReferences` ; ajoute la forme sans article d'un nom, écarte un passage sans majuscule, écarte un passage ambigu, ne lie que la première mention d'une fiche par paragraphe.
- `buildWikiColumn` porte les alias de chaque fiche (une requête groupée de plus, à l'ouverture de l'écran).
- La page solo passe l'index (id, nom, alias, slug) à `SoloScreen`, qui le donne au `Fil`. Le fil calcule les liens une fois par texte (`useMemo`) ; un lien est un `Link` sans préchargement, `text-link-entity`.
- Le nom sous la bulle d'un PNJ se lie si son `npcId` est dans l'index.
- Planche du catalogue (section « Fil ») et ligne « Coût » de `docs/QUOTAS.md` si elle change.

**Critères d'acceptation**
- [x] Un nom découvert cité par le récit devient un lien vers sa fiche ; un nom non découvert reste du texte.
- [x] « du Fanal » se lie à « Le Fanal » ; « une halte » ne se lie pas à « La Halte ».
- [x] Deux fiches de même nom : aucun lien. Deux mentions dans un paragraphe : un seul lien.
- [x] Aucune lecture de plus par tour ni par sondage du fil.

*Fait le 29 novembre.* `lierRecit` (`src/core/linker/recit.ts`, 13 tests) ; `buildWikiColumn` porte les alias (lus avec les extraits, même vague) ; la page solo passe l'index à `SoloScreen`, qui le tient stable entre deux sondages ; le `Fil` lie la narration et le nom sous la bulle d'un PNJ connu. Une précision par rapport à l'ADR : un article écrit en minuscule fait encore partie du nom (« à la Halte » lie « la Halte », le détecteur ignore la casse) ; ce qui reste du texte, c'est un passage tout en minuscules (« une halte »). À vérifier en jouant : la justesse des liens sur de vrais récits.

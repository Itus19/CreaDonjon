# ☑ V3.2-37 — L'archétype de vie sur la fiche, déduit du métier · `S` · sans modèle IA — **fait le 29 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Sonnet**, une fois V3.2-29 fait.

- L'archétype visuel actuel (`src/core/psyche/archetype.ts`, deux pôles dominants) est **remplacé** par l'archétype de vie, à la même place et avec la même structure (nom, couleur de jeton) (décision 3).
- Champ `routine` du bloc `personality` ; proposé depuis le métier, corrigeable à la main ; sans métier lisible : « reste sur place ».

**Critères d'acceptation**
- [x] Une fiche « aubergiste » montre « Personnel de lieu » ; le changer à la main est gardé (`lifeArchetype.test.ts` ; à revoir dans l'app).
- [x] Planche du catalogue à jour (`Fiche.dc.html`, section « Archétype de vie » ; le canevas publié est à republier).

**Réalisé** : `src/core/worldgen/lifeArchetype.ts` lit le métier dans l'infobox (entrée « Métier », « Profession », « Occupation », « Emploi », « Fonction », « Rôle ») et le range dans un archétype par racines de mots, du plus précis au plus vague (« marchand ambulant » avant « marchand »), féminin compris. Le champ `routine` du bloc `personality` (clé d'archétype, `null` = déduit) l'emporte. Sous le radar, le jeton prend la couleur de la famille de vie (sept jetons `--vie-*` dans les quatre thèmes) ; une liste juste dessous propose « Déduit du métier : … » et les seize archétypes. `src/core/psyche/archetype.ts` disparaît. Le vivier des intrigues lit `routine` quand aucun autre archétype n'est connu, et un notable d'intrigue qui devient une page garde son archétype dans ce champ.

**Écarts** : la vue publique du bloc n'a plus de jeton : l'archétype dit où trouver la personne et peut trahir une façade (« Malfrat » sous un aubergiste), le joueur l'apprend en observant (règle absolue 5). La présence calculée (V3.2-31) ne lit pas encore `routine` pour un PNJ du wiki : un PNJ `works_at` suit toujours l'archétype du rôle qu'il remplace ; la teinte de la routine par les pôles reste neutre jusqu'à V3.2-40.

# ☑ V3.2-110 — La banque des gabarits de départ · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Une vingtaine de gabarits, écrits en données, qui couvrent les motifs : complot contre le pouvoir, dette impayée, héritage contesté, rivalité de guildes, vengeance d'un vieux grief, chantage, culte clandestin, disparition, contrebande, amour interdit, trahison d'un associé…
- Chaque gabarit a trois à cinq étapes, des indices pour chaque étape, et au moins une issue où le personnage peut intervenir.
- Ce sont des données de jeu, pas du contenu de règles : elles vivent dans le code, comme les archétypes de routine (`src/core/worldgen/archetypes.ts`) : tranché par l'ADR 0127.

**Critères d'acceptation**
- [x] Chaque gabarit passe le schéma de V3.2-108.
- [x] Sur le monde de test (`mondeEssai`), au moins dix gabarits trouvent une distribution.

**Fait (28 novembre).** Vingt gabarits dans `src/core/intrigues/gabarits.ts`, qui couvrent les treize motifs ; un vivier de test, Hornver avec vingt-trois habitants (`vivierEssai.ts`), où dix-neuf gabarits trouvent preneur. Tests dans `gabarits.test.ts`.

**Dépend de.** V3.2-108.

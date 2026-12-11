# ☐ V4-143 — Les murs, les zones en ligne et le silence · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** V4-108 a fait les zones qui durent rondes et carrées (Esprits gardiens, Toile d'araignée, Ténèbres). Restent les zones en ligne et les murs : Mur de feu (une face brûle, l'autre non), Mur de force, Mur de pierre, qui bloquent le passage ou la vue. Et le silence d'une zone (Silence) est déclaré (`scene.silence`) mais rien ne l'applique : on y lance pourtant un sort à composante verbale.

**À faire.**
- **Lire d'abord** : ADR 0162, `src/core/rules/zones.ts`, `docs/briques-de-regles.md` (D5, D6), `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord.** Une zone en ligne qui dure : un segment (deux points, ou un point et une direction posés par l'objet du sort), son épaisseur, la face qui agit. Un mur qui bloque : le pas qui le traverse est refusé (ou signalé au MJ), la ligne de vue qui le traverse ne voit pas (`canSee`).
- **Silence** : dans une zone silencieuse, un sort à composante verbale est refusé (`composantes.ts`), la créature est Assourdie tant qu'elle y est (selon le texte du SRD).
- **Écran** : poser une ligne sur le plan (deux points), esquisses d'abord.

**Critères d'acceptation**
- [ ] Mur de feu blesse qui le traverse ou finit son tour à moins de 3 m de sa face brûlante, pas de l'autre côté.
- [ ] Un mur opaque bloque la vue ; un mur de force bloque le passage.
- [ ] Silence refuse un sort à composante verbale lancé depuis la zone.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-108 (zones qui durent), V4-107 (objet de sort).

**Ce qui a été fait** (à remplir à la clôture).

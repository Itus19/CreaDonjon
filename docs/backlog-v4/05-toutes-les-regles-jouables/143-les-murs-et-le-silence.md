# ☑ V4-143 — Les murs, les zones en ligne et le silence · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** V4-108 a fait les zones qui durent rondes et carrées (Esprits gardiens, Toile d'araignée, Ténèbres). Restent les zones en ligne et les murs : Mur de feu (une face brûle, l'autre non), Mur de force, Mur de pierre, qui bloquent le passage ou la vue. Et le silence d'une zone (Silence) est déclaré (`scene.silence`) mais rien ne l'applique : on y lance pourtant un sort à composante verbale.

**À faire.**
- **Lire d'abord** : ADR 0162, `src/core/rules/zones.ts`, `docs/briques-de-regles.md` (D5, D6), `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord.** Une zone en ligne qui dure : un segment (deux points, ou un point et une direction posés par l'objet du sort), son épaisseur, la face qui agit. Un mur qui bloque : le pas qui le traverse est refusé (ou signalé au MJ), la ligne de vue qui le traverse ne voit pas (`canSee`).
- **Silence** : dans une zone silencieuse, un sort à composante verbale est refusé (`composantes.ts`), la créature est Assourdie tant qu'elle y est (selon le texte du SRD).
- **Écran** : poser une ligne sur le plan (deux points), esquisses d'abord.

**Critères d'acceptation**
- [x] Mur de feu blesse qui le traverse ou finit son tour à moins de 3 m de sa face brûlante, pas de l'autre côté.
- [x] Un mur opaque bloque la vue ; un mur de force bloque le passage.
- [x] Silence refuse un sort à composante verbale lancé depuis la zone.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-108 (zones qui durent), V4-107 (objet de sort).

**Ce qui a été fait** (13 décembre 2026, ADR 0172, sans migration).
- **Noyau** (`src/core/rules/zones.ts`, tests `mursEtSilence.test.ts`) : la brique `wall` de la zone qui dure (ligne ou anneau, `blocks_movement`, `blocks_sight`, `active_side`, `side_reach`), le coup `where` (dans le mur, ou près du côté actif) ; `dansLeMur`, `presDuCoteActif`, `traverseLeMur`, `murQuiBloqueLePas`, `murEntre`, `murPoseParDeuxPoints`, `coteOppose` ; la vue coupée par un mur opaque (`canSee`) ; `etatsDeLaScene` (Silence : Assourdi et `silenced`).
- **Fiches jouables** : Mur de feu (droit ou anneau, 5d8 + 1d8 par niveau), Mur de force (surface ou globe), Mur de pierre, Silence.
- **Table** : abri total derrière un Mur de force ou de pierre (`murEntreLesLignes`, jet ciblé) ; un pas qui traverse un mur qui bloque est signalé au journal ; `castSpell` refuse un sort à composante verbale depuis une zone de Silence (`silenceAuLancer.ts`), sauf Sort subtil, à la table comme en solo.
- **Écran** (esquisse A de l'auteur) : le plan peint le mur et la bande de son côté actif ; « Poser : Mur de feu » puis deux touches (début et fin, ou centre et bord d'un anneau ; longueur bornée à celle du sort), « ⇄ Côté brûlant » le retourne. Route `POST …/combats/[combatId]/wall` (`poserUnMur.ts`) : le MJ pose tous les murs, une joueuse ceux de son personnage.
- **Tests contre la base** (`mursEtSilence.integration.test.ts`) : le gobelin qui finit son tour du côté brûlant est brûlé, pas le mercenaire de l'autre côté ; la pose par deux touches ; l'abri total ; le Silence.
- **Reste** (V4-179) : le solo (placer le mur sans plan, esquisse C), les dégâts quand le mur apparaît, refuser (et non signaler) le pas d'une joueuse à travers un mur, briser un mur (glace, pierre), les autres murs du SRD (Mur de glace, d'épines, de vent, prismatique, Barrière de lames), le tonnerre sous Silence, et les sorts de monstre et de PNJ lancés depuis un Silence.

# ☑ V3.2-122 — Noyau : le plan d'un espace, tiré à graine fixe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `src/core/worldgen/spacePlan.ts` : `drawSpacePlan(gabarit, pièce, agrégats, graine)` rend les dimensions, les sorties sur les bords (vers les autres pièces du lieu ou dehors) et le mobilier (position, emprise, repère, bloque la vue, abri).
- Le champ facultatif `features` du bloc `rooms` (liste de repères que la pièce doit contenir, sans changer `__v`) : le tirage les pose d'abord. Un repère sans place possible est signalé, jamais ignoré en silence.
- La graine : `deriveSeed(graine de partie, lieu, pièce)`.
- Tests d'abord.

**Critères d'acceptation**
- [x] Le même appel rend toujours le même plan ; deux pièces différentes rendent deux plans différents.
- [x] Les repères de `features` sont tous posés, sans chevauchement, et chaque sortie reste accessible.
- [x] Aucune dimension ne dépasse 40 m.

**Fait (5 décembre).** `src/core/worldgen/spacePlan.ts` (`drawSpacePlan`), tests dans `spacePlan.test.ts`. Le tirage compte en demi-mètres entiers ; devant chaque sortie, un passage de 1,5 m reste libre, et un meuble n'est posé que si toutes les sorties restent reliées (parcours en largeur sur des cases de 0,5 m). Un repère demandé que le gabarit ne connaît pas devient un objet d'un mètre, sans abri ni masque. Un repère demandé, ou un meuble obligatoire, sans place va dans `unplaced`. Champ `features` ajouté au bloc `rooms`. Rien n'est encore branché : le service viendra avec V3.2-125.

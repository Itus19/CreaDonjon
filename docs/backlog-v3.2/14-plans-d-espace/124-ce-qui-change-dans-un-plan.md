# ☑ V3.2-124 — Ce qui change dans un plan est mémorisé · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le bloc `space_plan`, réservé au MJ (visibilité imposée côté serveur, comme `regime`), sur la page du lieu : par identifiant de pièce, les retouches (meuble déplacé, retiré, brisé ; objet posé avec sa position).
- Le plan affiché = le tirage + les retouches, recalculé à chaque lecture (règle 16).
- `docs/SCHEMA.md` décrit le bloc.

**Critères d'acceptation**
- [x] Un objet posé dans une pièce s'y retrouve à la visite suivante, à la même place.
- [x] Le bloc n'est jamais envoyé à un lecteur joueur.

**Fait (5 décembre).** `src/core/worldgen/spacePlanEdits.ts` : le schéma du bloc (retouches `move`, `remove`, `break`, `add`, rangées par espace, `@lieu` pour l'espace principal), `applyPlanEdits` (dans l'ordre ; une retouche qui vise un meuble absent ou sortirait de la pièce revient dans `ignored`), `withEdit`, `editsForSpace`. Un meuble brisé reste au sol sans abri ni masque. Le bloc est dans `GM_ONLY_BLOCK_TYPES` (visibilité MJ imposée par le serveur, comme `regime`), hors palette, lu sans édition sur la fiche du MJ. Aucune migration. Personne n'écrit encore de retouche : les actions de scène viennent avec V3.2-125 et 126.

**Dépend de.** V3.2-122.

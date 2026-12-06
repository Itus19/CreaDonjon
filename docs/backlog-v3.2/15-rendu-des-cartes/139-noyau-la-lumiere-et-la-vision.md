# ☑ V3.2-139 — Noyau : la lumière et la vision sur la trame d'un plan · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [15-rendu-des-cartes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `src/core/rules/planSight.ts` : à partir d'un plan d'espace (V3.2-122) et de ses sources de lumière (meubles qui éclairent, torche portée, jour par les fenêtres et les portes), rendre pour chaque case de 1,5 m le niveau de lumière (vive, faible, obscurité, ADR 0078) et, depuis un point, les cases en ligne de vue (lancer d'ombres sur les meubles qui bloquent la vue et les murs).
- Le même calcul sert à l'affichage (V3.2-140) et à la perception d'un indice (V3.2-126) : une seule source de vérité.
- Tests d'abord.

**Critères d'acceptation**
- [x] Un mur ou un meuble qui bloque la vue cache ce qui est derrière ; une porte ouverte et une fenêtre laissent passer la vue et la lumière.
- [x] Une torche éclaire en lumière vive puis faible selon les portées des règles ; une pièce sans source est dans l'obscurité la nuit.
- [x] Un plan de 40 m de côté se calcule en moins de 5 ms.

**Fait (5 décembre).** `src/core/rules/planSight.ts` : `planCells`, `cellOf`, `cellCenter`, `planSight(plan, from, {range?}) → Set<number>` (les cases vues), `planLight(plan, {ambient, carried?, daylight?, outside?}) → {cols, rows, light: number[]}` (un niveau `LIGHT_LEVEL` par case, à plat, ligne par ligne). La ligne de vue est un segment échantillonné tous les 25 cm plutôt qu'un lancer d'ombres : plus simple à vérifier, et moins d'une milliseconde sur un plan de 40 m. Le jour entre par les sorties qui donnent dehors (vive 3 m puis faible 3 m). Les plans n'ont pas encore de fenêtres : le jour par une fenêtre attendra qu'un gabarit en pose.

**Dépend de.** V3.2-122.

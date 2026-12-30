# ☐ V4-303 — Le fait typé : le moteur dit ce qui s'est passé en données, la phrase vient après · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §2 · ADR 0198.

**Objectif.** Environ 680 faits sont aujourd'hui des phrases françaises écrites en dur dans les services (`faits.push`). On ne peut ni les varier, ni les fondre, ni les accorder. Une fois le ticket fait, un fait est une donnée (qui, fait quoi, à qui, avec quoi, quelle issue, quels chiffres), et sa phrase actuelle n'est plus que sa tournure par défaut.

**À faire.**
- Dans `src/core`, tests d'abord : le type `FaitNarrable` (sorte fermée, acteurs par identifiant d'entité, issue, chiffres à part), et `phraseParDefaut(fait)` qui redonne la phrase d'aujourd'hui au caractère près.
- Convertir par familles, une PR par famille, dans cet ordre : les jets et les gestes hors combat, les gestes des présents (`soloNpcTurns.ts`), les états et les ressources, puis le reste. Le combat a son ticket (V4-313), le voyage et le commerce aussi (V4-315).
- Le journal garde le fait typé (dans le `payload` de l'événement, sans table nouvelle) et le texte montré. S'arrêter et demander si une contrainte de la base refuse.
- Les chiffres restent toujours lisibles : la plume peut romancer la phrase, jamais cacher un total, un DD affiché ou des points de vie.

- **Taille** (audit, §5.6) : 324 des 676 faits sont dans `soloNpcTurns.ts` (8 405 lignes). Passer par un assistant unique `fait(…)` qui rend le fait et sa phrase, site par site, sous tests dorés ; la part mécanique peut aller à `dev-sonnet`.
- **Poids au journal** (audit, §5.2) : la phrase par défaut se recalcule du fait et n'est pas stockée ; le fait se range en clés courtes. Mesurer les octets par tour avant et après, et tenir le plafond de deux fois le poids actuel (`docs/QUOTAS.md`).
- **Le masculin par défaut** (audit, §4.4) : chaque fait converti perd son « il », son « ses » écrits en dur ; la phrase par défaut devient épicène ou accordée.

**Sous-tâches Haiku** : compter les `faits.push` restants après chaque PR ; lancer `npm run test:unit`.

**Critères d'acceptation**
- [ ] Après conversion d'une famille, le fil se lit exactement comme avant (test sur un tour doré).
- [ ] Aucun fait converti ne perd un chiffre (test).
- [ ] Le compteur des faits encore écrits en dur baisse à chaque PR et figure dans « Ce qui a été fait ».

**Dépend de.** V4-302.

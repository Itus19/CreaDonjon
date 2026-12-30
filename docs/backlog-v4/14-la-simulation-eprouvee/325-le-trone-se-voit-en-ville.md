# ☑ V4-325 — Le trône se voit en ville : qui règne, et un trouble qui se sent · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche `regnes` garde le trône de chaque État (loi de succession, trouble en cours), mais au quotidien seul le récit le reçoit. Une fois le ticket fait, la personne qui joue peut apprendre qui règne et depuis quand, et une succession disputée se sent dans la ville sans modèle.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- « Demander les nouvelles » dit qui règne, depuis quand, et le trouble en cours s'il est su (délais de `nouvelles.ts`).
- Un trône en trouble déplace la ville : zèle de la garde, un événement de la ville de plus au catalogue (`events.ts` : « on ferme les portes à la nuit », « on recrute »), et la raison dite.
- La page de l'État dit sa loi de succession une fois apprise.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [x] Dans la capitale d'un État au trône disputé, le zèle de la garde est plus haut qu'en temps calme, et l'événement existe (tests).
- [x] Une nouvelle de succession n'est sue qu'après son délai de route.
- [x] Un monde sans `throne` se comporte comme avant.

**Dépend de.** V4-263. Se lit avec V4-276 (le régime), qui pourra l'étendre.

**Ce qui a été fait** (2026-12-30, sans migration).
- Noyau `src/core/worldgen/troneEnVille.ts` : `zeleDuTrone` (crise +0,15, régence +0,05) et `raisonDuZele`, lus par `loiDeLaVille` (la phrase de la garde dit pourquoi) ; `facteurDuTrone` pour deux événements de la semaine ajoutés au catalogue (`portes_closes` « on ferme les portes à la nuit », `recrutement`, la raison dans la phrase), à 0 sans trouble ; `troneSu` / `troneSuIci` : la loi se sait toujours, un trouble de l'année seulement une fois écoulé son délai de route depuis la capitale ; `nouvelleDuTrone`.
- Les délais des nouvelles (`zDelaisDeNouvelles`) gardent le délai depuis la capitale de l'État (`capitaleDuMaitre`, `present.ts`) et l'année du calendrier (`anneeDesNouvelles`, `scene.ts`), calculés dans les lectures qu'ils faisaient déjà.
- « Demander les nouvelles » (`savoirDesSujets.ts`, `conversation.ts`) dit qui gouverne, depuis quand et la loi ; l'étape nomme la page de l'État (`part_of` de la ville) et s'y écrit en témoignage (nouveau champ `surLaPage` d'une étape) : la page de l'État dit sa loi une fois apprise. Le secret du trône au récit suit le même délai.
- Coût : aucune requête de plus (les relations, les entités et les délais étaient déjà lus).
- Limite : « qui règne » dit la régence, la crise ou le trône tenu, pas le nom du souverain : ce nom ne vit que dans la frise, qu'aucune de ces lectures ne charge (il faudrait le porter sur la page à sa naissance).

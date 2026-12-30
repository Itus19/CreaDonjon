# ☐ V4-325 — Le trône se voit en ville : qui règne, et un trouble qui se sent · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La couche `regnes` garde le trône de chaque État (loi de succession, trouble en cours), mais au quotidien seul le récit le reçoit. Une fois le ticket fait, la personne qui joue peut apprendre qui règne et depuis quand, et une succession disputée se sent dans la ville sans modèle.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- « Demander les nouvelles » dit qui règne, depuis quand, et le trouble en cours s'il est su (délais de `nouvelles.ts`).
- Un trône en trouble déplace la ville : zèle de la garde, un événement de la ville de plus au catalogue (`events.ts` : « on ferme les portes à la nuit », « on recrute »), et la raison dite.
- La page de l'État dit sa loi de succession une fois apprise.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [ ] Dans la capitale d'un État au trône disputé, le zèle de la garde est plus haut qu'en temps calme, et l'événement existe (tests).
- [ ] Une nouvelle de succession n'est sue qu'après son délai de route.
- [ ] Un monde sans `throne` se comporte comme avant.

**Dépend de.** V4-263. Se lit avec V4-276 (le régime), qui pourra l'étendre.

**Ce qui a été fait** (à remplir à la clôture).

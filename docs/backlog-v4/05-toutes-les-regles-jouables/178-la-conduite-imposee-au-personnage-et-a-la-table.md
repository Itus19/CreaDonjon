# ☐ V4-178 — La conduite imposée au personnage, à la table et par les PNJ lanceurs · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-114 (13 décembre 2026). Les briques C18 (conduite imposée) et G4 (table tirée) sont dans le noyau, et le solo les joue quand le personnage les lance sur des PNJ. Restent les autres sens et les autres écrans.

**À faire.**
- **Le personnage sous un ordre** : un PNJ lance Injonction, Suggestion ou Confusion sur le personnage ; à son tour, le solo lui dit l'ordre et réduit ses choix au geste imposé (Confusion : le d10 tiré par le serveur au début de son tour). Écran : esquisses d'abord (règle de l'auteur).
- **Les PNJ lanceurs** : `resoudreSortDePnj` et le choix de sort des PNJ lisent `SpellSummary.orders` (l'ordre choisi par le moteur selon le but de combat : « Fuis » pour un PNJ qui protège, « À terre » pour qui veut capturer).
- **À la table** : l'ordre posé par la joueuse ou le MJ, et le d10 de Confusion lancé par le serveur à la bascule de tour, dans l'écran de bataille (esquisses d'abord).
- **L'errance de Confusion** (d10 = 1) : le jeton se déplace de toute sa Vitesse vers la direction tirée, sur le plan, avec les attaques d'opportunité qu'elle provoque.
- **Suggestion** : la fin sur dégâts seulement quand ils viennent du lanceur ou de ses alliés (aujourd'hui : tous dégâts subis).
- **Domination** (personne, bête, monstre) et **Renvoi des morts-vivants** : un ordre « combat pour la source » et la fuite du Renvoi, avec leurs données.

**Critères d'acceptation**
- [ ] Un PNJ lance Injonction « À terre » sur le personnage, qui rate sa sauvegarde : son prochain tour ne propose que se jeter à terre.
- [ ] Un mort-vivant renvoyé fuit à son tour, en solo.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-114 ; V4-158 pour la table.

**Ce qui a été fait** (à remplir à la clôture).

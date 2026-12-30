# ☐ V4-326 — Chaque foi a son lieu : temples, chapelles et cultes cachés · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les couches `religions` et `courants` gardent ce que chaque ville pratique (quatre fois au plus), mais hors des pèlerins seul le récit le reçoit : aucun lieu, aucun geste, aucune loi ne lit un courant. Une fois le ticket fait, chaque foi pratiquée a son lieu, on y obtient ou non un soin selon ce qu'on est, et une foi persécutée se cache et se découvre.

**Déjà là, à reprendre et non à refaire.** `specs/histoire-du-monde.md` §31 (la table des couches, V4-263) : la couche tourne, son présent est gardé, mais seul le récit le reçoit.

**À faire.**
- Les lieux de culte d'une ville se déduisent de `history_present.faiths` et se matérialisent à la découverte, sur le modèle de `lieuxDuVice.ts` : le temple de la foi la plus suivie, une chapelle par foi admise, un lieu caché par foi persécutée (secret du MJ, découvert comme un lieu du vice interdit).
- Les soins et les sorts payants (V4-97) se demandent au lieu d'une foi : prix et accueil selon la foi du personnage et les rapports entre fois (§25.4).
- « Demander les coutumes » dit la foi du lieu et celles qu'on y tolère.
- Les fêtes de la foi attendent V4-271 (`specs/societes.md` §1.9).
- Tout écran nouveau passe par des esquisses ; aucun n'est attendu.
- Tests d'abord, dans le noyau. Aucune couche nouvelle (V4-261) : on branche une couche qui existe. Dire ce que cela coûte en requêtes (`docs/QUOTAS.md`) : rien de plus n'est attendu.

**Critères d'acceptation**
- [ ] Une ville à deux fois a deux lieux de culte, et une foi persécutée n'a qu'un lieu caché (tests du noyau).
- [ ] Le prix d'un soin change selon la foi du lieu et celle du personnage (test).
- [ ] Un monde sans `faiths` se comporte comme avant.

**Dépend de.** V4-263. Indépendant du banc.

**Ce qui a été fait** (à remplir à la clôture).

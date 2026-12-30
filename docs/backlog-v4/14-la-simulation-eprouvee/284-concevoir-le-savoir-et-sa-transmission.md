# ☐ V4-284 — Concevoir le savoir : écrit, écoles, techniques, et comment ils se répandent · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Relecture du 30 décembre, voulue par l'auteur. Le savoir n'existe dans le moteur que comme trace de crise (rotation des cultures, art des remparts, école de médecine), comme institution (l'école), et comme écoles de magie (V4-42). Rien ne dit ce qu'un peuple sait faire, qui sait lire, ni comment une technique passe d'une ville à l'autre. Une fois le ticket fait, une spec le pose.

**À concevoir.**
- **Ce qui se sait** : une liste fermée et courte de savoirs qui changent quelque chose que le moteur compte (rendement, murs, navires, soin, métal, écriture, comptes, routes, magie), chacun avec ce qu'il exige (une denrée, une ville assez grande, un autre savoir).
- **Qui sait** : tout le monde, un métier, une guilde qui garde le secret, un clergé, une espèce ; la part de gens qui lisent, et en quelle langue (V4-37).
- **Comment cela se transmet** : par la famille, l'apprentissage, l'école, le temple, le livre ; par les routes, les exilés, les captifs, les mariages ; ce qui se perd quand une ville meurt, et ce qu'on retrouve dans une ruine (V4-43).
- **Qui tient le savoir tient un pouvoir** : secret de guilde, livres interdits (V4-282), savoir d'État.
- **Le lien avec les règles** : ce qu'un personnage peut apprendre ici et de qui (V4-275, et l'apprentissage auprès d'un maître des règles sans classes de l'auteur) ; ce qui se fabrique ici (V4-89).
- **Garde-fou** : pas d'arbre de technologies qui monte tout seul. Un savoir naît d'un besoin ou d'une rencontre, se perd, et ne fait pas « progresser » le monde vers une époque : le monde reste celui de D&D.

**À lire.** Mokyr (pourquoi un savoir utile se répand ou non) ; Goody (ce que l'écrit change) ; Diamond et ses critiques pour la diffusion ; Henrich (un savoir se perd quand le groupe rétrécit : le cas de la Tasmanie, discuté). **Jeux** : Dwarf Fortress (savants, livres, bibliothèques, découvertes), Caves of Qud (secrets et recettes), Civilization pour ce qu'il ne faut pas faire.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal, jamais d'un tirage seul. Chaque effet porte sa source vérifiée ou la mention « choix maison » ; les références ci-dessus sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; la conception chiffre ce qu'elle ajoute à l'instantané. Les contenus durs suivent les réglages de la partie. Adultes seulement pour tout ce qui touche à l'intime (V4-49).

**À rendre.** Une section de spec, le catalogue fermé avec ses causes, ses effets et ses fins, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (ils prennent les numéros libres à ce moment-là et attendent le banc V4-262).

**Déjà là, à reprendre et non à refaire** (vérifié dans le backlog et le code le 30 décembre). Les savoirs gardés d'une crise et leur usure (V4-36, que les institutions ralentissent : V4-39, « classes, institutions et savoirs ») ; l'école comme institution ; les écoles et ordres de mages (V4-42) ; les langues par peuple (V4-37) ; la mémoire et les récits de chaque peuple (V4-45) ; la fabrication (V4-89). Ce ticket étend la liste des savoirs et dit comment ils voyagent ; il garde le mécanisme des traces.

**Ajout du troisième passage (30 décembre).** Ce que la magie courante change à la société : soin, résurrection, nourriture créée, messages à distance, vérité contrainte par un sort ; qui y a accès, à quel prix, et ce qu'en font l'économie, la justice et la guerre. S'appuyer sur la magie connue et les puissances déjà simulées (`worldgen/puissances.ts`).

**Critères d'acceptation**
- [ ] La liste des savoirs est fermée, et chacun change une grandeur que le moteur compte déjà.
- [ ] La transmission et la perte ont des causes au journal.
- [ ] Les traces de crise, l'institution « école » et les écoles de magie sont reprises, pas doublées.
- [ ] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-276. À lire avec V4-275.

**Ce qui a été fait** (à remplir à la clôture).

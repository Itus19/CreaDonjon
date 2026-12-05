# ADR 0130 — La relève : quelqu'un reprend après la mort, dans le même monde

**Statut** : acceptée (29 novembre 2026, V3.2-78 étape 2). Suite de l'ADR 0124 (point 2) et de l'ADR 0126 (point 6). Le choix de l'héritage est celui de l'auteur (29 novembre, carte de décision : « tout ce qui reste au défunt »).

## Contexte

L'écran de fin (ADR 0124) annonce trois suites dans le même monde : un nouveau personnage, un héritier ou une héritière, un compagnon. Elles attendaient que chaque partie ait son monde (ADR 0126, fait) : une écriture sur la page du défunt ne touche plus une autre partie. L'ADR 0124 laissait trois questions : la part des biens, l'atténuation des liens, la création de la fiche.

## Décision

**Le geste commun, « passer la main »** (`passerLaMain`, `src/server/services/soloReleve.ts`), refusé tant que le personnage n'a pas trois échecs aux jets contre la mort :
1. Le combat en cours se clôt.
2. **Le monde se souvient** : la page du défunt reçoit un paragraphe public, « A trouvé la mort le jour 4, à La Halte. » Sa fiche, son état (mort), ses jets et son journal restent ; les PNJ gardent leurs liens et ce qu'ils savaient de lui (V3.2-80). Pas de tombe pour l'instant.
3. **Le monde ne remonte pas le temps** : la scène garde le lieu et l'heure de la mort, perd ce qui était au défunt (présents, esquisses, combat, ardoise) et porte la marque `releve` (champ facultatif de la scène, sans `__v` ni migration).
4. **Un fil neuf** : la session se ferme ; le personnage suivant a son propre fil, sa chronique, ses chiffres et son épilogue.
5. Le défunt n'est plus le personnage joué (`campaign_characters`).

**Nouveau personnage, sans lien.** En plus du geste commun, ce que le défunt avait découvert est oublié (découvertes et secrets percés) : c'est le brouillard de guerre, une personne neuve ne connaît ni les lieux ni les gens. Puis la création habituelle, puis l'ouverture (V3.2-93), qui repart de la scène marquée : on arrive **le lendemain**, à l'heure de l'accroche, au lieu choisi.

**Reprendre un compagnon** (2b) : un présent de la scène de la mort, vivant, qui était l'**ami** du défunt (amitié d'au moins 40 sur 100, `friendship_hostility`) ou qui le **défendait** au combat (but `defendre`), devient le personnage joué (`compagnonsPossibles`, revérifié côté serveur, jamais pris du client). Il était là : il garde ce que le défunt savait (pas d'oubli), la scène continue au même endroit et à la même heure, sans ouverture ; le fil neuf commence par « Mira reprend la route, là où Aldric a trouvé la mort. ». Sa page devient un PJ ouvert, puis l'assistant de création écrit sa fiche complète sur cette même page (`?pj=`) : il y choisit classe et espèce, et l'inventaire du compagnon est gardé si l'assistant n'en choisit pas. Son bloc `statblock` reste, en historique : la fiche de personnage prime partout.

**L'héritier ou l'héritière** (2c) : un parent du défunt dans le wiki (relation `parent_of`, `sibling_of`, `half_sibling_of` ou `mentor_of`), vivant et revérifié côté serveur, ou une personne créée et reliée comme telle (enfant, frère ou sœur, apprenti·e : le lien s'écrit à l'ouverture). Choix de l'auteur : il ou elle reçoit **tout ce qui reste au défunt** (sa bourse, ses objets que personne ne lui a pris, et ses dettes, l'ardoise comprise), et **les sentiments des PNJ envers le défunt passent à moitié**. Il ou elle connaît le défunt et ce qui était à lui ; le reste est oublié. La relève suit le chemin du nouveau personnage, sauf que la scène garde l'ardoise et la marque `heritage` (défunt, lien) ; l'ouverture applique l'héritage (`recevoirHeritage`) avant la narration, qui en reçoit les faits. Les objets passent rangés, non équipés ; les sentiments passent comme un souvenir par PNJ (`attitude_events`, origine `system`), la moitié de chaque axe, tronquée.

## Conséquences

- Aucune migration. Coût : une fois par mort, une quinzaine de requêtes ; aucun sondage.
- La relève rend la mort définitive, que la partie l'impose ou non : « Revenir avant le coup fatal » n'a plus de tour à annuler.
- Les indices découverts (V3.2-49) ne sont pas encore oubliés : leur migration n'est pas appliquée partout ; à ajouter avec elle.
- Le temps qui passe (ADR 0124, étape 3) se placera entre le geste commun et l'ouverture, quand la simulation d'histoire existera.

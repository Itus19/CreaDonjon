# ADR 0135 — Le monde vit pendant l'absence : des années entre la mort et la relève

**Statut** : acceptée (6 décembre 2026, V3.2-158). Suite de l'ADR 0124 (étape 3) et de l'ADR 0130 (dernière conséquence). Choix de l'auteur (carte de décision, 6 décembre) : « Tout, guerres et conquêtes comprises ».

## Contexte

L'écran de fin propose « Laisser passer des années » avant la relève. Le ticket le faisait attendre la simulation d'histoire (V4, ADR 0109), mais celle-ci ne sait que remonter vers un présent fixé ; elle ne sait pas avancer. Et l'ADR 0109 (G3) la tient hors des routes.

## Options

- **A.** Vie et morts, frontières fixes : le calendrier, les morts naturelles, les successions, les sentiments qui s'estompent.
- **B.** Tout, guerres et conquêtes comprises : A, plus des guerres qui déplacent les frontières, des villes qui grandissent ou déclinent, des naissances. **Retenue.**
- **C.** Le calendrier seul : le monde semble figé au retour.

## Décision

`laisserPasserLesAnnees` (`src/server/services/soloAnnees.ts`) s'applique entre le geste commun de la relève et l'ouverture, pour un nouveau personnage ou un héritier (un compagnon reprend sur-le-champ, sans années). Durées fermées : six mois, un an, trois ans, dix ans, vingt-cinq ans. Tout est tiré à graine fixe (la graine de la partie, le jour du départ) ; on ne relance pas le simulateur d'histoire, on relit ce qu'il a écrit.

- **Le calendrier** : la scène avance d'autant de jours (une année du calendrier du monde par douze mois). Les âges suivent seuls (règle 16).
- **Les morts** (`tirerLesMorts`) : chaque PNJ du monde de la partie, sauf les PJ, le défunt et l'héritier choisi, tire année après année d'après son âge ramené à un âge humain (l'elfe vit huit fois plus, le nain quatre fois…) ; sans âge connu, le risque d'une personne de 45 ans. Au plus quarante. Une mort s'écrit dans l'état de jeu de la partie (trois échecs), sur la fiche (date de mort) et en un paragraphe public.
- **Les naissances** (`tirerLesNaissances`) : un couple du wiki (marié ou en couple, vivant, les deux âges connus, le plus jeune de 18 à 42 ans en âge humain) a une chance sur cinq par an, deux enfants au plus, deux ans d'écart. Au plus vingt. L'enfant a sa page, sa fiche (naissance), ses deux liens `parent_of`, le nom de famille du premier parent.
- **Pour un monde né d'une carte** (monde généré et frise sur la fiche « Chronologie du monde ») :
  - **les règnes** (`history/apres.ts`) : le règne en cours relu dans la frise ; une fin de règne sur vingt par an, une usurpation sur sept successions ;
  - **les guerres** (`history/guerresApres.ts`) : entre États voisins en paix, une paire sur quatre-vingts par an, de un à huit ans ; une guerre imposée encore en cours au présent finit pendant l'absence ; aucune ne dépasse l'absence (la paix est signée au retour). Le vainqueur prend, une fois sur deux, une ville du perdant reliée à l'une des siennes, jamais une capitale ;
  - **les villes** : +0,6 % d'habitants par an en paix (+0,9 % pour une capitale), −1 % par an en guerre, −10 % à la prise ;
  - la frise reçoit les entrées publiques (avènements, guerres, fins de guerres imposées, villes prises) ; le monde généré, revalidé, les frontières et populations ; la page de chaque ville connue, sa population et son `part_of`.
  Un monde fait à la main n'a ni règnes ni guerres : rien n'est inventé.
- **Les sentiments** envers le défunt, quand un héritier reprend : la moitié, puis encore la moitié tous les dix ans.
- **Le récit** : l'ouverture reçoit la durée, les guerres, les villes prises, les avènements, les villes connues qui ont changé d'un cinquième, et le seul nombre des morts et des naissances (`scene.absence`) ; elle les raconte avant la première scène (règle 8). Ce que la frise n'a pas pu garder n'est pas raconté.

## Conséquences

- Aucune migration ; `scene.absence` est un champ facultatif de la scène, sans `__v`.
- Coût : une fois par mort, sur demande. Huit lectures, puis trois écritures par mort (au plus quarante), une dizaine par naissance (au plus vingt), deux par ville connue changée ou prise, une de frise et une de monde généré.
- Le dessin de la carte (`map_geometry`) garde les frontières de l'import : les nouvelles se lisent dans la frise, les pages et le monde généré.
- Une défaite ne rend pas encore l'usurpation plus probable (la chronique le fait) ; les naissances ne viennent que des couples du wiki, pas des agrégats des villes.
- Les PNJ ne vieillissent pas sur leur bloc `statblock` : un PNJ sans fiche `character` n'a pas d'âge, il meurt au risque de base.

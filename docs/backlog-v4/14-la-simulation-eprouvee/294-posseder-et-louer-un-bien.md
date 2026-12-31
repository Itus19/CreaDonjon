# ☑ V4-294 — Posséder un bien : acheter, louer, entretenir, hériter · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le personnage peut acheter une maison, une terre, un atelier, une échoppe, la louer à quelqu'un ou l'habiter, et la perdre (dette, saisie, incendie, guerre). Les PNJ propriétaires suivent les mêmes règles.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Le train de vie et la nuit d'auberge se paient (V4-97) ; les prix des biens suivent la ville (V4-84 à 88) ; l'héritage du personnage passe par la relève (ADR 0130). Aucun bien immobilier n'appartient à personne dans le noyau ; le loyer et le prix du logement sont conçus par V4-288.

**Travail.**
- Le prix d'un bien d'après la ville (V4-288), sa taille et son état ; qui a le droit d'acheter d'après la loi du lieu (V4-276 : « qui est des nôtres »).
- Le loyer perçu ou payé, l'entretien, l'impôt (V4-283), les locataires comme personnes au fil de vie (V4-274).
- Habiter chez soi remplace le train de vie payé (V4-97).
- Les pertes : saisie pour dette, confiscation, sinistre (les catastrophes de l'histoire existent déjà).
- Le bien passe à la relève à la mort du personnage.

**Critères d'acceptation.**
- [x] Acheter, louer et revendre une maison se joue en solo sans phrase libre arbitrée par l'IA.
- [x] Un locataire qui ne paie plus a une cause lisible.
- [x] Un PNJ propriétaire suit les mêmes comptes (test).

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.3 (posséder), §12.12 (le temps long), §12.11 (les bastions). ADR 0213.

**Dépend de.** V4-293, V4-288 (conception).

**Ce qui a été fait** (31 décembre).
- **Un défaut réparé d'abord.** Un logis (V4-351) se gardait au site de la carte et non à la ville : son loyer n'était jamais prélevé, et le personnage finissait dehors au bout de deux mois. Il se garde désormais à la ville ; une partie d'avant se répare seule quand le personnage y revient (`aSaVille`).
- `src/core/fonctions/posseder.ts` : ce qui se vend dans une ville et à quel prix, qui loue, pourquoi un loyer ne rentre pas, les marches du propriétaire, les pertes, ce qui passe à la relève, et ce que veut dire une phrase. Les comptes restent ceux de V4-293, les mêmes pour un PNJ.
- En jeu : `services/biens.ts` (la phrase et la carte), `registreDesBiens.ts` (le registre et le logis changent ensemble), `heritageDesBiens.ts` (la relève). Tout vit dans la scène : **aucun changement de schéma**, et « Annuler ce tour » le défait.
- La carte **« Ce que tu possèdes »** du volet « Ta réputation » : une ligne par bien, ses gestes, et ce qui se vend ici dans les moyens du personnage. Chaque bouton écrit une phrase que le tour comprend sans IA (essai : tous les gestes, tous les biens, tous les quartiers).
- Quand un loyer ne rentre pas, la cause est dite : disette, maladie, guerre, loyer trop haut, plus de travail, trop peu pour vivre, une autre dette, une mauvaise saison. Une bonne saison rembourse le retard. Attendre, remettre, saisir les meubles ou mettre dehors ; remettre et mettre dehors se savent en ville (hauts faits).
- On perd un bien parce qu'on doit depuis un an, qu'une garnison le confisque, qu'une loi enclôt les petites terres, ou qu'il brûle. Une dette que ni la bourse ni les bêtes ne couvrent prend le bien d'ici le moins cher qui suffit.
- Vérifié sur 200 tirages de dix ans, dans une ville modeste de 8 000 âmes : une maison du marché vaut 1 980 po et rapporte 28 po par saison une fois tout payé ; un loyer sur treize ne rentre pas ; une maison sur vingt brûle.

**Choix maison.** Quinze ans de rapport font le prix ; on revend un dixième de moins, de force à la moitié ; un seul bien de chaque genre par quartier ; un navire dans un port, douze personnes à bord ; des parts là où une compagnie à charte tient le négoce ou les mines ; un an de dettes avant la saisie, deux ans vide avant que des gens s'y installent ; les chances de perdre (`posseder.ts`). Une personne présente et nommée peut refuser de louer (elle a sa maison, ou n'en a pas les moyens) ; en guerre, en disette ou pendant une épidémie, personne ne prend de bail. Pour des murs, il faut habiter la ville depuis une saison ; la terre ne se vend qu'aux gens de la cité. À la relève, la fratrie n'hérite qu'à défaut d'enfant, et l'apprentissage ne donne pas les murs.

**Limites, portées par d'autres tickets.** Le troupeau est à V4-385. Un bien ailleurs que dans la ville où l'on est ne se gère pas à distance (V4-297). On ne conteste pas une part d'héritage. L'état d'un bien ne se garde pas : seul son entretien compte, saison par saison. Pas encore joué dans une vraie partie.

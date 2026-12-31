# ☑ V4-297 — Déléguer : confier une fonction à quelqu'un et recevoir ses comptes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le personnage confie un bien, un commerce, une compagnie ou une charge à une personne, avec une consigne courte, et part à l'aventure. À son retour, un compte par saison dit ce qui s'est passé, y compris ce qui a mal tourné.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Le rattrapage d'une ville par saison existe ; les personnes ont une psyché et des aspirations. Rien ne confie quoi que ce soit à quiconque.

**Travail.**
- La consigne : tenir, étendre, épargner (liste fermée, rendue par V4-292).
- Ce que fait la personne déléguée d'après son talent, sa loyauté et ses valeurs : bien gérer, mal gérer, détourner, s'approprier.
- Le compte par saison, écrit par le moteur ; ce que le personnage peut vérifier (livres, témoins) et ce qu'il ignore tant qu'il ne revient pas.
- La même règle pour un seigneur PNJ et son intendant : c'est d'où viennent les intendants véreux et les régents ambitieux.

**Critères d'acceptation.**
- [x] Un an d'absence se rattrape en moins de dix millisecondes par fonction.
- [x] Un détournement a une cause (gages, loyauté, occasion) et laisse des traces trouvables.
- [x] Sans délégation, la fonction décline d'elle-même selon une règle écrite.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.8 (trois consignes, quatre conduites, la règle du déclin). ADR 0213.

**Dépend de.** V4-293, V4-296.

**Ce qui a été fait** (31 décembre).
- `src/core/fonctions/deleguer.ts` : trois consignes, cinq issues (bien gérer, gérer correctement, mal gérer, détourner, s'approprier). La fonction garde sa propre règle (un bien, un commerce, une équipe, une charge) ; seul ce qu'en fait la personne s'ajoute, au même compte de saison.
- **Un détournement a une cause**, gardée et dite quand on le trouve : la gêne (sa condition dans la ville), l'appât du gain sans personne pour regarder, ou des mois à épargner sur tout. Il faut une loyauté basse, une tentation **et** le personnage au loin depuis deux saisons. Il prend d'un dixième à un tiers. Une personne qui a pour ligne rouge le vol ne le fait jamais.
- **Rien ne le trahit à l'écran** : la phrase des comptes appelle « frais » les vrais et les faux. Vérifier est un jet d'Investigation (une fois par saison ; avantage si une personne de l'équipe reste fidèle) et un échec se dit comme des livres justes. Payer un second regard (cinq journées de métier) trouve toujours. Trouvé, on réclame la moitié ; la personne s'en va.
- **S'approprier** : la chose reste au registre comme perdue, ne rapporte plus rien, et se réclame devant la justice (dix journées de métier), si la ville n'est pas trop troublée et si la loi l'y autorise encore.
- **Sans personne**, une règle par genre : un bien décline (V4-294), un commerce ferme après une saison, une équipe s'en va, une compagnie ou un corps choisit quelqu'un d'autre, une charge devient vacante, un trône entre en crise.
- **La même règle pour un seigneur PNJ** : `intendantDUnPnj` déduit la personne, sa loyauté et ce qu'elle prend, sans rien garder.
- En jeu : `services/delegation.ts`, une phrase fermée et la carte « Ce que tu confies » du volet Réputation. On confie à une personne présente (elle peut refuser), à quelqu'un de son équipe, ou à quelqu'un de la ville. Pas de migration.

**Mesuré.** Un an d'absence se rattrape bien en dessous de dix millisecondes par fonction (test).

**Choix maison.** Qui gère garde un dixième de ce qui rentre ; un tiers des gens environ se laisse tenter ; un tiers a de l'ambition ; étendre rapporte 15 % de plus à qui excelle, et perd de l'argent sinon ; épargner coûte 20 % de moins et lasse la personne.

**Limites.** Aucune lettre pendant l'absence : les comptes se rendent au retour, quand la ville se rattrape. Qui se croit débarrassé d'un personnage « cru mort » n'agit pas plus tôt. Les intendants des PNJ sont calculés et testés, mais c'est V4-301 qui les fera agir en ville. Pas encore joué dans une vraie partie.

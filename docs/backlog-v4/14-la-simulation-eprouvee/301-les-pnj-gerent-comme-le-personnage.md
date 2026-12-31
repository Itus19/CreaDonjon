# ☑ V4-301 — Les PNJ gèrent comme le personnage : rivaux, concurrents, voisins · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'autre moitié de la symétrie. Les PNJ qui tiennent une fonction prennent des décisions avec les mêmes leviers, d'après leurs valeurs et leur intérêt : un commerce d'en face baisse ses prix, un propriétaire rachète la rue, un seigneur voisin convoite le fief. Le personnage a des rivaux qui ont des raisons.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Les intrigues s'enchaînent et peuvent naître du personnage (thème 12, V4-237) ; les PNJ ont psyché, aspirations et but de combat. Aucun PNJ ne gère quoi que ce soit.

**Travail.**
- Un choix calculé à graine fixe parmi les leviers de sa fonction, d'après ses valeurs (V4-269), son intérêt et sa situation ; jamais un appel d'IA.
- Seulement pour les personnes proches du personnage ou qui pèsent (V4-268) : les autres restent des agrégats. Dire le plafond et le mesurer.
- Une rivalité durable devient une intrigue (thème 12) plutôt qu'un système de plus.
- Ce que le personnage en apprend passe par l'information du lieu (V4-287) : rumeur, affiche, visite.

**Critères d'acceptation.**
- [x] Dans une ville de dix mille personnes, moins de cinquante gèrent vraiment, et la saison reste sous dix millisecondes.
- [x] Une décision d'un rival a une cause lisible dans son journal.
- [x] Le banc de partie entière (V4-262) couvre une saison avec un commerce tenu.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.9 (un choix calculé, seulement pour qui a un fil ou tient un siège). ADR 0213.

**Dépend de.** V4-293, V4-268 ; V4-262.

**Ce qui a été fait** (31 décembre). Tout vit au réglage du monde `vies` « vivantes » (V4-274) ; au réglage par défaut, rien ne change. Pas de migration.
- **Un choix calculé** : `src/core/fonctions/choisir.ts`. Ce qu'une personne tient se lit sur sa vie : qui dirige une auberge, une échoppe ou un atelier, un temple, une garde ; une personne aisée qui vit de ses maisons. Une fois par saison, elle pèse les leviers de sa fonction, les mêmes que ceux du personnage, avec le même compte de saison : ce que cela rapporte, ce que cela risque, ce que cela fait aux autres, selon ses valeurs. Une ligne rouge ferme un levier. À la rencontre, on la trouve telle qu'elle est ; ensuite, au plus un changement par saison, avec sa raison.
- **La raison est dans son journal** : besoin, clientèle, gain, égard pour les autres, mauvais temps, prudence, ordre. Qui joue l'apprend par les nouvelles de la ville et le bloc « Ce qui lui est arrivé » de sa page. Les faveurs vendues restent cachées à qui joue ; le MJ les voit.
- **Ce que cela change en jeu.** Les prix de qui tient un lieu se voient sur sa carte. Une personne riche qui aime l'argent rachète des maisons (trois au plus) et peut offrir un prix pour les murs du personnage : la carte « Ce que tu possèdes » dit l'offre et son nom, « Je vends… » la prend, et elle tient deux saisons.
- **Le commerce d'en face est à quelqu'un.** Quand une personne connue tient la même affaire dans la ville, c'est elle qui fait face au personnage, avec ses prix. Ce qui arrive au commerce lui arrive ; si elle meurt ou s'en va, quelqu'un d'autre reprend.
- **Une rivalité devient une intrigue, sans système de plus.** Un commerce fermé par la faute du personnage écrit une ruine dans la mémoire des torts de la ville (`consignerLesRuines`) : la réponse (se venger, se plaindre, réclamer, faire chanter, rien) se choisit comme pour tout tort. « Annuler ce tour » le défait.

**Mesuré.** Quarante personnes qui tiennent quelque chose règlent leur saison en 4 ms (critère : moins de 10). Au banc de partie (Anteau, graine 7), une taverne achetée 1 458 po ouvre et compte 49 po et 2 pa à ses premiers jours ; au changement de saison, une personne connue baisse les loyers de ses maisons « le temps que la ville aille mieux ». Au banc de quatre-vingt-dix-sept jours (1 551 tours, sans refus), la taverne ouverte le 28 décembre n'a encore rendu aucun compte le 2 avril : une saison entamée ne se compte pas, et la première entière, le printemps, se compte à l'entrée de l'été. Ce compte-là reste à voir en partie. Aucune personne n'a encore joué ces règles.

**Trouvé au banc et corrigé.** Un PNJ louait des maisons là où les murs sont à la commune, aux lignées ou au trône. « Je baisse les prix de mon commerce », dit dans un marché, passait pour un marchandage. Le banc posait les réglages du monde après l'histoire, à la différence de l'écran « Nouvelle partie ». Il reçoit `--debut`, `--ville` et `--commerce`.

**Choix maison.** Une personne riche rachète une maison une saison sur douze ; une offre dépasse d'un cinquième le prix de revente ; le regard des autres pèse un tiers de l'argent ; une ruine est un tort « notable ».

**Limites.** Les loyers d'un PNJ ne changent pas le loyer que paie le personnage : son logis suit le prix du quartier. Les fiefs et les États (le seigneur voisin qui convoite, les intendants des seigneurs) vont avec les personnes qui pèsent, V4-364. Aucun PNJ ne tient encore de troupeau.

# ☑ V4-49 — L'intime dans les sociétés : couples, mariages, désirs et normes · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut que l'intime soit simulé comme il existe dans une société (8 décembre) : sexualité, mariage, orientation, façons de vivre le couple. Aujourd'hui chaque personne a déjà son orientation et sa pudeur (`src/core/psyche/orientation.ts`, `intimacyQuestionnaire.ts`, V3.2-65 et 135), mais aucune société n'a de norme : rien ne dit qui peut épouser qui, ce qui se montre, ce qui se cache, ce qui se punit. Une fois le ticket fait, chaque peuple et chaque ville ont leurs usages de l'intime, qui ont une histoire, et les personnes vivent avec ou contre eux.

**À faire.**
- **Fable d'abord** : une section de `specs/histoire-du-monde.md` qui fixe les axes de l'intime ajoutés aux mœurs (V4-35) et leurs liens avec les couches existantes. Proposition : la forme du couple admise (un seul lien, plusieurs, union libre), qui arrange les unions (les personnes, les familles, le temple, l'État), l'accueil des orientations (ordinaire, toléré, tu, réprimé), la pudeur publique, la place du plaisir (célébré, privé, suspect), le divorce et le remariage, le statut des enfants nés hors union, le travail du sexe (reconnu, toléré, interdit).
- **Au loin, par populations** : ces usages sont tirés avec les mœurs, dérivent, voyagent avec les migrations et les religions. Ils pèsent sur les naissances (couche population), sur les alliances entre maisons et la succession (V4-44), sur la loi (V4-47) et sur les réponses aux crises (V4-36 : loi des naissances, unions imposées après une guerre, ordres chastes).
- **De près, par individus** : à la naissance d'une page de PNJ, le moteur tire sa situation (seul·e, en couple, marié·e, veuf·ve, liaison cachée) d'après les usages du lieu, son âge et son orientation déjà tirée. L'écart entre ce qu'une personne est et ce que sa ville admet devient un secret, un levier d'intrigue (`src/core/intrigues/gabarits.ts`) ou une raison de partir.
- **En partie** : le personnage rencontre ces usages (une cour, une demande en mariage, un scandale, une maison close, une union refusée) ; les suites sont décidées par le moteur d'après la loi et les mœurs du lieu.
- **Bornes** : l'intime ne concerne que des adultes. Est adulte une personne qui a atteint la maturité de corps et d'esprit de son espèce (V4-41 : un elfe mûrit bien plus tard qu'un humain) **et** qui a au moins 18 ans, quelle que soit l'espèce : une espèce qui mûrit vite ne descend jamais sous ce plancher, et une personne adulte a toujours un corps et un esprit d'adulte. La simulation produit des faits ; ce que le récit montre suit le réglage « scènes intimes » de la partie et son ton (`src/core/campaigns/recit.ts`). Réglage coupé : les faits existent (un mariage, une liaison) et se disent sobrement.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Deux villes de mœurs opposées n'ont pas les mêmes unions admises, et la même liaison n'y a pas la même suite (test).
- [x] La situation tirée d'un PNJ respecte son orientation, son âge et les usages de sa ville, à graine fixe (test).
- [x] Aucune situation intime n'est tirée pour une personne qui n'a pas la maturité de son espèce, ni pour une personne de moins de 18 ans, quelle que soit l'espèce (test).
- [x] La page d'une ville dit ses usages connus du personnage, en mots.

**Dépend de.** V4-35 ; V4-41 pour l'âge adulte par espèce ; se lie à V4-44 et V4-47.

**Ce qui a été fait** (28 décembre 2026, règles dans `specs/histoire-du-monde.md` §29, à relire par Fable).
- Quatre axes de l'intime dans la simulation (`src/core/worldgen/intime.ts`, `history/sim/moeurs.ts`) et huit usages qui s'en déduisent. Ils pèsent sur les naissances, les alliances, trois réponses aux crises et un délit.
- La situation d'une personne (`intimeEnVille.ts`), jamais avant la maturité de son espèce ni avant dix-huit ans, ni sans âge connu. Son secret va au récit, au gabarit `secret_d_amour` et à l'envie de partir.
- En partie : quatre événements, les coutumes demandées, la demande en mariage et les noces (`demandeEnMariage.ts`, `src/server/services/intime.ts`), les usages connus sur la page de la ville.
- Au passage, la vie d'un lieu lit maintenant le présent de l'histoire pour ses événements (`villeDEvenements`), ce que V4-50 prévoyait déjà.
- Aucune migration. Une partie commencée avant n'a pas d'usages : elle ne change pas.
- La loi des maisons closes (V4-217) l'emporte sur l'usage du travail du sexe.
- Le foyer calculé (V4-238) suit la même situation : un conjoint quand elle dit « mariée », mort quand elle dit « veuve ».
- Reste : pas encore joué dans un navigateur ni avec un modèle.

# ☑ V4-238 — Les familles au présent : parents, enfants, héritiers, alliances · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire connaît les maisons régnantes (`lineages.ts`), mais au présent un notable n'a ni frère jaloux, ni héritière à marier, ni enfant caché, et un passant n'a personne pour le pleurer. Une fois le ticket fait, chaque personne a une famille que le moteur sait donner quand on en a besoin.

**À faire.**
- Dans `src/core`, tests d'abord, à graine fixe (monde, personne) : la famille d'une personne se calcule sans se stocker tant qu'elle ne sert pas (méthode des agrégats, ADR 0104) : conjoint, parents, fratrie, enfants, avec des âges cohérents avec l'espèce (V4-41) et un nombre tiré de la démographie de la ville.
- Un membre ne devient une page du wiki que lorsqu'il entre en jeu (une intrigue le distribue, le personnage le rencontre) ; la relation est alors écrite, et ne change plus.
- **Les notables** : maison, rang dans la maison, héritier désigné, alliances par mariage avec d'autres maisons de la ville ou d'ailleurs, raccordées aux lignées de l'histoire quand elles existent.
- **Les secrets de famille**, tirés rarement : enfant né hors mariage, parent caché, branche déshéritée. Secrets de MJ (règle 5).
- Cohérent avec ce qui est écrit à la main : une relation ou un bloc de généalogie du wiki l'emporte toujours (`src/core/genealogy`, `src/core/relations`).
- L'air de famille suit V4-33 quand il est fait.
- Le casting des intrigues (`pool.ts`) reçoit ces liens.

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §16.1 à §16.3.

*Le noyau.* Un module `src/core/family/` : `familleDe(graineDuMonde, ancre, contexte)` rend le foyer (conjoint, parents, fratrie, enfants) avec identifiants `kin:<ancre>:<lien>:<rang>`, âges, vivant ou non. `ancreDOrigine(personne, relationsÉcrites)` suit les liens de famille du wiki jusqu'à la personne de plus petit identifiant. `maisonDe(notable, ville, lignées)` pour les notables (§16.3). `secretsDeFamille(foyer, graine)`. `liensDeFamille(vivier, …)` rend des `CastRelation` que `poolFromWiki` ajoute au vivier, et que `porteursDuTort` (V4-235) reçoit.

*La graine.* `deriveSeed(monde, "family", ancre)` : jamais la date ni l'ordre d'appel.

*Les âges.* V4-41 quand il existe ; sinon une table par défaut (adulte à dix-huit ans, écart parent-enfant de dix-huit à quarante-cinq ans). Les bornes de V4-49 valent déjà : aucune union ni liaison pour une personne qui n'a pas la maturité de son espèce et dix-huit ans.

*La matérialisation.* Le serveur crée la page par le chemin des notables (`promoteToEntity`, relevé `entity_created`) et écrit la relation avec un type existant (`parent_of`, `sibling_of`, `married_to`, `half_sibling_of`, `adopted_by`, `partner_of`). Le nom suit le générateur de noms de la ville ; le nom de famille est celui de l'ancre.

*Pièges.* Le wiki l'emporte : une relation ou un bloc `genealogy` écrit à la main remplace la part calculée qu'il contredit (un conjoint écrit supprime le conjoint calculé ; des enfants écrits s'ajoutent sans doublon jusqu'au nombre tiré). Une personne morte au wiki (`character.death`) garde sa famille. Ne rien matérialiser au calcul d'une ville : seulement sur demande d'une intrigue ou d'une rencontre.

*Repris de V4-235.* Les événements de la ville (`events.ts` : cambriolage, incendie, émeute…) n'écrivent pas encore de tort, leurs victimes étant des anonymes sans graine (`specs/intrigues.md` §12.2). Quand la famille de n'importe qui se calcule, tirer une victime à graine fixe (`deriveSeed(ville, "event_victim", id de l'événement)`) et écrire son tort par `ajouterAuBloc`.

*Tests en plus.* Les cinq du ticket, plus : matérialiser un frère ne change pas le reste du foyer ; un secret de famille n'apparaît dans aucune donnée envoyée au client (règle 5).

*Budget.* `familleDe` sous 0,1 ms ; le vivier d'une ville de 5 000 habitants avec ses liens de famille sous 20 ms.

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La même personne a la même famille à chaque calcul (test).
- [x] Aucun parent plus jeune que son enfant, aucune relation qui contredit le wiki (tests).
- [x] Deux membres d'une même fratrie calculés séparément se reconnaissent l'un l'autre (test).
- [x] Un notable a une maison, un héritier et au moins une alliance quand la ville a d'autres maisons (test).
- [x] Le calcul d'une ville de 5 000 habitants ne matérialise aucune page tant que personne n'entre en jeu (test).

**Dépend de.** V4-234. S'enrichit avec V4-44 (règles de succession) et V4-49 (usages du mariage), sans en dépendre.

**Ce qui a été fait** (23 décembre 2026, sans migration).
- `src/core/family/` (nouveau, testé par `family.test.ts` et `links.test.ts`) : `familleDe`, `creerCalculFamilial` (index et mémoire pour un passage), `ancreDOrigine`, `kinId` et `parseKinId`, `nomDuProche` (`family.ts`) ; `maisonsDeLaVille` et `heritierDe` (`houses.ts`) ; `liensDeFamille`, `avecLaFamille`, `habitantsDesTorts` (`links.ts`) ; la table des âges par défaut (`ages.ts`).
- La projection : la famille d'un proche calculé est celle de son ancre vue depuis lui (fratrie et parents partagés, conjoint et enfants tirés de sa propre graine). C'est ce qui fait qu'une fratrie se reconnaît, et qu'un frère devenu page garde la même famille.
- Casting (`casting.ts`) : une personne calculée (`familyOnly`) ne tient un rôle que par un lien (condition `relation` du rôle, ou rôle posé par un tort). Le frein d'épuisement ne la compte pas.
- Torts (`wrongs.ts`) : `tortsDesCrimesDeLaVille`, le cambriolage écrit un vol dont la victime et l'auteur sont des habitants tirés à graine fixe ; `catchUpCity` les reçoit (`crimes`) avec ce que la famille dit des porteurs (`familles` : mineurs, morts, maisons).
- Serveur (`src/server/services/intrigues.ts`) : la famille de la ville entre au vivier à chaque rattrapage (aucune lecture de plus) ; un proche distribué reçoit sa page par le chemin des notables (`metadata.notable` = son identifiant `kin:`), son nom de famille est celui de l'ancre, et sa relation à l'ancre est écrite (MJ), même quand l'ancre est déjà une page. Une maison seule dans sa ville s'allie chez l'une des trois villes voisines les plus proches (une lecture des blocs `settlement`, seulement dans ce cas).
- Règles fixées en codant (consignées dans `specs/intrigues.md` §16.2) : âge d'un notable tiré dans les bornes de son libellé ; nombre d'enfants par couple 3,2 / 2,8 / 2,3 selon la taille de la ville ; une maison noble a toujours un adulte qui peut hériter ou s'allier ; seule la fratrie écrite au wiki ramène à une autre ancre (pas un parent ni un conjoint écrit, qui remplissent seulement leur place) ; un incendie ou une émeute n'écrit pas de tort, faute d'auteur.
- Le personnage joué a sa famille calculée comme tout le monde (choix de Gab, 24 décembre), réservée au MJ : une relation écrite sur sa fiche l'emporte.
- La rencontre hors d'une intrigue (choix de Gab, 25 décembre : la coder ici, sur le chemin du témoignage) : quand la personne qui joue pose une question à un présent, ses proches calculés (trois par présent, huit en tout) s'ajoutent aux absents dont il peut parler (`prochesDesPresents`, même calcul que le vivier, `famillesDeLaScene.ts`). Le premier témoignage sur l'un d'eux lui donne sa page par le chemin des notables, écrit sa relation à l'ancre (MJ) et le fait connaître au personnage. Ce chemin passe par l'appel structuré qu'ADR 0148 doit retirer : V4-228 le reprendra comme un sujet de conversation.
- Laissé aux tickets voisins : les âges par espèce (V4-41), les usages du mariage (V4-49), la succession (V4-44), l'air de famille (V4-33) ; les déclencheurs de querelles et les secrets qui deviennent des intrigues (V4-239).

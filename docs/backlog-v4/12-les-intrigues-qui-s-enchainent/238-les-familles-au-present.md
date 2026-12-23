# ☐ V4-238 — Les familles au présent : parents, enfants, héritiers, alliances · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [ ] La même personne a la même famille à chaque calcul (test).
- [ ] Aucun parent plus jeune que son enfant, aucune relation qui contredit le wiki (tests).
- [ ] Deux membres d'une même fratrie calculés séparément se reconnaissent l'un l'autre (test).
- [ ] Un notable a une maison, un héritier et au moins une alliance quand la ville a d'autres maisons (test).
- [ ] Le calcul d'une ville de 5 000 habitants ne matérialise aucune page tant que personne n'entre en jeu (test).

**Dépend de.** V4-234. S'enrichit avec V4-44 (règles de succession) et V4-49 (usages du mariage), sans en dépendre.

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V4-239 — Les querelles de maisons : successions, mariages et enfants cachés · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Avec des familles (V4-238) et des torts (V4-235), il manque les histoires qui en vivent. Une fois le ticket fait, la mort d'un chef de maison ouvre une succession, un mariage scelle ou brise une alliance, un enfant caché réclame sa part : les querelles « à la Trône de Fer » que l'auteur demande, sans scénario écrit.

**À faire.**
- De nouveaux gabarits dans `gabarits.ts`, avec des conditions sur les liens de famille : succession disputée, tutelle d'un héritier trop jeune, alliance rompue, mariage qui déplaît à une tierce maison, enfant caché qui se révèle, déshérité qui revient, otage ou pupille d'une autre maison.
- **Les déclencheurs** viennent de l'état du monde, pas d'un dé nu : une mort (de vieillesse, de maladie, d'une intrigue, du personnage), un âge atteint, une guerre de l'histoire, une ruine.
- **Deux villes** : une alliance relie deux maisons de villes différentes ; l'intrigue germe dans une seule (`specs/intrigues.md` §11) et pose un tort dans l'autre.
- Une issue qui change qui règne passe par les faits qui pèsent de V4-220, pour que l'histoire annuelle la reprenne.
- Les règles de succession par peuple viennent de V4-44 ; sans lui, une règle simple par défaut (aînesse).

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §16.3, §18.1 (conditions `kin`, `house`, `age`), et les sept gabarits de maison du §18.3.

*Le langage.* Les trois conditions entrent dans `zRoleCondition` ; `castIntrigue` les lit sur les liens de famille du vivier (V4-238). `CastPerson` gagne `houseId?`, `houseRank?`, `age?`.

*Les déclencheurs.* `declencheursDeMaison(maison, faits, semaine)` : une mort (état `dead`, `character.death`, tort `death`), un âge atteint, une ruine, une guerre finie dans l'instantané. Un déclencheur ouvre son gabarit par `castIntrigue` avec les rôles de famille fixés ; il passe dans la germination après les torts et avant le hasard (§18.2).

*La succession.* Deux prétendants adultes de droits proches : `succession_disputee`. Un seul héritier adulte : rien. Un héritier trop jeune : `tutelle_d_un_heritier`. Sans V4-44, l'aînesse ; quand V4-44 existe, lire sa règle, sans la recopier.

*Deux villes.* L'intrigue germe dans une ville ; son tort s'écrit dans le bloc `wrongs` de la ville de la maison lésée (une écriture de plus dans le même lot).

*Qui règne.* Une issue qui tue ou écarte une personne régnante écrit `mort_de_notable` (V4-220) ; ne jamais écrire une succession soi-même. Tant que V4-220 n'est pas fait, l'issue s'en tient aux états et aux torts.

*Pièges.* Un tort `legendaire` porté par une maison peut durer des générations : la cible « aucune maison vidée » se tient par la borne de peur et le rang (§18.2), pas par un garde-fou propre.

*Tests en plus.* Les quatre du ticket, plus : un enfant caché ne se révèle qu'adulte ou à la mort du parent ; chaque gabarit de maison trouve preneur dans un vivier d'essai à trois maisons (à écrire dans `vivierEssai.ts`).

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La mort d'un chef de maison qui laisse deux prétendants ouvre une succession disputée (test).
- [x] Un chef qui laisse un seul héritier adulte n'en ouvre pas (test).
- [x] Une alliance rompue écrit un tort porté par l'autre maison (test).
- [x] Sur deux cents semaines, les querelles ne vident aucune maison de tous ses membres (test).

**Dépend de.** V4-236, V4-238.

**Ce qui a été fait** (25 décembre 2026, sans migration). Les règles fixées en codant sont dans `specs/intrigues.md` §16.4.
- Le langage (`template.ts`, `casting.ts`) : conditions `kin`, `house`, `age`, champ `opensOn` ; `CastPerson` gagne `houseId`, `houseRank`, `age`.
- `gabaritsDeMaison.ts` : les sept gabarits, hors de la banque tirée au sort. `querelles.ts` : `declencheursDeMaison`, `regneDe` (qui mène la maison, relu des faits), `ouvrirUneQuerelle`, `issueDeLaQuerelle`, `guerresDeLaVille`. `catchUp.ts` les tient chaque semaine, entre les torts et le hasard.
- Tests : `querelles.test.ts` (les quatre critères, l'enfant caché, chaque gabarit dans le vivier à trois maisons de `vivierEssai.ts`, deux cents semaines sur vingt graines) et `intrigues.querelles.test.ts` (le serveur, de bout en bout sur un monde en mémoire à deux villes, annulation comprise).
- Serveur (`src/server/services/intrigues.ts`) : les maisons voisines avec leur foyer et leur État, les morts datées des fiches, le tort écrit dans l'autre ville, son auteur au vivier là-bas. Coût : une lecture par semaine de jeu pour les fiches des membres de maisons qui ont une page ; les villes voisines (une lecture, puis quatre petites au plus) quand une maison n'a pas d'alliance ou qu'une guerre récente n'a pas encore son otage ; deux lectures et une écriture quand un tort part dans une autre ville.
- Corrigé en passant (V4-238) : un notable devenu page changeait d'âge, donc de famille, et les maisons pouvaient échanger leur numéro.
- Laissé aux tickets voisins : les règles de succession par peuple (V4-44), le fait `mort_de_notable` (V4-220).

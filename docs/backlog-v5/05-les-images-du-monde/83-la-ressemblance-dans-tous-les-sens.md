# ☑ V5-83 — La ressemblance vaut dans tous les sens · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2027-01-02-heredite-des-traits.md`. §3.

**Objectif.** L'hérédité ne joue que si le parent est connu avant l'enfant. Une sœur, ou un père rencontré après son fils, tire aujourd'hui ses traits au hasard de la ville. Une fois le ticket fait, toute la famille se ressemble, dans quelque ordre qu'on la rencontre.

**À faire.**
- Une fratrie (`sibling_of`, `half_sibling_of`) part des mêmes parents : à défaut de parents écrits, des parents calculés à graine fixe (`core/family`), les mêmes vus de chaque membre.
- Un parent rencontré après son enfant tire ses traits de façon à l'expliquer : ce que l'enfant porte déjà ne change jamais. Même règle pour un grand-parent.
- Un enfant adopté ne reçoit pas le physique de ses parents d'adoption, un enfant hors union reçoit celui de ses vrais parents. Rien ne le dit à la personne qui joue.
- `airsDeFamille` : dire la ressemblance quand le personnage **connaît** le lien (le nom de la page le dit, ou un témoignage l'a appris), même si la relation est réservée au MJ. Une filiation secrète reste tue (règle 5) : c'est le critère à tester d'abord.
- Dire aussi l'air de famille entre frères et sœurs.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Deux sœurs reliées seulement par `sibling_of` se reconnaissent autant que deux enfants de parents connus (test).
- [x] Rencontrer le fils puis la mère, ou la mère puis le fils : la même part de traits communs (test).
- [x] Une filiation secrète ne se lit dans aucun texte ni aucune donnée envoyée (test).

**Dépend de.** V5-82.

**Ce qui a été fait** (2 janvier 2027, sans migration).
- `core/family/filiation.ts` : les parents de naissance de chacun. Une fratrie partage ceux qu'une page nomme, sinon deux parents supposés, sans page, les mêmes pour tous ; une demi-fratrie en partage un. Ce ne sont pas ceux du calcul des familles : ils ne servent qu'au visage.
- `traits.ts` : qui a des enfants ou des petits-enfants déjà décrits se tire pour les expliquer, avec la même règle d'hérédité lue à l'envers. Aucune page déjà écrite ne change.
- Un enfant adopté dont la page naît est lié par `adopted_by`, plus par `parent_of`.
- `airsDeFamille` : parent, enfant, frère ou sœur, deux airs au plus, et seulement si le lien est su (visible sur le wiki, dit par le nom d'une page ou par un témoignage que la personne qui joue peut lire).
- Non essayé dans une vraie partie. Un enfant adopté dont la page est née avant ce ticket garde son lien `parent_of`. Détail : `specs/histoire-du-monde.md` §30.5.

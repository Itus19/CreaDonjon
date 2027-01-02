# ☐ V5-83 — La ressemblance vaut dans tous les sens · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Deux sœurs reliées seulement par `sibling_of` se reconnaissent autant que deux enfants de parents connus (test).
- [ ] Rencontrer le fils puis la mère, ou la mère puis le fils : la même part de traits communs (test).
- [ ] Une filiation secrète ne se lit dans aucun texte ni aucune donnée envoyée (test).

**Dépend de.** V5-82.

**Ce qui a été fait** (à remplir à la clôture).

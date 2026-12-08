# Backlog V4 — 6. L'hérédité des traits

Souhait de l'auteur (8 décembre 2026) : des personnes typées selon les lieux et l'histoire, et des familles qui se ressemblent. Cohérent, pas central, et pas hyper fidèle : ce n'est pas un simulateur de génétique.

Trois niveaux, dont deux seulement se font :

- **Par populations** (V4-32) : chaque peuple porte une répartition de traits, qui suit ses migrations dans l'histoire du monde. Une personne tire ses traits dans la répartition de son lieu.
- **Par familles** (V4-33) : pour les personnes dont les parents sont connus (dynasties, figures de l'histoire, héritier ou héritière du personnage), l'enfant tire ses traits de ses parents.
- **Par individus sur toute l'histoire** : écarté. La simulation travaille par populations (ADR 0137) ; le résultat visible serait le même.

Enfants de deux espèces (V4-34, choix de l'auteur) : pas d'espèce intermédiaire ; l'enfant prend les traits de jeu de l'un des deux parents, et son physique mêle les deux.

## Les règles qui tiennent

- Tout vit dans `src/core`, tests d'abord, tirages à graine fixe (règle 19).
- Les traits sont des faits tirés par le moteur, jamais par l'IA (ADR 0148) ; le portrait écrit vient de V4-31.
- Les espèces et leurs traits de jeu viennent du ruleset (règle 18) : ce thème ne crée aucune règle.
- Hors du chemin critique (`docs/CAP.md` §4) : après V4-31, quand l'auteur le demande.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-32](32-les-traits-suivent-les-peuples.md) | ☐ | Opus | sans | Les traits physiques suivent les peuples dans l'histoire du monde |
| [V4-33](33-les-enfants-ressemblent-a-leurs-parents.md) | ☐ | Opus | sans | Les enfants ressemblent à leurs parents, dans les familles connues |
| [V4-34](34-les-enfants-de-deux-especes.md) | ☐ | Opus | sans | Les enfants de deux espèces : les règles de l'une, le physique des deux |

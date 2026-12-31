# ☐ V4-424 — Créer un personnage quand les règles n'ont pas de classe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'assistant de création, les personnages tirés au sort (« un par classe ») et la montée de niveau supposent une classe. Une fois le ticket fait, un ruleset sans classes mène à une création sans cette étape.

**À faire.**
- Revérifier d'abord le constat C9 de l'audit dans le code.
- L'assistant saute l'étape que le profil ne contient pas ; les personnages tirés au sort se tirent d'après les origines du ruleset.
- Le reste (compétences, dons et défauts, origines) appartient aux tickets des règles sans classes, pas à celui-ci.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Avec un ruleset sans classe, l'assistant se termine sans classe (test).
- [ ] Avec le SRD, rien ne change (test).

**Dépend de.** V4-416 ; les tickets des règles sans classes (pas encore écrits).

**Ce qui a été fait** (à remplir à la clôture).

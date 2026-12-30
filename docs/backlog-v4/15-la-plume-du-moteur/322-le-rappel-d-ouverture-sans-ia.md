# ☐ V4-322 — Le rappel d'ouverture et le résumé de séance, composés par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §10 · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** V3.2-259, 262 et 263 (résumé de scène, carnet du personnage, rappel « la dernière fois ») attendent une IA et des séances jouées. Le journal porte pourtant tout ce qu'il faut. Une fois le ticket fait, rouvrir une partie affiche un rappel de quelques phrases, et chaque journée de jeu se referme sur un résumé, sans modèle.

**À faire.**
- Choisir les faits qui comptent par leur poids (plan, V4-306) : morts, combats, rencontres nouvelles, quêtes prises ou finies, lieux atteints, argent gagné ou perdu.
- Les dire au passé composé et à l'imparfait (accord, V4-305), dans l'ordre, liés par le temps (« le lendemain », « trois jours plus tard »).
- Le rappel d'ouverture : où l'on est, avec qui, ce qui pressait. Le résumé de journée : dans le carnet du personnage.
- Rien n'est stocké qui se recompose du journal ; si un résumé doit être gardé pour ne pas relire tout le journal, dire ce que cela pèse et s'arrêter pour demander.
- Dire dans les trois tickets V3.2 ce que ce ticket reprend et ce qui leur reste.

**Sous-tâches Haiku** : mettre à jour les renvois dans V3.2-259, 262 et 263.

**Critères d'acceptation**
- [ ] Une partie de banc de cent tours rouverte affiche un rappel de trois à six phrases, sans modèle (test).
- [ ] Le rappel ne cite que ce que le personnage a vécu ou appris (test).
- [ ] Le coût en lectures de la base à l'ouverture est écrit dans le ticket (`docs/QUOTAS.md`).

**Dépend de.** V4-303 (faits typés au journal), V4-305, V4-306, V4-311.

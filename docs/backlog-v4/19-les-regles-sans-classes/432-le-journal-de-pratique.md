# ☐ V4-432 — Le journal de pratique : des heures gardées, des niveaux recalculés · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [19-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le socle de tout le thème. Une fois le ticket fait, une entité garde des heures par compétence et le noyau en déduit son niveau.

**À faire.**
- Noyau pur, tests d'abord : heures vers niveau (§2.2), sources et multiplicateurs sans cumul (§3.1), 8 heures par jour, le quart crédité à la compétence de fond (§2.4).
- Le stockage des heures par entité et par compétence : **changement de schéma**, à annoncer à l'auteur avec son SQL avant de l'écrire (règle « quand t'arrêter »), et à porter dans `docs/SCHEMA.md`.
- Deux entrées : le moteur (un jet, une activité) et le MJ (heures accordées). Aucun niveau gardé (règle 16).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] 480 heures donnent le niveau 7, 100 000 le niveau 20 (test).
- [ ] Un maître et un livre ensemble comptent ×2, pas ×3 (test).
- [ ] La neuvième heure d'une journée ne crédite rien (test).
- [ ] Avec un ruleset à classes, rien ne change (test).

**Dépend de.** V4-416 (le profil).

**Ce qui a été fait** (à remplir à la clôture).

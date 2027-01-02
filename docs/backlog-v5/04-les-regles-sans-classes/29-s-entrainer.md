# ☑ V5-29 — S'entraîner : un geste long, un maître, un livre · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, le personnage s'entraîne des jours ou des mois et le monde avance pendant ce temps (§3.3).

**À faire.**
- Le geste : quoi, auprès de qui ou dans quel livre, combien de jours. Calendrier, train de vie (V4-97), gages, rattrapage du monde, interruption par un événement proche.
- Fondre avec les études de V4-345 (`rules/etudes.ts`, jours fixes aujourd'hui) : une seule mécanique, lue selon le profil. Un livre a un niveau et une langue.
- Un PNJ enseigne jusqu'à son niveau, s'il le veut bien : son attitude et le rite de V4-275 en décident.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Trente jours auprès d'une maîtresse de niveau 9 créditent 480 heures et jamais au-delà du niveau 9 (test).
- [x] Un traité elfique ne s'étudie pas sans Elfique 6 (test).
- [x] Avec le SRD, les études de V4-345 sont inchangées (test).

**Dépend de.** V5-20, V4-345.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- `src/core/rules/entrainement.ts` lit la phrase, trouve la compétence et joue les journées par le même journal que les jets. `src/server/services/entrainement.ts` trouve la source, son prix et ce qui interrompt ; le tour avance d'autant, et le monde rattrape comme après un voyage.
- La demande de leçon de V4-275 (5 de renom) s'ouvre dans la conversation, dans un jeu de règles sans classes seulement.
- Un objet du sac peut être un livre qui enseigne (`manual`) : compétence, niveau, langue.
- Avec un ruleset à classes, la phrase suit son cours d'avant et les études de V4-345 ne changent pas.

**Limites**
- Un PNJ n'enseigne que s'il a des heures : depuis V5-47, sa fiche les lui donne.
- ~~Aucun livre qui enseigne n'est encore en vente ni dans un butin.~~ Comblé le 2 janvier 2027 : l'étal d'un marché en vend, un trésor en garde parfois un (spécification §3.3).
- Pas de tirage d'incident pendant ces journées : seules les échéances connues interrompent. Les intrigues, elles, se rattrapent à la fin.
- Les magies s'apprennent en ville comme le reste jusqu'à V5-39, qui dira où la magie s'enseigne.

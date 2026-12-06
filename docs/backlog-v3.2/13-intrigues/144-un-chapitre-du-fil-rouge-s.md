# ☑ V3.2-144 — Un chapitre du fil rouge s'ouvre aussi à l'arrivée dans une ville · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Demande de l'auteur (5 décembre) : lever la limite de V3.2-114. Un chapitre ne s'ouvrait qu'au passage d'une semaine pendant un tour, parce qu'à l'arrivée la scène ne dit pas qui joue, et le personnage n'était donc pas dans le vivier.

- À l'arrivée dans un lieu (`setScene`), le moteur lit le personnage joué de la partie (le PJ de `campaign_characters`) et le met dans le vivier, comme pendant un tour.
- Une ville dont la semaine est déjà rattrapée fait quand même un passage complet à l'arrivée quand le fil a encore un chapitre à ouvrir (`hasChaptersLeft`). Le rattrapage n'y fait rien de plus : aucune semaine à simuler.

**Critères d'acceptation**
- [x] Tests : tant qu'il reste un chapitre, une arrivée le cherche ; plus aucun, elle ne fait rien de plus.

**Coût.** À l'arrivée seulement : une lecture des personnages de la partie ; dans une ville déjà rattrapée, le passage complet (liens, intrigues, réglages, calendrier, notables) tant que le fil a un chapitre à ouvrir.

# ☐ V4-358 — Les énigmes que le moteur vérifie (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Huit mécanismes d'énigme dont le moteur tient l'état, tire la solution d'un fait du monde et vérifie la réponse (`specs/histoire-du-monde.md` §32.5).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `MECANISMES` (huit), chacun : son état, `estResolue(etat, solution)`.
2. `solutionDe(lieu, niveau, mécanisme)` : tirée à graine fixe d'un fait (frise, généalogie, motif, calendrier) ; l'indice est ce fait.
3. Les sources d'indice, dont l'inscription (lue par qui connaît la langue : `lireLInscription`, V4-383) et la légende déformée.
4. Le jet qui donne un indice de plus, deux au plus ; jamais la réponse ; pas de réussite automatique.
5. Les cinq autres chemins et leur coût ; l'erreur qui déclenche un piège ou remet à zéro, jamais d'impasse.
6. Les gestes sur le plan et les demandes : brancher sur les formes existantes.

À ne pas faire : demander à un modèle de juger une réponse ; une énigme sans autre chemin.

**Critères d'acceptation**
- [ ] Chaque mécanisme a un test : résolu par la bonne réponse, pas par une autre.
- [ ] Chaque énigme tirée cite le fait dont sa solution sort.
- [ ] Sur mille niveaux tirés, aucune porte sans autre chemin.

**Dépend de.** V4-356.

**Ce qui a été fait** (à remplir à la clôture).

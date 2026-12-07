# ☑ V3.2-267 — Une question dans la fiction n'est pas une question au MJ · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** `looksLikeQuestion` renvoie vrai dès qu'un texte finit par « ? », et met en avant le bouton « MJ » pour une réplique adressée à un PNJ. Reprend V3.1-226.

**À faire.**
- Reprise de : V3.1-226 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le « ? » seul ne décide de rien (tests du noyau : `intent.test.ts`).
- [x] « Je dis : "y a-t-il un responsable ?" » et « je demande à Mabelle si… » mettent « Jouer » devant ; « est-ce que je peux escalader ce mur ? » garde « MJ » devant.

**Dépend de.** rien.

**Ce qui a été fait** 2026-12-07. `looksLikeQuestion` (`src/core/rules/intent.ts`) reconnaît d'abord la parole dans la fiction : verbe de parole à la première personne en tête (`SPEECH_STARTERS_FR`, `src/i18n/fr.ts`) ou réplique ouverte par un guillemet, sauf si elle s'adresse au MJ. `IntentBar` passe la liste. Vérifié par 4 tests du noyau. Reste : un destinataire présent dans la scène (« Mabelle, y a-t-il… ») n'est pas reconnu, car `IntentBar` ne reçoit pas les noms des présents ; à faire si le besoin se confirme.

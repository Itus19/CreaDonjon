# ☑ V3.2-157 — Ce que le personnage fait devant un PNJ change ce qu'il ressent · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en codant V3.2-154 (6 décembre) : en solo, aucun geste du personnage n'écrit de souvenir dans `attitude_events` chez les PNJ qui le voient. Rendre une bourse, insulter, menacer : l'attitude ressentie ne bouge pas, et la rubrique « Ce qui a changé son attitude » du volet reste vide. `specs/psyche-pnj.md` §5 le prévoit : un cran appliqué et journalisé, deux crans et plus signalés à la personne qui joue.

**À faire.**
- La narration propose un changement d'attitude d'un présent envers le personnage (axe et sens en bande, jamais un nombre), avec la cause en une phrase ; le moteur pose le chiffre, borne l'amplitude et écrit le souvenir (`addAttitudeEvent`, origine `ai`, lié au tour).
- Consigné dans `ai_proposals` (règle 9), défait par « Annuler ce tour » par un souvenir compensatoire, comme la façade (V3.2-15).
- Règles 8, 9 ; ADR 0111 (façade), `specs/psyche-pnj.md` §1.5 et §5.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un geste vu par un PNJ écrit un souvenir lié au tour, que son volet montre dans « Ce qui a changé son attitude ».
- [x] Un changement de deux crans ou plus est signalé ; « Annuler ce tour » le défait.

**Dépend de.** V3.2-154.

**Ce qui a été fait** (6 décembre). Noyau `src/core/psyche/ressentiDuGeste.ts` : `jugerRessentis` (un PNJ réel de la pièce, une cause, une paire et un axe par tour, trois au plus ; le moteur pose le delta brut de l'ampleur nommée, broutille 3, notable 8, marquant 25, dans les fourchettes de la spec ; le bouleversement n'est pas proposable, faute de confirmation ; signalement à deux crans **perçus** ou plus, donc jamais sous une façade, ADR 0111) et `compensationDuRessenti` (le delta brut qui retire l'écart du tour malgré l'amortissement). Narration : champ `npc_feelings` (`npc_id`, `axis`, `toward` more ou less, `weight`, `cause`) dans `soloNarrationProposal.ts` et sa consigne dans `narrationPrompt.ts`. Serveur `src/server/services/ressentiDuGeste.ts` : `appliquerRessentis` écrit le souvenir (`addAttitudeEvent`, origine `ai`, lié au tour, la cause pour résumé), consigne chaque décision dans `ai_proposals` (`set_attitude`, charge utile `ressenti`, aucune migration), et ajoute au fil une ligne « Bram te regarde autrement : désormais ouvert. » pour un revirement net. « Annuler ce tour » (`turnUndo.ts`) écrit un souvenir compensatoire d'origine `system`, lié au même tour, résumé « Tour annulé : … » ; `souvenirsVusParLui` cache alors le geste annulé. Tests : `src/core/psyche/ressentiDuGeste.test.ts`, `aveux.test.ts`, `src/server/services/ressentiDuGeste.test.ts`, `soloNarrationProposal.test.ts`. À vérifier avec le modèle local (« À vérifier par l'auteur »). La réputation qui prolonge ces gestes : thème [17-reputation](../17-reputation/00-contexte.md), V3.2-165 à 170.

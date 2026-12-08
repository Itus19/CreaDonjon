# ☐ V4-19 — Un contexte de tour court, sous budget · `L` · **avec modèle IA** · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La consigne système fait environ 8 000 caractères et le contexte du tour empile une quinzaine de consignes fixes (`src/core/ai/narrationPrompt.ts`, `src/core/ai/turnContext.ts`). Sur un processeur seul, c'est ce qui se relit à chaque tour. Une fois le ticket fait, le rôle « conteuse » tient le budget de l'ADR 0148 (point 5), et un test l'empêche de regonfler.

**À faire.**
- **Fable d'abord** : la consigne courte du rôle « conteuse », rédigée dans `specs/module-joueur-et-solo.md` (rôle, personne du récit, registre, agentivité, « chaque tour fait avancer », limites des contenus matures), et l'ordre des sections du contexte.
- Une consigne système propre au rôle « conteuse » : 600 jetons au plus hors registre et précisions de la table. Aucune mention d'un champ à remplir.
- Un contexte rangé **du plus stable au plus changeant** (lieu, présents, puis les faits du tour en dernier), pour que le serveur du modèle réutilise ce qu'il a déjà lu tant qu'on reste dans la scène.
- **Seules les consignes utiles à ce tour** : pas de consigne d'argent sans marchand, de quête sans quête, de plan hors d'une pièce.
- **Le secret du MJ n'entre que s'il agit ce tour** (ADR 0148, point 6) ; les autres restent hors du contexte.
- Un budget par section, en caractères (le noyau n'a pas de tokeniseur), et une coupe propre quand une section déborde : les présents à qui l'on parle d'abord, puis les plus proches.
- Le bouton « MJ » (`soloGmQuestion.ts`) reçoit le même contexte court.
- Le contenu du wiki reste encadré comme de la donnée (règle 10).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un test échoue si la consigne ou le contexte d'un tour type dépasse son budget.
- [ ] Deux tours de suite dans la même scène partagent le même début de contexte (test sur le préfixe commun).
- [ ] Un secret que le moteur n'a pas fait agir est absent du contexte (test).
- [ ] V4-16 rejoué : la durée d'un tour avant et après, dans le compte rendu.

**Dépend de.** V4-17, V4-18. Les lignes directrices de Fable.

**Ce qui a été fait** (à remplir à la clôture).

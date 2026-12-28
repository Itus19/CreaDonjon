# ☑ V4-19 — Un contexte de tour court, sous budget · `L` · **avec modèle IA** · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Un test échoue si la consigne ou le contexte d'un tour type dépasse son budget.
- [x] Deux tours de suite dans la même scène partagent le même début de contexte (test sur le préfixe commun).
- [x] Un secret que le moteur n'a pas fait agir est absent du contexte (test).
- [ ] V4-16 rejoué : la durée d'un tour avant et après, dans le compte rendu. (V4-16 se mesure sur la Surface : reporté à la fin du backlog V4.)

**Dépend de.** V4-17, V4-18. Les lignes directrices de Fable.

**Ce qui a été fait** (27 décembre 2026).
- **Lignes directrices** (Fable) : `specs/module-joueur-et-solo.md` §B5, la consigne mot à mot, l'ordre et le plafond des sections, les petites consignes, deux exemples.
- **La consigne** (`consigneConteuse`) : elle dit quoi faire plutôt que quoi éviter. Au cran petit, 1 591 caractères sur les 2 100 permis, hors registre et contenus matures ; ceux-ci sont inchangés, limites comprises.
- **Le contexte** (`contexteConteuse`) : le personnage, le lieu, les présents, les récits, puis le tour, les faits en tout dernier. Chaque section a son plafond en caractères (`plafonds`, `cransDuRecit.ts`) et se coupe à la phrase ; si l'ensemble déborde encore, elles cèdent la place dans l'ordre de la spec, et les présents se réduisent à une ligne courte. Les faits, l'action, le lieu et le personnage restent entiers.
- **Les petites consignes** n'entrent qu'avec leur section (prix, route, oracle, interlocuteur…).
- **Le secret du MJ** : rien ne l'apporte au récit en texte simple. Quand le moteur en fera agir un (V4-21, V4-22), il écrira dans les faits ce qui s'en voit.
- **Le bouton « MJ »** : sa consigne propre (622 caractères) et le même contexte au cran de la partie, avec les faits du dernier tour et l'état du personnage, qu'il ne recevait pas. Il ne lit plus la page du MJ : une réponse ne peut plus dévoiler une quête que le personnage ignore. En local, il s'arrête au silence, plus au bout de 45 s.
- **Ne change pas** : l'ancien récit structuré (cran grand, « L'IA propose encore ») garde sa longue consigne et ses secrets encadrés, jusqu'à V4-24.

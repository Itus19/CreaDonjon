# ☑ V3.2-272 — Un tour ne fait plus attendre deux fois le modèle · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 (`docs/historique/cablage-mesures.md` §8) : avec le modèle local de l'auteur, un tour libre dure environ 100 s, parce que deux appels d'IA se suivent (le classement `solo_classify`, puis la narration `solo_turn`), chacun jusqu'à son délai de 45 s ; 37 des 40 jetons d'un classement partent en « réflexion ». Une fois le ticket fait, un tour libre ne fait plus qu'un appel d'IA quand la phrase est claire, et aucun appel ne paie de réflexion inutile.

**À faire.**
- Le lexique (V3.2-21) tranche d'abord ; le classement par le modèle ne part que si la phrase est ambiguë (aucune lecture, ou plusieurs compétences possibles). Cela revient sur ADR 0113 : **nouvel ADR** (contexte, options, décision, conséquences), à faire valider par l'auteur avant le code.
- Couper la réflexion du modèle pour le classement et la narration quand le fournisseur le permet (paramètre de requête de l'adaptateur OpenAI compatible, derrière `AiProvider`, règle 12), et borner la sortie du classement.
- Garder la règle 8 (le moteur choisit la compétence et le DD) et la règle 13 (`ai_usage_log` à chaque appel).

**Critères d'acceptation**
- [x] Une phrase claire (« je fouille la pièce », « je dors huit heures ») ne déclenche aucun appel `solo_classify` (test).
- [x] Une phrase ambiguë le déclenche toujours (test).
- [x] La requête envoyée au modèle demande une réponse sans réflexion quand l'adaptateur le permet (test de l'adaptateur).
- [ ] Mesure rejouée (au bloc « Vérifications de l'auteur » du backlog V4 : le cloud ne joint pas LM Studio ; décompte d'après le code ci-dessous) (`CREADONJON_MESURE=1`) sur les cinq tours types : le nombre d'appels d'IA par tour est consigné avant/après.

**Dépend de.** Rien. ADR à écrire d'abord.

**Ce qui a été fait** (7 décembre, ADR 0145).
- `src/core/rules/classementDuTour.ts` (`decideClassement`) et `lectureSure` (`src/core/rules/intent.ts`) : un test que la phrase désigne sans doute (verbe qui désigne sa compétence, seul verbe d'action hors hypothèse ; ou « jet de… » en toutes lettres) prend le palier « moyen » (DD 15) sans modèle, réussite automatique gardée ; un sommeil (`sommeilDemande`) ne se classe pas ; tout le reste part au modèle comme avant. Les tests de la fiche sortent de `turnIntent.ts` vers `src/i18n/testsDeLaFiche.ts`, pour relire la phrase sans relire la fiche.
- `CompletionRequest.disableThinking` : l'adaptateur compatible OpenAI envoie, en local seulement, `chat_template_kwargs.enable_thinking = false` et `reasoning_effort = "none"` ; un 400 ou 422 fait reprendre l'appel sans eux, et le serveur ne les reçoit plus. Classement (borné à 256 jetons) et narration le demandent.
- Appels d'IA par tour type, avant → après : libre sans jet (« je regarde autour de moi ») 2 → 2, réflexion coupée ; déplacement 2 → 2, réflexion coupée ; jet lu par le lexique (« je scrute la rue ») 1 → 0 avant la pastille ; sommeil 2 → 1 ; attaque 0 → 0.
- Le DD fin, d'après la chose visée et la scène, est une demande de l'auteur à part (fil du ticket).

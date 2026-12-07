# ☐ V3.2-272 — Un tour ne fait plus attendre deux fois le modèle · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 (`docs/historique/cablage-mesures.md` §8) : avec le modèle local de l'auteur, un tour libre dure environ 100 s, parce que deux appels d'IA se suivent (le classement `solo_classify`, puis la narration `solo_turn`), chacun jusqu'à son délai de 45 s ; 37 des 40 jetons d'un classement partent en « réflexion ». Une fois le ticket fait, un tour libre ne fait plus qu'un appel d'IA quand la phrase est claire, et aucun appel ne paie de réflexion inutile.

**À faire.**
- Le lexique (V3.2-21) tranche d'abord ; le classement par le modèle ne part que si la phrase est ambiguë (aucune lecture, ou plusieurs compétences possibles). Cela revient sur ADR 0113 : **nouvel ADR** (contexte, options, décision, conséquences), à faire valider par l'auteur avant le code.
- Couper la réflexion du modèle pour le classement et la narration quand le fournisseur le permet (paramètre de requête de l'adaptateur OpenAI compatible, derrière `AiProvider`, règle 12), et borner la sortie du classement.
- Garder la règle 8 (le moteur choisit la compétence et le DD) et la règle 13 (`ai_usage_log` à chaque appel).

**Critères d'acceptation**
- [ ] Une phrase claire (« je fouille la pièce », « je dors huit heures ») ne déclenche aucun appel `solo_classify` (test).
- [ ] Une phrase ambiguë le déclenche toujours (test).
- [ ] La requête envoyée au modèle demande une réponse sans réflexion quand l'adaptateur le permet (test de l'adaptateur).
- [ ] Mesure rejouée (`CREADONJON_MESURE=1`) sur les cinq tours types : le nombre d'appels d'IA par tour est consigné avant/après.

**Dépend de.** Rien. ADR à écrire d'abord.

**Ce qui a été fait** (à remplir à la clôture).

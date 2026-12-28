# 0145 — Le lexique tranche d'abord ; le modèle ne classe que les phrases ambiguës

**Date :** 2026-12-07
**Statut :** acceptée le 7 décembre 2026 (fusion de V3.2-272 décidée par l'auteur) ; amende l'ADR 0113 §1 et §7. Le palier « moyen » du point 2 est provisoire : l'auteur veut un DD fin, calculé par le moteur d'après la difficulté réelle : voir l'ADR 0147 (V3.2-277).

## Contexte

L'ADR 0113 fait classer **chaque** tour libre par le modèle (`solo_classify`) avant de le jouer. Mesuré par V3.2-246 (`docs/historique/cablage-mesures.md` §8) avec le modèle local de l'auteur : un tour libre dure environ 100 s, parce que le classement puis la narration (`solo_turn`) se suivent, chacun jusqu'à son délai de 45 s ; 37 des 40 jetons d'un classement partent en « réflexion ». L'IA fait plus de 90 % de la durée d'un tour. Or beaucoup de phrases n'ont pas besoin du modèle pour savoir s'il faut un jet : « je fouille la pièce » désigne l'Investigation sans ambiguïté, « je dors huit heures » est un sommeil que le moteur traite déjà seul (ADR 0112, V3.2-26).

## Options

- **A — Garder un classement à chaque tour**, mais plus court et sans réflexion. Gagne du temps sur chaque appel, garde deux appels en série.
- **B — Fondre classement et narration en un seul appel.** Impossible sans casser la règle 8 : la narration raconte l'issue, qui dépend du jet, donc du classement ; il faudrait que le modèle juge l'issue lui-même.
- **C — Le lexique tranche ce dont il est sûr, le modèle ne classe que le reste.** Retenu, avec A en plus pour les appels qui restent.

## Décision

1. **Une phrase claire ne part pas au modèle.** Elle est claire quand le moteur la lit seul, sans doute possible :
   - **un verbe qui désigne sa compétence** (« fouiller », Investigation ; « escalader », Athlétisme ; liste `INTENT_VERBS_FR` avec `actionId`), hors hypothèse, et que c'est bien ce test que la barre envoie ;
   - **une demande de jet en toutes lettres** (« jet d'Histoire ») : la personne qui joue a choisi le test ;
   - **un sommeil** (`sommeilDemande`) : le moteur applique déjà le repos long, aucun jet.
2. **Une phrase claire avec un test prend le palier « moyen »** (DD 15, le DD courant de D&D 2024). La réussite automatique de l'ADR 0113 §3 reste : si le pire jet atteint 15, aucun dé. Le DD opposé d'un PNJ (V3.2-82) et la reconnaissance d'un sort (V3.2-147) l'emportent toujours sur ce palier. Le joueur peut toujours saisir un DD ou « Changer ».
3. **Tout le reste part au modèle, comme avant** : aucune lecture, un verbe qui ne dit que la famille, une phrase sans verbe, une parole, un déplacement. Le contrat de 0113 ne change pas (liste fermée, palier, oracle, repli sur le lexique).
4. **Aucun appel ne paie de réflexion inutile.** Pour un fournisseur local, l'adaptateur compatible OpenAI demande une réponse sans réflexion (`chat_template_kwargs.enable_thinking = false`, `reasoning_effort = "none"`) ; s'il refuse ces champs (400, 422), l'appel repart sans eux. Un fournisseur distant ne les reçoit pas. Le classement est borné à 256 jetons de sortie.
5. Inchangé : le moteur choisit la compétence et le DD (règle 8), `ai_usage_log` à chaque appel (règle 13), le jeu ne bloque jamais sur l'IA.

## Conséquences

- Un tour clair sans jet (sommeil) ne fait plus qu'un appel, la narration. Un tour clair avec jet n'en fait aucun avant la pastille.
- Le palier « moyen » est moins fin que celui du modèle : une fouille facile coûte un jet qu'un modèle aurait jugé trivial. Le joueur garde « Sans jet ».
- LM Studio ignore parfois `enable_thinking` selon le modèle et son gabarit (signalé pour Gemma 4 et Qwen 3.5) : dans ce cas, le seul remède est un modèle sans réflexion ou le gabarit modifié dans LM Studio. La vérification sur le poste de l'auteur va au bloc de fin du backlog V4.

## Amendement du 28 décembre 2026 (V4-25)

Le point 3 ne vaut plus que pour le rôle complet (cran grand, avec propositions). Quand l'IA ne fait que conter (ADR 0148), **aucune phrase ne part au modèle** : là où le lexique hésite, la barre propose deux ou trois tests et « Sans jet » (`testsProbables`), et la personne choisit. Ce qui n'est pas un geste à risque se joue sans question ; une question posée au monde lance l'oracle à « incertain ».

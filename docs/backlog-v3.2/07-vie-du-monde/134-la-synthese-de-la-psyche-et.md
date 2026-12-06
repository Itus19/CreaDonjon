# ☑ V3.2-134 — La synthèse de la psyché et du caractère · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Sonnet.** Demande de l'auteur : à la fin du questionnaire, un écran qui rassemble les blocs de psyché et de caractère pour une vue d'ensemble.

**Critères d'acceptation**
- [x] Après « Appliquer », un écran montre l'identité (espèce, classes, historique, pronoms), le tempérament et les convictions (radars et bandes nommées), les prioritaires, les aspirations, les centres d'intérêt et l'intimité, puis « Continuer » vers la suite. (`lib/ui/synthesePsyche.test.ts`)
- [x] Réservé à qui peut modifier la fiche (règle 5). Planche du catalogue (Solo, « Questionnaire de psyché »).

**Réalisé.** Page `/m/[monde]/questionnaire/[fiche]/synthese`, composant `SynthesePsyche` sans état, rendu côté serveur.

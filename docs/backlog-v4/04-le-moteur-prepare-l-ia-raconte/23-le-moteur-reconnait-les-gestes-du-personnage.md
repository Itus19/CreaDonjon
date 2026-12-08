# ☐ V4-23 — Le moteur reconnaît les gestes du personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce qu'un geste change au ressenti d'un présent (`npc_feelings`, V3.2-157), les hauts faits (`pc_deed`, V3.2-166) et le surnom (`pc_title`, V3.2-170) sont aujourd'hui nommés par le récit. Une fois le ticket fait, le moteur les lit sur la phrase et sur le résultat du tour.

**À faire.**
- Dans `src/core`, tests d'abord : un lexique des gestes (rendre, donner, aider, soigner, insulter, menacer, voler, duper, épargner, libérer, profaner…) rattaché aux axes de relation et à la liste fermée des hauts faits, sur le modèle de `INTENT_VERBS_FR`.
- L'ampleur vient du résultat : un vol réussi sans témoin ne change le ressenti de personne ; un jet d'Intimidation réussi pèse plus qu'un raté.
- Le surnom : une table par nature de haut fait, tirée à graine fixe quand la renommée passe le seuil.
- Un geste que le lexique ne lit pas ne change rien. C'est assumé : mieux vaut un geste ignoré qu'un geste inventé.
- Sert les deux rôles (ADR 0148, point 8).

**Sous-tâches Haiku** : recenser les verbes de geste déjà présents dans `src/i18n/fr.ts`.

**Critères d'acceptation**
- [ ] « je lui rends sa bourse » puis « je l'insulte » : chacun pose sa cause dans « Ce qui a changé son attitude », sans modèle (tests).
- [ ] Un absent n'a rien vu (test).
- [ ] « Annuler ce tour » retire la cause, comme aujourd'hui.

**Dépend de.** V4-17.

**Ce qui a été fait** (à remplir à la clôture).

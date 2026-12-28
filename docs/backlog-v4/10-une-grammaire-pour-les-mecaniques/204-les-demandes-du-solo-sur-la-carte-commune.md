# ☑ V4-204 — En solo, toutes les demandes passent par la carte commune du fil · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, `CarteReaction`, `CarteOpportunite`, `CartePret`, `QuestionVigilant` et la pastille de jet rendent la carte commune dans le fil.

**À faire.**
- Forme : la demande (§2.1).
- Écrire une autre phrase vaut toujours un refus ; la carte répondue garde sa réponse en pastille.
- Aucune lecture de plus : la carte vient du fil relu (`docs/CABLAGE.md` C5).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Les quatre cartes du fil et la pastille de jet ont la même anatomie et les mots du §4.
- [x] Les tests du tour solo passent sans changement de comportement.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-202.

**Ce qui a été fait** (27 décembre 2026).
- `components/solo/OffreDuFil.tsx` remplace `CarteReaction`, `CarteOpportunite` et `CartePret`. `lib/ui/reponsesDuFil.ts` (pur, testé) traduit la réponse dans le corps que chaque route attend déjà.
- Vengeur implacable (V4-197) : les places du demi-déplacement s'offrent sur la même carte, après le coup.
- `QuestionVigilant` et `PastilleJet` rendent la carte commune. Le dé animé, le résultat et le menu « Changer de test » sont dans le corps de la carte ; « Sans jet » est le refus d'un test, « Passer » celui de l'Inspiration.
- Une carte répondue perd son bord doré : seule une question ouverte appelle le regard.
- Aucune route changée, aucune lecture de plus. Libellés `solo.reaction`, `solo.opportunite`, `solo.pretOffre` et `solo.vigilant` retirés.
- Catalogue : planche « Solo, le jet demandé » refaite, trois planches retirées, « Mécaniques, la demande » complétée.

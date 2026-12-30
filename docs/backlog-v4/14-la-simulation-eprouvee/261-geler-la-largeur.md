# ☑ V4-261 — Geler la largeur : aucune couche nouvelle tant que la simulation n'est pas éprouvée · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** En trois semaines, le pas annuel est passé de 8 à 24 couches, sans partie jouée pour dire ce qui se sent (`docs/audit/2026-12-30-moteur-de-simulation.md` §5.1). L'auteur a décidé le 30 décembre de geler la largeur.

**À faire.**
- Écrire la règle dans `docs/CAP.md` §5 et dans le contexte de ce thème : aucune couche nouvelle dans `COUCHES` (`sim/couches.ts`), tant que V4-262 (le banc de partie entière) et V4-263 (la table des couches) ne sont pas faits. Un ticket qui en demande une s'arrête et demande.
- Ce qui reste permis : corriger, régler, brancher une couche existante sur le jeu, et les tickets de ce thème.

**Critères d'acceptation**
- [x] La règle est dans `docs/CAP.md` §5.
- [x] Le contexte du thème dit quand le gel se lève.

**Dépend de.** Rien.

**Ce qui a été fait** (30 décembre 2026, même PR que la création du thème). Règle ajoutée à `docs/CAP.md` §5 et au contexte du thème. Le gel se lève quand V4-262 et V4-263 sont cochés ; les couches conçues par V4-267 et V4-269 attendent ce moment pour être codées.

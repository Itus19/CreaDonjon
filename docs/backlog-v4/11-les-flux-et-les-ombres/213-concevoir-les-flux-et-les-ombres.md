# ☑ V4-213 — Concevoir les flux, les trafics et le retour du jeu dans la simulation : note, ADR et lignes directrices · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les tickets V4-214 à V4-223 touchent l'histoire, l'économie, la vie du monde et les règles en même temps. Avant qu'Opus code, il faut un modèle commun et simple, pour que ces couches se parlent au lieu de s'empiler. Demande de l'auteur du 20 décembre (une simulation profonde, d'où l'histoire émerge naturellement).

**À faire.**
- Lire l'état des lieux `docs/audit/2026-12-20-simulation-profonde.md`, `specs/histoire-du-monde.md` §5 et §12, `specs/economie-des-denrees.md` §4 à §7, `specs/vie-du-monde.md` §6 à §8.
- Écrire les sections nouvelles, au plus simple :
  - `specs/histoire-du-monde.md` : le trafic d'un lien et ce qu'il laisse dans la durée (routes qui s'améliorent ou s'effacent), les bandes et les compagnies, la servitude qui circule (avec V4-50), les drogues dans une société, le retour du présent dans le pas annuel ;
  - `specs/economie-des-denrees.md` : la famille « drogues » (production, statut légal, prix, marché noir) ;
  - `specs/vie-du-monde.md` : la condition matérielle d'une personne et le tamis du présent.
- Un ADR : **les flux restent des agrégats par lien et par année, matérialisés près du personnage** ; **ce qui se passe en jeu revient dans la simulation par une liste fermée de faits** ; une seule source pour chaque mesure partagée entre l'histoire (richesse, stabilité) et la vie du monde (agrégats du régime).
- Un bloc « Lignes directrices » dans chaque ticket V4-214 à V4-223 (état ajouté, formules, cibles de réglage, budget), comme pour V3.2-187 à 201.
- Les choix de l'auteur déjà faits le 20 décembre (état des lieux §9) : la liste des substances (`docs/economie/substances.md`, à relire), la dépendance d'après Pathfinder 1 traduite en 2024 (V4-218), les huit formes de servitude (V4-219), les commerces du vice dans la simulation, qu'un État peut encadrer ou tenir lui-même (V4-217), et l'ordre : ce thème reste après le récit et les règles jouables. Il reste à poser les chiffres de la dépendance et les questions de la liste des substances (§6).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Les sections et l'ADR sont fusionnés, les choix de l'auteur posés et notés.
- [x] Chaque ticket V4-214 à V4-223 a ses lignes directrices, et aucun ne demande de migration sans le dire.

**Dépend de.** Rien.

**Ce qui a été fait** (21 décembre, Fable).
- **ADR 0182** (proposée) : les flux restent des agrégats par lien et par année, rangés dans trois tiroirs (recalculé, gardé, matérialisé) ; le jeu revient dans la simulation par une liste fermée de huit faits qui pèsent, appliqués au début du pas annuel suivant ; une seule source par mesure entre l'histoire et le régime d'une ville.
- **`specs/histoire-du-monde.md` §13** : le modèle commun et ses trois mesures partagées (`misere`, `garde`, `trafic`), le trafic d'un lien et ce qu'il laisse, les gens qui passent, les bandes et les compagnies, les drogues et les commerces du vice dans une société, la servitude qui circule, le retour du présent dans le pas annuel, les cibles de réglage et le budget. Quatre couches nouvelles : `routes`, `bandes`, `vice`, `servitude`, entre l'économie et la politique.
- **`specs/economie-des-denrees.md`** : la famille `drugs` (§3.3), les politiques « encadré » et « tenu par l'État » (§6), les quatre commerces de l'ombre et leurs cinq statuts légaux (§6.2).
- **`specs/vie-du-monde.md`** : la condition matérielle d'une personne (§16) et le tamis du présent (§17).
- **Lignes directrices** dans chaque ticket V4-214 à V4-223 : état ajouté, formules, pièges, tests, vérifications du banc, budget, et une ligne « Migration ». Aucun ticket n'en demande une d'office ; V4-221 (les exceptions de condition d'une personne calculée) et V4-220 (le rangement des faits en attente) disent quand il faudrait s'arrêter et demander.
- **Les choix de l'auteur du 20 décembre** sont posés : la liste des substances entière, la dépendance d'après Pathfinder 1 traduite en 2024, les huit formes de servitude, les commerces du vice dans la simulation avec les statuts « encadré » et « tenu par l'État », le thème après le récit et les règles jouables.
- **Ce qui attend l'auteur** : les chiffres de la dépendance (tableau proposé dans V4-218) et les prix par dose (`specs/economie-des-denrees.md` §3.3) sont des propositions ; ils se valident avant que V4-217 et V4-218 se codent, et vont alors en données dans le ruleset personnel.
- V4-222 dépend maintenant de V4-223 (la chaîne des causes).
- Rien que de la documentation : aucun code, aucune migration.

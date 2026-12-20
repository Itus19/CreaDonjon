# ☐ V4-213 — Concevoir les flux, les trafics et le retour du jeu dans la simulation : note, ADR et lignes directrices · `M` · sans modèle IA · Modèle conseillé : Fable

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
- [ ] Les sections et l'ADR sont fusionnés, les choix de l'auteur posés et notés.
- [ ] Chaque ticket V4-214 à V4-223 a ses lignes directrices, et aucun ne demande de migration sans le dire.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).

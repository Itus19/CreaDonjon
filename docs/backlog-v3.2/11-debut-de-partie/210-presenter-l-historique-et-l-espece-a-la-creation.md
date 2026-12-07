# ☑ V3.2-210 — Présenter chaque historique et chaque espèce par son paragraphe, à la création · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'étape « Historique » de la création, les cartes (Soldat, Acolyte, Criminel, Sage) ne montrent que le nom et le don, et la fiche ouverte que les valeurs, le don, les compétences et l'outil. Le paragraphe qui dit qui était le personnage avant l'aventure manque, or il compte pour le jeu de rôle (demande de l'auteur, 7 décembre). Même manque à l'étape « Espèce » ; l'étape « Classe » montre déjà sa description. Variante choisie sur esquisses : A, le paragraphe sous le titre de la fiche ouverte.

**Constat.** Le SRD 5.2.1 (anglais et français) n'a aucun texte de présentation pour les historiques ni les espèces. Mais les fiches de la base portent déjà un bloc `description` en traduction française (quatre historiques, neuf espèces et leurs lignées, douze classes) : l'écran ne le lisait pas. Aucun texte à écrire, aucune migration.

**À faire.**
- `components/blocks/characterCreator/FicheSelection.tsx` : propriété facultative `presentation`, un paragraphe sous le titre.
- `lib/ui/presentationFiche.ts` (`textePresentation`) lit le bloc `description` déjà chargé par `useRuleEntryBlocks` (aucune requête de plus) et écarte la ligne de repli de l'import (« … voir le tableau de donnees pour le detail. »).
- `BackgroundStep.tsx` et `SpeciesStep.tsx` la passent à la fiche.
- `scripts/fix-historiques-epicene-fr.ts` : les quatre paragraphes s'accordaient au masculin (« penché », « bercé », « façonné », « ceux qui ») ; remplacement par des tournures épicènes, à blanc par défaut, `--write` pour écrire (traduction française seulement).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le paragraphe de l'historique choisi s'affiche sous le titre de la fiche, en thème clair et sombre.
- [x] Idem pour l'espèce et pour sa lignée.
- [x] Une fiche sans texte (ou avec la ligne de repli) n'affiche rien.
- [x] Les quatre paragraphes d'historique ne contiennent plus d'accord masculin (script lancé avec `--write`).

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre, PR #186. Fichiers : `FicheSelection.tsx`, `BackgroundStep.tsx`, `SpeciesStep.tsx`, `lib/ui/presentationFiche.ts` (+ test), `scripts/fix-historiques-epicene-fr.ts`. Le texte vient du bloc `description` déjà chargé ; le script épicène a été lancé avec `--write` sur la base en ligne. Rendu non regardé en navigateur par Claude : à voir sur l'aperçu.

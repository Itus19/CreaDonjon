# ☑ V3.2-202 — Choisir son espèce dans un monde importé, et des étapes cochées seulement quand elles sont faites · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** En lançant une partie solo dans Anteau (7 décembre 2026), l'auteur arrive à l'étape « Espèce » de la création du personnage sans aucune espèce à choisir, et toutes les étapes sauf l'Aperçu sont cochées comme faites alors que rien n'est choisi (« Tout est choisi »). Deux défauts distincts : un monde importé (fichier, carte Azgaar) ou copié pour une partie solo naît sans ruleset actif (`worlds.default_ruleset_id` vide), si bien que `listRuleEntriesForWorld` rend une liste vide ; et le chemin de création ne compte que les sous-étapes, jamais le choix principal d'une étape (le nom, l'espèce, la classe, l'historique).

**À faire.**
- `importerMonde` (`src/server/services/worldExport.ts`) écrit le ruleset actif du monde à sa création, le même que celui de sa campagne (`insertImportedWorld`).
- Une migration de données rattrape les mondes déjà créés sans ruleset actif, avec le ruleset de leur campagne (règle 14 : migration nouvelle).
- `construireChemin` (`lib/ui/cheminCreation.ts`) reçoit `principalesAFaire` : chaque étape dont le choix principal manque compte une chose à faire. L'assistant le remplit (nom, espèce, classe, historique) ; l'Aperçu propose d'y revenir comme pour les autres choix ouverts.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un monde copié pour une partie solo a un ruleset actif, celui de sa campagne (test d'intégration `soloGameWorld`).
- [x] Une étape dont le choix principal manque compte « 1 à faire » et n'est pas cochée, même sans sous-étape (`cheminCreation.test.ts`).
- [ ] À l'écran, après la migration : l'étape Espèce d'Anteau liste les espèces, et un personnage vierge affiche « 4 à faire » (nom, espèce, classe, historique), pas « Tout est choisi ». À vérifier par l'auteur.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026, fil « Corriger le choix d'espèce à la création ». `insertImportedWorld` prend `defaultRulesetId` ; migration `20261207230000_ruleset_actif_des_mondes_importes.sql` ; `principalesAFaire` dans le chemin et l'assistant (`CharacterCreatorWizard.tsx`), avec un bouton par étape manquante sur l'Aperçu. Les Caractéristiques et l'Équipement restent comptés sur leurs seules sous-étapes : leurs valeurs par défaut sont jouables.

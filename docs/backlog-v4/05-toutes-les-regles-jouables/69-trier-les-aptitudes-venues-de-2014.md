# ☑ V4-69 — Trier les fiches d'aptitude venues de la base 2014 · `M` · sans modèle IA · Modèle conseillé : Opus (tri ; la purge se fait par l'import)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§2) a trouvé 257 fiches d'aptitude de classe venues de la base 2014 dans le ruleset SRD 5.2.1. L'import (`scripts/ingest-srd.ts`, `buildMergedDataset`) ne remplace une fiche 2014 que par une fiche 2024 **de même clé** ; or 2024 a changé les clés (`rage` contre `barbarian-rage`, `second-wind` contre `fighter-second-wind`). La plupart sont donc des doublons, avec une mécanique de 2014, qui apparaissent dans le wiki des règles et gonflent les comptes ; une partie est légitime (des manifestations occultes, gardées exprès, `SUPERSEDED_2014_INDICES`). Une fois le ticket fait, chaque fiche est classée, les doublons sortent du ruleset 5.2.1, et le relevé ne les compte plus.

**À faire.**
- **Lister** les 257 fiches par classe (le relevé les compte : `edition2014` dans `coverageReport.ts`), et pour chacune trouver son équivalent 2024 (clé, nom français) ou constater qu'elle n'en a pas.
- **Classer** chaque fiche, en vérifiant dans `data/srd/fr-source/srd-5.2.1-fr.txt`, jamais par famille entière (leçon de V1-D3b) : doublon (à exclure), option légitime (à garder), retirée en 2024 (à exclure).
- **Exclure** les doublons et les retirées par `SUPERSEDED_2014_INDICES` (`Features`) dans l'import, puis relancer `npm run ingest:srd` (l'auteur dit go : données en ligne) ; vérifier qu'aucune fiche de personnage ne pointe sur une clé exclue avant de la retirer (sinon, la remplacer par la clé 2024).
- Regénérer le relevé.

**Critères d'acceptation**
- [x] Un tableau des 257 fiches : clé, classe, verdict, équivalent 2024.
- [x] Les doublons exclus de l'import ; aucune fiche de personnage cassée.
- [x] Le relevé régénéré ne compte plus que les options légitimes à part.

**Dépend de.** Rien. Utile avant V4-57 (fiches de classe standard).

**Ce qui a été fait** (9 décembre 2026).
- Tableau des 257 fiches : `docs/audit/2026-12-09-fiches-2014-triees.md` (187 doublons, 41 retirées en 2024, 29 options gardées).
- `SUPERSEDED_2014_INDICES` (`scripts/ingest-srd.ts`) exclut 333 index d'origine (`Features`) et 17 niveaux de sous-classe périmés (`Levels`) ; essai à blanc de l'import contre un faux serveur : il ne reste que les 29 options 2014 dans les aptitudes, aucune référence cassée.
- `scripts/retirer-fiches-2014.ts` (essai à blanc par défaut) retire les 227 fiches de la base, puis `npx tsx scripts/ingest-srd.ts --only=Features,Feats,Classes` réécrit les aptitudes, le don `ability-score-improvement` et les progressions de classe.

- Base en ligne, avec le go de l'auteur : 227 fiches retirées (copie complète dans `regles-personnelles/sauvegardes/sauvegarde-fiches-2014-v4-69.json` des fichiers du projet), import ciblé `--only=Features,Feats,Classes` rejoué, relevé régénéré : il ne reste que 29 aptitudes 2014 (8 en Ensorceleur, 21 en Occultiste), toutes gardées exprès. Le don `ability-score-improvement` a repris sa clé.
- Une fiche officielle ne se supprime pas en direct (garde de la base) : le script passe par `import_prune_stale_entries`, avec la liste des clés à garder, et vérifie que le nombre supprimé est exactement 227.
- Reste, hors de ce ticket : les tableaux de progression de classe comptent encore 23 à 25 lignes (les niveaux de sous-classe 2024 y sont rangés avec ceux de la classe) ; les aptitudes d'espèce 2014 et les propriétés d'armes 2014 restent à trier.

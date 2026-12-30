# ☐ V4-260 — Le monde simulé ne remplit plus l'historique des révisions · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Chaque saison passée dans une ville et chaque année de jeu récrivent les blocs `generated_world` et `timeline` de la fiche de la frise. `updateBlockContent` enregistre alors dans `entity_revisions` une copie de tous les blocs de la fiche (`docs/audit/2026-12-30-moteur-de-simulation.md` §4.1). Mesuré par l'auteur sur la vraie base le 30 décembre : 6 révisions, 1,3 Mo en tout, soit environ 220 ko chacune. Ce n'est pas urgent, mais cela grossit avec chaque saison jouée, et personne ne consulte l'historique de cette fiche. Une fois le ticket fait, le moteur n'y ajoute plus rien.

**À faire.**
- Une écriture du moteur sur la fiche `world_timeline` ne crée pas de révision : un paramètre explicite de `updateBlockContent` (`sansRevision`), posé par les seuls appelants du moteur (`rattrapageDeLaVille.ts`, `mondeApresLePresent.ts`, et tout autre trouvé par recensement). Une écriture faite à la main par le MJ garde sa révision.
- Recenser les autres blocs lourds que le moteur récrit souvent (la scène n'est pas un bloc ; vérifier `settlement`, `regime`) et dire dans le ticket ce que pèse leur révision. N'y toucher que si la mesure le demande.
- Une requête de purge, écrite dans le ticket et dans `docs/QUOTAS.md`, que l'auteur lance lui-même : elle garde la première et la dernière révision de chaque fiche `world_timeline`. Ce n'est pas une migration.
- Règles : 13 non concernée ; 14 (aucune migration) ; `docs/QUOTAS.md` mis à jour.

**Sous-tâches Haiku** : recenser les appelants de `updateBlockContent` qui écrivent sur une fiche `world_timeline`.

**Critères d'acceptation**
- [ ] Un rattrapage de saison et un passage d'année n'ajoutent aucune ligne à `entity_revisions` (test d'intégration, comptes de test existants).
- [ ] Une modification du MJ sur la même fiche en ajoute une.
- [ ] La requête de purge est donnée en bloc de code, avec ce qu'elle supprime.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).

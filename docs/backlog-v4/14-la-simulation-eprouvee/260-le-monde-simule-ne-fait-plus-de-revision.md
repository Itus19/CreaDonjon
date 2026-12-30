# ☑ V4-260 — Le monde simulé ne remplit plus l'historique des révisions · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Chaque saison passée dans une ville et chaque année de jeu récrivent les blocs `generated_world` et `timeline` de la fiche de la frise. `updateBlockContent` enregistre alors dans `entity_revisions` une copie de tous les blocs de la fiche (`docs/audit/2026-12-30-moteur-de-simulation.md` §4.1). Mesuré par l'auteur sur la vraie base le 30 décembre : 6 révisions, 1,3 Mo en tout, soit environ 220 ko chacune. Ce n'est pas urgent, mais cela grossit avec chaque saison jouée, et personne ne consulte l'historique de cette fiche. Une fois le ticket fait, le moteur n'y ajoute plus rien.

**À faire.**
- Une écriture du moteur sur la fiche `world_timeline` ne crée pas de révision : un paramètre explicite de `updateBlockContent` (`sansRevision`), posé par les seuls appelants du moteur (`rattrapageDeLaVille.ts`, `mondeApresLePresent.ts`, et tout autre trouvé par recensement). Une écriture faite à la main par le MJ garde sa révision.
- Recenser les autres blocs lourds que le moteur récrit souvent (la scène n'est pas un bloc ; vérifier `settlement`, `regime`) et dire dans le ticket ce que pèse leur révision. N'y toucher que si la mesure le demande.
- Une requête de purge, écrite dans le ticket et dans `docs/QUOTAS.md`, que l'auteur lance lui-même : elle garde la première et la dernière révision de chaque fiche `world_timeline`. Ce n'est pas une migration.
- Règles : 13 non concernée ; 14 (aucune migration) ; `docs/QUOTAS.md` mis à jour.

**Sous-tâches Haiku** : recenser les appelants de `updateBlockContent` qui écrivent sur une fiche `world_timeline`.

**Critères d'acceptation**
- [x] Un rattrapage de saison et un passage d'année n'ajoutent aucune ligne à `entity_revisions` (test d'intégration, comptes de test existants).
- [x] Une modification du MJ sur la même fiche en ajoute une.
- [x] La requête de purge est donnée en bloc de code, avec ce qu'elle supprime.

**Dépend de.** Rien.

**Ce qui a été fait** (30 décembre 2026).

- `updateBlockContent` accepte `sansRevision`, posé par le code du moteur seul : la route `PATCH /api/blocks/[id]` ne le connaît pas, une requête ne peut donc pas le demander.
- Recensement des écritures du moteur sur la fiche de la frise. En plus du rattrapage d'une ville et du passage d'année, quatre autres laissaient la même copie du monde : les pages de routes et de relais nées en voyage (`voyage.ts`), les lieux d'aventure et les récits (`carteDuMonde.ts`), les villes révélées (`worldReveal.ts`), le dénouement d'une intrigue dans la frise et son annulation (`effetsDIntrigue.ts`, `intrigues.ts`). Toutes passent `sansRevision`.
- « Révéler les alentours » est un geste du MJ, mais ce qu'il écrit sur cette fiche est la seule liste des pages nées, tenue par le moteur : pas de révision non plus. Les pages créées, elles, sont dans le wiki.
- Un geste du MJ sur la chronologie (ajouter, promouvoir, changer la portée) garde sa révision. Elle contient alors aussi ce que le moteur a changé depuis la précédente.
- **Les autres blocs que le moteur récrit** : `settlement` pèse 1,0 à 1,2 ko et `regime` 0,3 ko sur les cinq villes du monde d'essai (0,7 ko ensemble une fois compressés). Leur révision copie la page de la ville, sans la carte du monde : quelques ko. On n'y touche pas.
- Test d'intégration : `mondeSansRevision.integration.test.ts`.

**La purge**, à lancer dans l'éditeur SQL de Supabase quand l'auteur le veut. Elle supprime les révisions intermédiaires de la fiche « Chronologie du monde » de chaque monde, et garde la première et la dernière. Elle ne touche à aucune autre fiche, ni à la chronologie elle-même. Irréversible.

```sql
with rangees as (
  select r.id,
         row_number() over (partition by r.entity_id order by r.revision_number) as depuis_le_debut,
         row_number() over (partition by r.entity_id order by r.revision_number desc) as depuis_la_fin
  from entity_revisions r
  join entities e on e.id = r.entity_id
  where e.entity_kind = 'world_timeline'
)
delete from entity_revisions
where id in (select id from rangees where depuis_le_debut > 1 and depuis_la_fin > 1);
```

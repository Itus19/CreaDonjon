# ☐ V4-73 — La liste des animaux par biome : l'habitat des bêtes du SRD et le petit gibier · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le SRD ne donne pas d'habitat à ses créatures : les bêtes de la route viennent d'une table maison par terrain, huit listes (`FAUNE` dans `src/core/voyage/rencontre.ts`), où la jungle et la taïga partagent les mêmes animaux. Le petit gibier (lièvre, perdrix, canard) n'existe pas. Une fois le ticket fait, chaque biome a sa faune, relue par l'auteur.

**À faire.**
- Dans `docs/nature/faune.md`, un tableau par biome : les 85 bêtes du SRD 2024 et les monstres sauvages déjà dans `FAUNE`, chacun avec ses biomes, son relief et son rôle (`small_game`, `big_game`, `predator`, `fish`, `mount`, `vermin`), et sa clé du SRD.
- Ajouter le petit et le gros gibier ordinaire absent du SRD (une dizaine par biome : lièvre, perdrix, gazelle, tapir, renne, phoque…), **sans fiche de combat** ; quand une traque a besoin d'une fiche, dire quelle fiche du SRD sert de modèle (une gazelle prend celle du cerf).
- Pour chaque animal chassable : le poids de viande, et s'il donne une peau qui se vend.
- La table d'abondance de base, 13 biomes × 9 familles (spec §4.3), notée de 0 à 4.
- Rien de la table `FAUNE` actuelle ne se perd : chaque créature y garde au moins un biome.

**Sous-tâches Haiku** : lister les clés des bêtes de `data/srd/srd-2024.json` et vérifier que chacune apparaît dans le tableau.

**Critères d'acceptation**
- [x] Les 85 bêtes du SRD ont un habitat, ou une mention « domestique » ou « hors nature ».
- [x] Chaque biome terrestre a au moins trois petits gibiers, deux gros gibiers et deux prédateurs ; `glacier` peut en avoir moins.
- [ ] L'auteur a relu les deux tables.

**Dépend de.** Rien.

**Ce qui a été fait.** 9 décembre 2026, PR 265 : `docs/nature/faune.md` : les 85 bêtes du SRD (clés vérifiées par script), les 19 monstres de la table `FAUNE`, 21 petits gibiers, 16 gros gibiers avec leur fiche modèle, le poisson, la table d'abondance 13 × 9 et les corrections du relief. Choix de l'auteur du même jour : terres perdues et fossiles (V4-101), bêtes altérées (V4-100, table ajoutée). **Reste** : la relecture de l'auteur ; le ticket se coche alors.

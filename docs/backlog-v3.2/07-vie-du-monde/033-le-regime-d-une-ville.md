# ☑ V3.2-33 — Le régime d'une ville · `M` · sans modèle IA — **fait le 29 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Agrégats du bloc `settlement` (§6, §6.1) : stabilité, emprise, légitimité, cohésion, prospérité, criminalité, corruption ; deux à quatre groupes d'intérêt tirés des métiers, avec leur satisfaction.
- Lien à la faction au pouvoir (`leads`) ; ses convictions donnent les normes (V3.2-40).
- Retour lent vers l'équilibre ; effets amortis (`applyDelta`).
- Réservé au MJ (décision 8) : les joueurs n'en voient que des signes.

**Critères d'acceptation**
- [x] Une ville sans événement revient vers son équilibre en quelques mois de jeu : demi-vie de six semaines, écart de 3 points au plus après six mois (`regime.test.ts`).
- [x] Aucun agrégat n'est envoyé à un client joueur : le bloc est forcé en visibilité MJ côté serveur, à la création comme à chaque enregistrement (`imposedVisibility`), puis filtré par la RLS comme tout bloc MJ.

**Réalisé** : `src/core/worldgen/regime.ts` (le bloc `regime` : équilibre réglé par le MJ, valeur du dernier choc datée à la semaine, deux à quatre groupes d'intérêt ; `regimeAt` calcule la valeur du jour, `applyRegimeEffect` applique un choc amorti par `applyDelta` sans toucher à l'équilibre ; `initialRegime` tire un équilibre de départ de la richesse et de la taille de la ville, à graine fixe). Le régime est un **bloc à part**, pas un champ du bloc `settlement`, parce que ce dernier s'affiche aux joueurs. `GM_ONLY_BLOCK_TYPES` et `imposedVisibility` (registre des blocs) appliqués dans `src/server/services/blocks.ts`. Éditeur (`RegimeBlockEditor`) et vue MJ (`RegimeView`), rangés dans la palette « outils » de la fiche. La satisfaction moyenne des groupes et l'emprise répressive pèsent sur la légitimité effective. Aucune migration : les types de bloc ne sont pas contraints en SQL. Catalogue : aucun élément nouveau, l'éditeur réutilise les recettes de champ et `BoutonPetit`.

**Écarts** : le lien à la faction au pouvoir reste la relation `leads` déjà en place, rien n'est stocké dans le bloc ; les normes viennent avec V3.2-40 ; la vue montre l'équilibre et la valeur du dernier choc, la valeur « du jour » s'affichera quand l'écran connaîtra la semaine du monde (V3.2-34/35) ; rien ne crée encore le bloc automatiquement sur une ville (le MJ l'ajoute, `initialRegime` servira à la génération).

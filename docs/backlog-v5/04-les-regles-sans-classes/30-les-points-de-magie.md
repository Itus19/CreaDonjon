# ☑ V5-30 — Les points de magie : la Canalisation et sa réserve · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le puits intérieur (§7.1). Une fois le ticket fait, une personne a une réserve de points qui remplace les emplacements quand la magie vient du monde.

**À faire.**
- La réserve (6 par niveau), le regain au repos long et court, le sort à 1 point gratuit au niveau 5.
- Une ressource du vocabulaire commun (brique A2), pas un système à part ; les emplacements du SRD restent pour la source `regles`.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Canalisation 10 donne 60 points, 10 rendus par un repos court (test).
- [x] Une partie à la source `regles` n'a aucune réserve de points (test).

**Dépend de.** V5-21.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- La réserve est une ressource du vocabulaire commun, écrite sur la fiche de la Canalisation ; la fiche la calcule quand la magie vient du monde (`src/core/rules/magie.ts`).
- `short_rest_amount`, nouveau champ de toute ressource du repos long : ce qu'un repos court en rend.
- Réserve profonde, Canal étroit et Fermé à la magie changent la réserve par leurs données.
- `pointsAPayer` : le sort d'un point, gratuit quand toutes ses compétences ont atteint 5.

**Limites**
- La source `monde` du domaine `magie` reste « à venir » au début de partie jusqu'à V5-32, qui lance les sorts : on ne propose pas une magie qui ne se joue pas.
- La réserve s'affichera avec la fiche sans classe (V5-27).

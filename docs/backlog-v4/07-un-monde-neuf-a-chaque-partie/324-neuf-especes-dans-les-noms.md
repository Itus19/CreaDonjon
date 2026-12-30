# ☑ V4-324 — Les neuf espèces dans l'outil « Noms » · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de V4-259. L'auteur a proposé fantasynamegenerators.com pour nourrir les générateurs (30 décembre 2026). Ses listes ne se recopient pas sans permission, mais la comparaison a montré un manque : l'outil « Noms » ne connaissait que quatre des neuf espèces des règles 2024.

**Critères d'acceptation**
- [x] Gnome, drakéide, goliath, orc et tieffelin ont leur section, avec prénoms aux trois genres et noms de famille.
- [x] Chaque espèce a ses sons ; rien n'est repris d'un site.
- [x] Un monde déjà ouvert reçoit les nouvelles sections à la prochaine ouverture de l'outil, sans recharger la page.

**Dépend de.** V4-259.

**Fait (30 décembre 2026).** `src/core/generators/contenu/noms.ts` et `tools.ts`. Aucune migration : `ensureGeneratorToolsEntity` ajoute seul les sections qui manquent. Elle rend maintenant les blocs avec les nouveaux : avant, la page relisait un état gardé en mémoire et n'affichait les sections ajoutées qu'au rechargement (outil vide à la première ouverture dans un monde neuf).

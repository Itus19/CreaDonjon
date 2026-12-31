# ☑ V4-463 — Les monstres sont cachés à la table et se dévoilent par partie · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (31 décembre 2026) : les monstres sont cachés aux joueuses par défaut ; le MJ dévoile, monstre par monstre, l'histoire, les caractéristiques, les deux ou rien. Forme : outil du MJ hors combat.

**À faire.**
- Sur la fiche d'un monstre, côté MJ : cases « Histoire » et « Caractéristiques » et un champ d'histoire. Les fiches n'ont pas d'histoire : leur « Description » est un résumé chiffré, elle va avec les caractéristiques.
- Filtre côté serveur : liste des règles, fiche, bulle au survol, lots de blocs.

**Critères d'acceptation**
- [x] Sans dévoilement, une joueuse ne voit le monstre ni dans la liste, ni par son adresse, ni en bulle (tests du noyau, à l'écran).
- [x] L'histoire seule n'envoie aucun bloc.
- [x] Seul le MJ écrit le dévoilement.

**Ce qui a été fait.** 31 décembre 2026. Rangé dans les réglages de la campagne (`table_settings.monstres_devoiles`), sans migration. `src/core/rules/monstresDevoiles.ts`, `src/server/services/monstresDevoiles.ts`, `components/rules/DevoilementMonstre.tsx`. Exception voulue : les blocs des bêtes de FP 0 restent servis, l'Appel de familier les laisse choisir. Les profils déjà montrés par un familier, une forme sauvage ou le combat ne changent pas.

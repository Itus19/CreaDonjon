# ☐ V4-112 — Révéler, relever un mort, dissiper · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Neuvième du classement de V4-54, environ 55 règles. Trois types d'effet qui manquent au vocabulaire commun : révéler (détecter la magie, les morts-vivants, le poison, une présence ; aujourd'hui un champ `detect` propre aux sorts), relever un mort (Rappel à la vie et ses voisins : rien ne ramène un personnage mort, alors que la mort et la relève existent, ADR 0124 et 0130), et mettre fin à un effet qui dure (Dissipation de la magie, Restauration suprême, Délivrance des malédictions).

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C16, révéler** : un effet qui rend au joueur ce que le moteur sait dans un rayon, par catégorie (magie et son école, morts-vivants et fiélons, poison, créatures), à travers ce qui ne bloque pas. Ce qui est révélé passe par la découverte (`discovery.ts`) et ne part au navigateur que s'il est révélé (règle 5). Le champ `detect` des sorts s'y ramène dans V4-55.
- **C17, relever un mort** : un effet qui rend la vie à une créature morte depuis au plus une durée, avec ses PV, son malus qui s'efface au repos, et ce que la mort a retiré. Accordé avec la fin de partie solo (ADR 0124) : la mort du personnage reste la fin de la partie tant que personne ne le relève dans le délai.
- **C20, mettre fin à un effet qui dure** : par niveau de sort (au-delà, un test de caractéristique contre 10 + niveau), ou par étiquette (malédiction, charme, pétrification). Lit `entity_active_effects`.
- Exemples à faire passer en test : Détection de la magie, Rappel à la vie, Dissipation de la magie, Restauration suprême.

**Sous-tâches Haiku** : lister les sorts du SRD qui mettent fin à un autre sort ou rendent la vie.

**Critères d'acceptation**
- [ ] Détection de la magie rend les objets et créatures magiques à 9 m, et rien de ce qui est derrière un mur épais.
- [ ] Rappel à la vie ramène une créature morte depuis moins d'une minute, avec 1 PV.
- [ ] Dissipation de la magie met fin à un sort de niveau 3 ou moins, et fait tenter un test au-delà.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-55 (sorts) ; V4-95 (malédictions) se sert de C20.

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V4-112 — Révéler, relever un mort, dissiper · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Détection de la magie rend les objets et créatures magiques à 9 m, et rien de ce qui est derrière un mur épais.
- [x] Rappel à la vie ramène une créature morte depuis moins d'une minute, avec 1 PV.
- [x] Dissipation de la magie met fin à un sort de niveau 3 ou moins, et fait tenter un test au-delà.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-55 (sorts) ; V4-95 (malédictions) se sert de C20.

**Ce qui a été fait** (12 décembre 2026).
- **Noyau, tests d'abord.** Trois modules purs : `reveler.ts` (C16 : magie, créatures par type, poisons et maladies ; les barrières du SRD, 30 cm de pierre, de terre ou de bois, 2,5 cm de métal, toute feuille de plomb, un mur de pièce tenu pour plein ; une créature inconnue n'est jamais nommée, règle 5), `relever.ts` (C17 : délai, PV rendus ou tous, malus aux Tests d20 qui baisse par repos long, ni vieillesse, ni Mort-vivant selon le sort, anatomie et corps), `dissiper.ts` (C20 : par niveau de sort, un test d'incantation au-delà contre 10 + le niveau ; par étiquette ; par état ; « un seul », celui que la phrase nomme d'abord). Le vocabulaire commun gagne `raise_dead` et `end_effect`, `reveal` s'élargit (`creature_types`) ; un effet qui dure peut porter l'étiquette fermée `curse` et garde le niveau du sort qui l'a posé (absent des lignes anciennes : relu sur la fiche). L'expiration gagne l'événement `ended`.
- **Données SRD** (`spell-effects-2024.json`) : Détection du mal et du bien, Détection du poison et des maladies, Retour à la vie, Rappel à la vie, Résurrection, Résurrection suprême, Dissipation de la magie, Délivrance des malédictions, Restauration suprême, Restauration partielle. Noms : dans le SRD 5.2.1 français, « Rappel à la vie » est Raise Dead (5e niveau, dix jours) et « Retour à la vie » est Revivify (3e niveau, une minute) ; le critère de la minute est tenu par Retour à la vie, et Rappel à la vie a aussi ses tests.
- **Solo** (`revelerReleverDissiperSolo.ts`, branché dans `castSoloSpell` et la détection tenue de la boucle de tour) : les détections lisent les présents de la pièce et les créatures du combat ; relever vise une créature morte pendant le combat en cours (un monstre à 0 PV, une fiche à trois échecs ; un PNJ à 0 PV est à terre, un soin le relève) ; mettre fin lit les effets de la cible, les fait tomber par l'expiration commune (états et journal compris) et retire un état posé seul.
- **Laissé, ticket [V4-175](175-la-mort-datee-et-les-sorts-de-fin-a-la-table.md)** : la date de la mort n'est pas notée, donc on ne relève qu'une créature morte pendant le combat en cours, et seulement si le nombre de rounds tient dans le délai du sort ; le malus du retour n'est pas encore posé sur la fiche (inaccessible aujourd'hui : Rappel à la vie et Résurrection durent une heure, refusés en combat) ; à la table, ces sorts n'ont pas encore de bouton (esquisses d'abord) ; l'Épuisement et les réductions de caractéristique ou de PV maximum de Restauration suprême attendent que le moteur les tienne.

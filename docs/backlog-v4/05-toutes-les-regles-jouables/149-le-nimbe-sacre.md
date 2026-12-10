# ☐ V4-149 — Le Nimbe sacré en entier : les dégâts radiants de l'aura, son soleil, le Périmètre sacré · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que V4-146 (le paladin complet, 10 décembre) a laissé du Nimbe sacré (Dévotion 20). L'activation, sa ressource (regagnée par un emplacement de niveau 5) et la Lumière vive sont jouées ; trois morceaux attendent.

**À faire.**
- **Dégâts radiants** : chaque fois qu'un ennemi débute son tour dans l'Aura de protection (3 m, 9 m avec Aura étendue), il subit Charisme + bonus de maîtrise de dégâts radiants. C'est une émanation qui suit son porteur et frappe au début du tour : à écrire sur la brique des zones qui durent (V4-108, ADR 0162), en solo (tour des PNJ) comme à la table.
- **Lumière du soleil** : une créature dans l'aura est « en plein soleil » (situation `in_sunlight`, Sensibilité au soleil), en solo et à la table (V4-131).
- **Périmètre sacré** : l'Avantage aux sauvegardes qu'impose un Fiélon ou un Mort-vivant. Une situation de sauvegarde neuve (E6, `situation.ts`), établie d'après le type de la créature source, là où le serveur la connaît (tour des PNJ, monstres à la table, sorts de PNJ).
- Au passage : l'allié déjà Charmé (ou Effrayé) qui entre dans l'Aura de dévotion (ou de courage) voit l'état réprimé tant qu'il y est (V4-131 n'empêche que l'état neuf).

**Critères d'acceptation**
- [ ] Une goule qui débute son tour à 3 m d'un paladin de niveau 20 sous Nimbe sacré subit Charisme + maîtrise de dégâts radiants, en solo et à la table.
- [ ] Le paladin sous Nimbe sacré sauvegarde avec l'Avantage contre le souffle d'un fiélon.
- [ ] Le relevé régénéré donne le Nimbe sacré jouable.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-146, V4-108 (PR 325), V4-131.

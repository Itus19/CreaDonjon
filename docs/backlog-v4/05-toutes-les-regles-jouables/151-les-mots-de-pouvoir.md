# ☐ V4-151 — Les mots de pouvoir jouables et la seconde cible du Verbe de la création · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le barde de niveau 20 a mot de pouvoir guérisseur et mot de pouvoir mortel toujours préparés (V4-145), mais ces sorts n'ont pas de briques, et le Verbe de la création leur donne une seconde cible à 3 m de la première. Sorti de V4-145.

**À faire.**
- **Une brique « selon les points de vie de la cible »** (règle des trois : mot de pouvoir étourdissant 150, mortel 100, et les effets de monstres qui le disent) : la cible à N points de vie ou moins subit l'effet, sinon l'autre branche (12d12 psychiques pour le mortel, Ralentie et étourdissement d'un tour pour l'étourdissant).
- **Mot de pouvoir guérisseur** : tous les points de vie rendus, la fin de Charmé, Effrayé, Paralysé, Empoisonné et Étourdi, et se relever par sa Réaction.
- **La seconde cible du Verbe de la création** : quand le barde lance l'un des deux, une seconde créature à 3 m de la première, en solo par la phrase, à la table d'après le choix de plusieurs cibles de V4-144.
- Retirer la lacune `V4-151` de `bard-words-of-creation` dans `data/srd/playable-2024.json`.

**Critères d'acceptation**
- [ ] Les trois mots de pouvoir se jouent en solo et à la table ; le relevé les donne jouables.
- [ ] Un barde de niveau 20 lance mot de pouvoir mortel sur deux gobelins à 3 m l'un de l'autre : les deux meurent.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-145, V4-120 (le sort joué par l'exécuteur unique), V4-144 (plusieurs cibles à la table).

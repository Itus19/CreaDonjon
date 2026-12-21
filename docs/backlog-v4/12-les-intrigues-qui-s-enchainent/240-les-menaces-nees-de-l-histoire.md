# ☐ V4-240 — Les menaces nées de l'histoire : morts qui se relèvent, repaires, fléaux · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Toutes les intrigues sont humaines. L'auteur veut aussi « des zombies », des histoires qui naissent du monde lui-même (21 décembre 2026). Une fois le ticket fait, une menace peut naître d'une cause que la simulation a vraiment produite, grossir de semaine en semaine, et forcer la ville à réagir.

**À faire.**
- Dans `src/core/intrigues` (ou un module voisin, selon V4-234), tests d'abord :
  - **Des causes réelles** : un champ de bataille ou une fosse d'épidémie de l'histoire (`history/sim`), une ruine, un culte clandestin qui a abouti, un artefact (`artefacts.ts`), une terre abandonnée. Pas de menace sans cause.
  - **Des genres de menace**, liste fermée : morts qui se relèvent, bête ou monstre qui s'installe, culte qui s'étend, malédiction d'un lieu, fléau.
  - **Une vie par étapes**, comme une intrigue : signes (bêtes mortes, disparitions, rumeurs), premières victimes, routes coupées, quartier ou village perdu. Elle avance loin du personnage et s'arrête si on la détruit à sa source.
  - **La ville réagit** selon son régime et ses moyens (V4-36) : milice, prime, appel à un temple, fuite, déni. Les victimes écrivent des torts et des deuils (V4-235).
- Les créatures viennent des fiches du ruleset ; leurs chiffres viennent des règles (ADR 0104). Aucune fiche inventée.
- Une menace est une source de quêtes (indices, demande d'aide), comme une intrigue.
- Ce qu'elle détruit revient dans la simulation par V4-220.
- V4-42 fait peser monstres et magie sur l'**histoire passée** ; ce ticket les fait vivre au **présent**. V4-43 donne les lieux où la menace a sa source.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Aucune menace ne naît dans un monde sans cause qui la permette (test).
- [ ] Une menace ignorée passe ses étapes, et la ville réagit d'après son régime (tests).
- [ ] Détruire la source l'arrête ; ne tuer que ses créatures la ralentit (tests).
- [ ] Toute créature rencontrée a une fiche du ruleset (test).
- [ ] Le même monde et la même graine donnent la même menace (test).

**Dépend de.** V4-234, V4-235. S'enrichit avec V4-42 et V4-43.

**Ce qui a été fait** (à remplir à la clôture).

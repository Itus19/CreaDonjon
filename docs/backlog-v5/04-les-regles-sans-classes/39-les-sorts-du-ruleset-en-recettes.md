# ☑ V5-39 — Les sorts du ruleset deviennent des recettes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, chaque sort jouable du ruleset a une composition (intention, élément) et un coût en points, pour servir de catalogue et de prière.

**À faire.**
- Le coût vient du niveau du sort (2, 3, 5, 6, 7, 9, 10, 11, 13) ; l'intention et l'élément se déduisent de sa charge d'effets, à relire à la main quand la déduction hésite.
- Aucune fiche officielle n'est modifiée : la composition vit dans le ruleset de l'auteur.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Tout sort jouable a une intention, un élément et un coût, ou une raison écrite de ne pas en avoir.
- [x] Boule de feu se range en Blesser + Feu, 5 points (test).

**Dépend de.** V5-31.

**Ce qui a été fait.**
- `src/core/rules/rangerUnSort.ts` lit la charge d'effets d'un sort et en tire l'intention (soigner, blesser, entraver…) et l'élément (le type de dégâts d'abord, puis l'état). Quand la lecture hésite, elle ne devine pas.
- La relecture à la main vit dans le ruleset de l'auteur : la fiche d'un élément ou d'une intention porte la liste `spells` des sorts qui lui reviennent, et cette liste l'emporte sur la lecture. Aucune fiche de sort n'est touchée, aucune liste n'est dans Git.
- Un sort qu'aucune intention ne contient est nommé dans `apart`, sur la fiche de la compétence qui canalise, avec sa raison écrite. Il n'engage que cette compétence.
- `recetteDuSort` reçoit le sort entier : sa recette si sa fiche en a une, sinon ce rangement et le coût de son niveau. Lancer, étudier, affiner et lire un parchemin passent tous par là.
- Les 339 sorts du SRD 2024 ont été relus dans le fichier de l'auteur : 338 ont une intention et un élément (277 rangés à la main), Souhait est à part.
- Où s'enseigne la magie : les personnes qui forment en ville et celles qu'on rencontre enseignent la magie comme le reste, à hauteur de leur niveau (V5-29). Rien de propre à la magie n'a été ajouté.

**Limites.**
- Un sort ajouté plus tard au ruleset, que la lecture ne sait pas ranger, n'engage que la canalisation tant qu'une fiche ne le nomme pas.
- La relecture des 277 sorts est un premier choix, à retoucher en jouant.

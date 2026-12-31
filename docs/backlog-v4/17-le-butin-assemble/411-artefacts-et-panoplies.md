# ☑ V4-411 — Les artefacts de l'histoire et leurs panoplies sont composés, plus copiés · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les artefacts (V4-51) prennent leurs pouvoirs dans les fiches du Manuel. Une fois le ticket fait, avec le réglage « assemblé », le moteur compose leurs propriétés d'après qui les a faits et pourquoi, et réunit en panoplies les objets d'une même figure.

**À faire.**
- `history/natureDesArtefacts.ts` : composer dans le fonds de V4-402, sans toucher aux deux valeurs séparées (ce qu'il est, ce qu'on en dit).
- Les panoplies : les artefacts d'une même figure ou d'un même ordre ; l'effet d'ensemble grandit avec le nombre de pièces portées (demande de l'auteur) : un premier bonus à deux pièces, plus fort à chaque pièce de plus, entier quand la panoplie est complète.
- Le poids du résumé du monde ne dépasse pas le budget de `specs/histoire-du-monde.md` §21.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'artefact d'une figure qui pratiquait la magie pèse plus en moyenne que celui d'un chef de guerre, sur cent mondes (test, comme V4-51).
- [x] Porter deux pièces d'une panoplie active son premier bonus, une troisième le fait grandir, en ôter une le fait redescendre (test).
- [x] Au réglage « Manuel », rien ne change (test).

**Dépend de.** V4-402, V4-410.

**Ce qui a été fait** (31 décembre 2026). Aucune migration ; le détail est au §12 de la spec.
- Un artefact est composé dans le fonds quand on le prend, et sa page le dit quand on a tout reconnu. L'infobox du MJ en donne les pouvoirs dès l'origine.
- Une panoplie réunit les artefacts laissés par un même État, parce que l'histoire ne donne jamais deux artefacts à une même figure. Son bonus compte sur la fiche dès la deuxième pièce portée, au serveur comme à l'écran.
- Le résumé du monde ne grossit pas : panoplies et pouvoirs se redéduisent.
- À l'écran, un artefact est en turquoise ; la fiche en strates dit chaque palier de sa panoplie.

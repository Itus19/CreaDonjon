# ☐ V4-405 — Un objet se nomme tout seul, et s'accorde · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** « Épée longue ardente d'argent » doit s'écrire sans IA et sans faute d'accord. Une fois le ticket fait, la plume du moteur nomme chaque objet d'après ses strates, et donne un nom propre aux objets rares et au-delà, dans la langue du peuple qui les a faits.

**À faire.**
- Une grammaire de noms dans `src/core/plume/` : base + matière + un adjectif par propriété dominante, accordé (V4-305) ; ordinaire : « hachette de fer ».
- Le nom propre à partir de rare, par la façon de nommer du peuple (V4-37) ; gardé dans `made.name`.
- Le nom d'un objet non reconnu ne trahit aucune propriété inconnue (règle 5).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Cent objets tirés : aucun nom sans accord juste (banc de lecture de V4-312).
- [ ] Le nom montré avant de reconnaître ne contient que la base, la matière et ce qui se voit (test).
- [ ] Deux objets de même recette ont le même nom ; deux graines, deux noms propres (test).

**Dépend de.** V4-402.

**Ce qui a été fait** (à remplir à la clôture).

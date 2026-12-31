# ☑ V4-405 — Un objet se nomme tout seul, et s'accorde · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** « Épée longue ardente d'argent » doit s'écrire sans IA et sans faute d'accord. Une fois le ticket fait, la plume du moteur nomme chaque objet d'après ses strates, et donne un nom propre aux objets rares et au-delà, dans la langue du peuple qui les a faits.

**À faire.**
- Une grammaire de noms dans `src/core/plume/` : base + matière + un adjectif par propriété dominante, accordé (V4-305) ; ordinaire : « hachette de fer ».
- Le nom propre à partir de rare, par la façon de nommer du peuple (V4-37) ; gardé dans `made.name`.
- Le nom d'un objet non reconnu ne trahit aucune propriété inconnue (règle 5).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Cent objets tirés : aucun nom sans accord juste (banc de lecture de V4-312).
- [x] Le nom montré avant de reconnaître ne contient que la base, la matière et ce qui se voit (test).
- [x] Deux objets de même recette ont le même nom ; deux graines, deux noms propres (test).

**Dépend de.** V4-402.

**Ce qui a été fait** (31 décembre 2026, sans migration).

- `src/core/plume/nomDObjet.ts` : `nomCourant` (« Hachette de fer », « Épée longue ardente d'argent », « Marteau de guerre d'acier, tueur de dragons »), `nomPropre` à partir de rare, dans la langue de la ville qui a fait l'objet (`Provenance.langue`, V4-403), et `nomPropreConnu`. Une seule propriété donne son adjectif : la plus lourde de celles qu'on connaît. Un nom plus long ne se lirait plus dans le sac.
- Les mots vivent dans `src/i18n/plume/objetsFr.ts` : 98 adjectifs, 15 matières, et les têtes de nom avec leur genre, à part du lexique du récit (« Lance » y est aussi un prénom).
- **Avant de reconnaître**, le nom ne dit que la base et la matière ; le nom propre attend aussi, car il trahirait un objet rare. La facture courante ne se dit pas, une autre se met entre parenthèses.
- La matière déjà dite par la base ne se répète pas (« Armure de cuir »).
- `nomAssemble`, que lisaient déjà le sac, les jets et le journal, passe par là. V4-404 écrit `made.name` au tirage.

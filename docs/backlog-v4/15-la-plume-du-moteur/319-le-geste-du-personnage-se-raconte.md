# ☑ V4-319 — Le geste du personnage se raconte : « tu pousses la porte », sans IA · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §13 bis · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** L'audit du 30 décembre l'a relevé comme le plus grand écart avec un récit d'IA : sans modèle, le fil montre la phrase tapée, puis des faits, et personne ne raconte ce que le personnage fait. Une fois le ticket fait, le moteur redit le geste qu'il a compris, à la personne du récit, lié à son issue : « Tu glisses le crochet dans la serrure du cellier ; elle ne veut rien savoir. »

**À faire.**
- Un fait `geste_du_personnage` construit de ce que le moteur a **lu** de la phrase (V4-20 les déplacements, V4-23 les gestes, V4-25 le test, le lexique) : le verbe reconnu, la cible, le moyen. Rien de la phrase tapée n'est recopié tel quel, sauf ce qui est dit entre guillemets à un présent.
- Ce fait ouvre le texte du tour et se fond avec son issue (jet, déplacement, réplique) par le plan (V4-306) ; avant ce ticket-là, une simple juxtaposition.
- Quand le moteur n'a lu qu'une partie de la phrase, il ne raconte que cette partie. Quand il n'a rien lu, il ne raconte rien et demande, comme aujourd'hui (V4-25).
- Les verbes reconnus ont chacun leurs tournures (`src/i18n/plume/gestesDuPersonnageFr.ts`), par registre.
- Un tour où le personnage agit n'est plus jamais muet.

**Sous-tâches Haiku** : relever les verbes que le lexique reconnaît et leur nombre de tournures.

**Critères d'acceptation**
- [x] Vingt phrases tapées courantes (ouvrir, entrer, fouiller, frapper, parler à, se cacher, acheter…) donnent chacune une phrase de récit à la personne réglée (test).
- [x] Aucun mot de la phrase tapée n'entre dans le récit hors des guillemets (test).
- [x] Une phrase à moitié comprise ne raconte que la moitié comprise (test).

**Dépend de.** V4-304. V4-306 et V4-305 l'améliorent sans le bloquer.

**Ce qui a été fait (30 décembre 2026).**
- `src/core/plume/gesteDuPersonnage.ts` lit la phrase avec la prudence de V4-23 (ni négation, ni hypothèse, ni question, ni geste d'un autre), garde deux gestes au plus, y joint ce que le moteur a décidé (jet, échange, sort, déplacement réel) et le dit à la personne du récit.
- 60 verbes dans `src/i18n/plume/lexiqueDesGestesFr.ts`, avec une table de choses ordinaires : c'est elle qui écrit « la porte », jamais la phrase tapée. 933 tournures par Fable (`gestesDuPersonnageFr.ts`), écrites une fois pour les trois personnes : « [pousses|poussez|pousse] ».
- L'issue du jet suit le geste, selon ce qu'il mettait à l'épreuve et la marge. Elle se tait pour une recherche, une écoute ou une discrétion : le personnage ne sait pas ce qu'il a manqué. Un geste raté arrête la suite de la phrase.
- Une parole entre guillemets se redit, jusqu'à 200 caractères.
- Le geste n'est pas gardé au journal en plus du texte : il se recalcule de la phrase et du détail du tour.

**Ce qui attend un autre ticket.** Les registres (V4-308) et le plan du récit (V4-306), qui fondra le geste et l'arrivée ; en combat, la scène n'est pas dite : c'est V4-313. Le moyen (« avec le pied-de-biche ») ne se dit que pour un sort : le tour ne relit pas l'inventaire. Une phrase dont rien n'est lu, et sans jet, reste sans récit, comme le ticket le demande.

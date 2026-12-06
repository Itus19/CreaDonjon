# ☑ V3.2-133 — Le questionnaire à la création, dans tous les modes · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Sonnet.** Demande de l'auteur (5 décembre) : le questionnaire de psyché est proposé à la création d'un personnage dans tous les modes (solo, MJ humain), passable par un bouton « Passer le questionnaire ».

**Critères d'acceptation**
- [x] La création d'un PJ (solo ou non) et la création par l'assistant du MJ mènent au questionnaire, puis à la suite propre à chaque mode (ouverture, onglet joueur, fiche). (`lib/questionnaire/suite.test.ts`)
- [x] « Passer le questionnaire » est un bouton visible à chaque étape et n'écrit rien.

**Réalisé.** Suite en liste fermée (`ouverture`, `joueur`, `fiche`, `lib/questionnaire/suite.ts`), jamais une adresse reçue telle quelle. Le bouton de la fiche qui lance le questionnaire devient « Faire le questionnaire » (« Passer » voulant dire sauter).

**Écarts.** Un PJ préparé par le MJ et réclamé dans le carrousel (V3.1-83) ne passe pas par le questionnaire : sa psyché vient du MJ et serait écrasée.

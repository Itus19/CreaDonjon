# ☑ V5-34 — La foi : Ferveur, Faveur gagnée par les actes, prières, faute · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le puits extérieur par la foi (§7.7). Une fois le ticket fait, la foi d'un personnage a des effets en jeu, d'après la doctrine de V4-384.

**À faire.**
- Décision de l'auteur du 1er janvier 2027 : **la Faveur se gagne par les rites et les actes que la foi valorise, et se perd par ceux qu'elle condamne** ; elle ne revient jamais par le repos.
- Une liste fermée de genres d'actes dans le noyau, que la doctrine de chaque foi (V4-384) marque comme valorisés ou condamnés ; le barème et les trois garde-fous de §7.7 (une fois par jour par acte, réserve plafonnée par la Ferveur, tout acte reconnu par le moteur).
- Brancher les actes que le jeu constate déjà (don, meurtre, vol, soin, rite, arrivée dans un lieu saint) ; un geste déclaré, daté et borné, pour ceux qu'il ne constate pas. À la table, le MJ accorde ou retire.
- La Ferveur monte avec les heures de rites et d'actes ; les prières sont des recettes fixes tirées des domaines des dieux (la table domaine vers éléments et intentions est une donnée du ruleset). Une foi qui condamne la magie.
- Le réglage « les dieux » (`repondent`, `lointains`, `muets`, §8) entre au registre de V4-417 avec ce ticket : il vient de V5-37, où rien ne l'aurait lu.
- C'est aussi ce qui manque à V4-384 (« la foi du personnage n'a pas encore d'effet »).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un don fait deux fois le même jour ne rapporte qu'une fois (test).
- [x] La réserve ne dépasse pas 4 points par niveau de Ferveur (test).
- [x] Une fidèle sans Canalisation lance une prière de soin de sa foi (test).
- [x] Au cran `muets`, aucun acte ne donne de Faveur (test).
- [x] Un acte condamné retire des points, une faute grave vide la réserve (test).
- [x] Le même meurtre donne de la Faveur dans une foi qui le valorise et en retire dans une foi qui le condamne (test).

**Dépend de.** V5-30, V5-32.

**Ce qui a été fait**
- **Le jugement des actes** (`src/core/rules/foi.ts`, `reponseDesDieux.ts`) : une liste fermée d'actes, l'avis de chaque foi calculé de sa doctrine, la Faveur gagnée, perdue ou vidée, la conversion. Rien n'est écrit par religion.
- **En solo**, le moteur reconnaît dans le tour le don, le soin, le coup, le meurtre, le vol, la tromperie, l'ennemi épargné, le rite et l'arrivée dans un lieu saint (`psyche/gestesDeFoi.ts`, `services/foiEnJeu.ts`). Les autres se déclarent sur la fiche.
- **Les prières** rejoignent les sorts de l'onglet Actions et se paient en Faveur, sans Canalisation. Une foi qui condamne la magie compte le sort canalisé comme une faute.
- **La Ferveur** protège de la peur et du charme quand aucun dieu ne répond.
- **Le réglage « Les dieux »** est au début de partie et dans les réglages en cours de partie ; il suit le domaine `fois` des règles actives.
- **L'écran** : un troisième onglet « Foi » à côté de « Grimoire » et « Composer » (`components/blocks/FoiDuPersonnage.tsx`, forme existante, pas d'esquisse).
- **Les données** : la compétence Ferveur, ses domaines de prières, un don (touché par une divinité) et une tare (honni) sont dans le fichier de règles personnel, hors de Git.

**Limites**
- Les prières n'apparaissent qu'une fois le fichier de règles réimporté.
- Vu avec des données d'essai, à 420 et 760 px ; jamais dans une vraie partie.
- Ce que le monde pense d'une personne fidèle est V5-80.
- Le canevas publié du catalogue n'est pas republié ; sa source l'est.

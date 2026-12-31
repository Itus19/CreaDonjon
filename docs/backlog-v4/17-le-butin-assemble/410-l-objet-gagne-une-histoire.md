# ☑ V4-410 — Un objet garde ses faits, prend un nom et peut s'éveiller · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** C'est la part émergente : une fois le ticket fait, l'épée qui tue une créature nommée s'en souvient, reçoit un nom et une page, et peut gagner une propriété liée à ce qu'elle a fait.

**À faire.**
- `made.deeds` (douze au plus) et les hauts faits de la spec §11, écrits par le moteur après un combat, une intrigue close, une nuit sur une terre marquée, des années de port.
- L'éveil : une chance tirée, une propriété du fonds liée au fait, hors capacité, deux au plus par objet. L'auteur le veut « relativement rare » : la chance par haut fait est un nombre réglable, bas par défaut.
- La page du wiki de l'objet naît au premier haut fait ; la frise de l'esquisse C la montre.
- Les objets des figures de l'histoire arrivent avec leurs faits ; un objet qui survit à qui le portait entre dans les intrigues de convoitise (`intrigues/convoitise.ts`).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Tuer une créature nommée avec une arme assemblée écrit le fait et lui donne un nom (test).
- [x] Sur mille hauts faits, la part d'éveils reste sous le seuil réglé (test).
- [x] Un éveil pose une propriété qui existe au fonds (test).

**Dépend de.** V4-402, V4-405.

**Ce qui a été fait** (31 décembre 2026). Les règles vivent dans `src/core/butin/hautsFaits.ts`, l'écriture dans `src/server/services/hautsFaitsDObjet.ts` ; la liste des faits et leur moment sont au §11 de la spec. Aucune migration.
- **Le nom** vient du premier haut fait vécu, dans la langue d'ici, et se voit sans rien lire. Un gobelin ou un villageois sans arme ne donne ni nom ni fait.
- **La page** du wiki naît avec lui, avec sa frise ; chaque fait s'y ajoute. Ce qui est gravé et qu'on n'a pas lu n'y est jamais écrit.
- **L'éveil** suit le réglage de partie `eveils` : jamais, rares (30 pour mille, par défaut) ou fréquents (150 pour mille).
- **Les objets des figures** arrivent avec le fait qu'elles les ont portés. Celui d'une personne morte lui survit, et un objet nommé peut attirer une convoitise comme un artefact.
- **Annuler le tour** rend les sacs d'avant.
- Les lieux profonds composent maintenant leurs trésors quand le butin est assemblé (`donjon.ts`), ce que V4-404 laissait en attente.

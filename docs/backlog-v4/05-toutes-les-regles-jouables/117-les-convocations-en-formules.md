# ☐ V4-117 — Les créatures convoquées dont le profil suit le niveau · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Dernier du classement de V4-54 au SRD (Convocation de dragon, Appel de destrier), mais **dix-sept fiches personnelles** de la table de l'auteur en dépendent : neuf sorts de convocation et huit esprits dont les PV, la CA et le nombre d'attaques suivent le niveau de l'emplacement. L'effet `summon` existe et pilote une créature alliée ; la fiche de la créature, elle, n'a que des nombres fixes. Une fois le ticket fait, une créature convoquée a un profil en formules, calculé au lancer.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C15, le profil en formules** : dans le bloc de stats d'une créature, les valeurs qui suivent le niveau (`slot.level`) ou le niveau de classe : PV (« 30 + 10 par niveau au-dessus du 3 »), CA (« 11 + niveau du sort »), nombre d'attaques de la multiattaque (« la moitié du niveau du sort », F2 de V4-104), bonus d'attaque et DD = ceux du lanceur. Calculé une fois au lancer par le parser fermé (`src/core/formula`, règle 7), jamais stocké comme dérivé (règle 16) au-delà de l'instance de combat.
- Les variantes d'une convocation (air, terre, eau) sont un choix contraint (`variants`).
- Exemples à faire passer en test : Convocation de dragon, Appel de destrier.
- **Affichage choisi par l'auteur (9 décembre, esquisse A de `fiche-de-sort/esquisses-creature-convoquee.html`)** : la créature convoquée est une fiche à part (bloc de stats, type créature) que le sort cite par son effet `summon` ; le profil n'est plus noyé dans la description du sort. La fiche de sort en montre une carte compacte (CA, PV, vitesse, actions, valeurs recalculées pour l'emplacement choisi par un sélecteur de niveau) et un lien vers la fiche entière, avec la mise en page des monstres. Un choix de forme (Appel de familier) montre les formes possibles, chacune étant une fiche de bête déjà au wiki.

**Sous-tâches Haiku** : vérifier que les tests ne citent que des fiches du SRD.

**Critères d'acceptation**
- [ ] Convocation de dragon lancée au niveau 6 donne une créature dont les PV et la CA suivent la formule.
- [ ] Le profil calculé n'existe que dans l'instance de combat.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 ; V4-104 (multiattaque). Peut remonter dans l'ordre si la table de l'auteur se sert des convocations.

**Ce qui a été fait** (à remplir à la clôture).

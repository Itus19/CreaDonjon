# ☐ V4-113 — Pousser, attirer, téléporter · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Dixième du classement de V4-54, environ 55 règles. Le moteur ne déplace une créature que vers une des trois zones abstraites (`move`), ou de 3 m par la botte Poussée. Onze sorts poussent ou attirent, treize téléportent (Foulée brumeuse, Porte dimensionnelle), sans compter les aptitudes (Technique de la Paume) et les dons (Faveur de déplacement dimensionnel). Une fois le ticket fait, ces déplacements ont une distance et une direction.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C11, le déplacement forcé** : l'effet `move` étendu : pousser ou attirer de X m en ligne droite, depuis la source ; ne provoque pas d'attaque d'opportunité (V4-65) ; s'arrête sur un mur. Sur un plan par les positions, sans plan par la lecture des zones. **V4-68** fait la bousculade (1,5 m) avec cette forme : une seule fonction.
- **C12, la téléportation** : soi ou une créature consentante, jusqu'à X m, vers un point vu (ou nommé : Porte dimensionnelle), échange de places. N'est pas un déplacement : pas d'attaque d'opportunité, pas de terrain.
- Exemples à faire passer en test : Technique de la Paume (pousser de 4,5 m), Foulée brumeuse, Porte dimensionnelle, Faveur de déplacement dimensionnel.

**Sous-tâches Haiku** : compter les sorts du SRD qui poussent, attirent ou téléportent.

**Critères d'acceptation**
- [ ] Une créature poussée de 4,5 m recule en ligne droite et s'arrête sur un obstacle, sans attaque d'opportunité.
- [ ] Foulée brumeuse place le lanceur à un point vu à 9 m au plus.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. S'accorde avec V4-68 (bousculade) et V4-65 (attaque d'opportunité).

**Ce qui a été fait** (à remplir à la clôture).

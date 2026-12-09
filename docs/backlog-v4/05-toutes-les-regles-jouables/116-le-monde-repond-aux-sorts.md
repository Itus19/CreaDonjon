# ☐ V4-116 — Le monde répond aux sorts : objets, illusions, voyage lointain · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Treizième du classement de V4-54, environ 70 règles, hors combat pour la plupart. Trois briques qui demandent au modèle du monde de répondre : un effet sur un objet (ouvrir une serrure, réparer, verrouiller, contenir : Déblocage, Réparation, Sac sans fond), une illusion posée dans la scène qu'on perce par un test (Image silencieuse, Illusion mineure), et un voyage vers un lieu lointain (Téléportation, Changement de plan, Mot de retour). Le cap (`docs/CAP.md`, la liberté d'abord) les rend utiles au solo ; elles sont dernières parce que chacune touche un système du monde, pas parce qu'elles comptent peu.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **G1, l'effet sur un objet du monde** : ouvrir, verrouiller, réparer, briser, contenir, sur un objet de la scène ou de l'inventaire (`inventory`, les serrures et portes de la scène). Les objets qui contiennent (Sac sans fond) gardent leur poids propre dans l'encombrement (`encumbrance.ts`).
- **G2, l'illusion à percer** : un objet de scène marqué « illusion », qui bloque la vue ou trompe, avec un DD ; un test d'Investigation (action Étudier, V4-90) la perce ; toucher la traverse. Ce que voit le joueur ne dit pas que c'est une illusion avant qu'il la perce (règle 5).
- **G3, le voyage lointain** : déplacer le groupe vers un lieu connu (selon la familiarité, avec la table d'erreur de Téléportation, G4 de V4-114) ou vers un autre plan, par le système de voyage (ADR 0139), sans le temps de route.
- Exemples à faire passer en test : Déblocage, Image silencieuse, Téléportation, Sac sans fond.

**Sous-tâches Haiku** : lister les sorts du SRD d'illusion, d'objet et de voyage.

**Critères d'acceptation**
- [ ] Déblocage ouvre une porte verrouillée de la scène.
- [ ] Une Image silencieuse trompe un PNJ jusqu'à ce qu'il réussisse son test ; le joueur ne la voit pas marquée comme illusion.
- [ ] Téléportation déplace le groupe vers un lieu connu, avec le risque d'erreur de la table.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61, V4-114 (table tirée). S'accorde avec V4-90 (Étudier) et le voyage (ADR 0139).

**Ce qui a été fait** (à remplir à la clôture).

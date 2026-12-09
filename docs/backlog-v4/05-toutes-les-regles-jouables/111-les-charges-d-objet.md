# ☐ V4-111 — Les charges d'objet · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Huitième du classement de V4-54 : 47 objets magiques du SRD regagnent des charges, presque toujours « 1d6 + 1 à l'aube », souvent avec un risque à la dernière charge (sur un 1 au d20, l'objet se détruit). Le bloc `charges` porte la recharge en texte ; une ressource `dawn` remet tout. Une fois le ticket fait, une baguette ou un bâton se recharge comme le dit sa fiche et se paie par ses charges.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **A5** : la recharge d'une ressource rend une quantité en formule (`1d6 + 1`, lancée par le serveur), à l'aube ou à un autre moment du vocabulaire ; la dernière charge dépensée peut déclencher un jet (« sur un 1, l'objet est détruit ») par le vocabulaire des effets.
- Le coût d'une activation d'objet se paie en charges, et le niveau du sort lancé monte avec les charges dépensées (Baguette de projectiles magiques) : `cost.resources` en formule et `slot.level` existent, les relier.
- Le bloc `charges` passe à cette forme dans **V4-59** ; ce ticket fournit la recharge et la destruction.
- Exemples à faire passer en test : Baguette de projectiles magiques, Bâton de guérison, Bâton de feu.

**Sous-tâches Haiku** : compter les objets du SRD qui regagnent des charges.

**Critères d'acceptation**
- [ ] Une baguette regagne 1d6 + 1 charges à l'aube, tirées par le serveur, sans dépasser son maximum.
- [ ] Dépenser sa dernière charge peut la détruire.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-59 (objets).

**Ce qui a été fait** (à remplir à la clôture).

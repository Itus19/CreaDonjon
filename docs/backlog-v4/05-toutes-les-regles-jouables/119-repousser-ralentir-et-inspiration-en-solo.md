# ☐ V4-119 — Les bottes Poussée et Ralentissement jouées, l'Inspiration héroïque dépensée en solo · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Trois manques laissés par V4-70 (le guerrier complet), demandés par l'auteur le 9 décembre. En solo, les bottes Poussée et Ralentissement ne sont qu'une indication dans le journal : le PNJ ne recule pas et garde sa vitesse. Et l'Inspiration héroïque se gagne (Guerrier héroïque, repos), mais rien ne permet de la dépenser pendant un tour solo. Une fois le ticket fait, ces trois règles changent vraiment le combat.

**À faire.**
- **Lire d'abord** : le « Ce qui a été fait » de V4-70, `src/server/services/soloBottes.ts`, `src/core/rules/weaponMastery.ts`, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur (règle 8).
- **Ralentissement** : un PNJ touché par la botte perd 3 m de vitesse jusqu'au début du prochain tour du personnage, sans cumul. Marque `botte:slow:` comme la Sape, lue par le déplacement des PNJ (`soloNpcTurns.ts`, `moveToward`) et à la table par le budget de mouvement.
- **Poussée** : le PNJ (taille G au plus) recule de 3 m en ligne droite, sur le plan quand il existe, sinon d'une zone abstraite. Passe par le déplacement forcé de **V4-113** (brique C11) : une seule fonction, pas de doublon. Si V4-113 n'est pas fait, ce ticket l'attend pour la Poussée seulement.
- **Inspiration héroïque en solo** : la personne qui joue la dépense pour relancer un dé d'un test d20 de son tour (la règle 2024), à la fenêtre de jet déjà ouverte ou par une phrase (« j'utilise mon inspiration »). Le moteur relance, garde le nouveau résultat, remet l'inspiration à 0. **Interface : esquisses d'abord**, choix de l'auteur avant tout code.

**Critères d'acceptation**
- [ ] Un PNJ ralenti avance de 3 m de moins à son tour, et retrouve sa vitesse au début du tour suivant du personnage.
- [ ] Un PNJ repoussé s'éloigne de 3 m (ou d'une zone), sans attaque d'opportunité ; une créature TG ou plus ne bouge pas.
- [ ] En solo, dépenser l'Inspiration héroïque relance un d20 raté ; sans inspiration, la demande est refusée avec une phrase claire.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-70. La Poussée dépend de V4-113.

**Ce qui a été fait** (à remplir à la clôture).

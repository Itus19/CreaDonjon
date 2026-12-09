# ☑ V4-119 — Les bottes Poussée et Ralentissement jouées, l'Inspiration héroïque dépensée en solo · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Trois manques laissés par V4-70 (le guerrier complet), demandés par l'auteur le 9 décembre. En solo, les bottes Poussée et Ralentissement ne sont qu'une indication dans le journal : le PNJ ne recule pas et garde sa vitesse. Et l'Inspiration héroïque se gagne (Guerrier héroïque, repos), mais rien ne permet de la dépenser pendant un tour solo. Une fois le ticket fait, ces trois règles changent vraiment le combat.

**À faire.**
- **Lire d'abord** : le « Ce qui a été fait » de V4-70, `src/server/services/soloBottes.ts`, `src/core/rules/weaponMastery.ts`, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur (règle 8).
- **Ralentissement** : un PNJ touché par la botte perd 3 m de vitesse jusqu'au début du prochain tour du personnage, sans cumul. Marque `botte:slow:` comme la Sape, lue par le déplacement des PNJ (`soloNpcTurns.ts`, `moveToward`) et à la table par le budget de mouvement.
- **Poussée** : le PNJ (taille G au plus) recule de 3 m en ligne droite, sur le plan quand il existe, sinon d'une zone abstraite. Passe par le déplacement forcé de **V4-113** (brique C11) : une seule fonction, pas de doublon. Si V4-113 n'est pas fait, ce ticket l'attend pour la Poussée seulement.
- **Inspiration héroïque en solo** : la personne qui joue la dépense pour relancer un dé d'un test d20 de son tour (la règle 2024), à la fenêtre de jet déjà ouverte ou par une phrase (« j'utilise mon inspiration »). Le moteur relance, garde le nouveau résultat, remet l'inspiration à 0. **Interface : esquisses d'abord**, choix de l'auteur avant tout code.

**Critères d'acceptation**
- [x] Un PNJ ralenti avance de 3 m de moins à son tour, et retrouve sa vitesse au début du tour suivant du personnage.
- [x] Un PNJ repoussé s'éloigne de 3 m (ou d'une zone), sans attaque d'opportunité ; une créature TG ou plus ne bouge pas.
- [x] En solo, dépenser l'Inspiration héroïque relance un d20 raté ; sans inspiration, la demande est refusée avec une phrase claire.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-70. La Poussée dépend de V4-113.

**Ce qui a été fait** (9 décembre 2026).
- **Ralentissement** : la botte pose la marque `botte:slow:<source>:<round>` (`weaponMastery.ts`), qui tombe au début du prochain tour de son auteur comme la Sape et se lit « Ralenti ». `vitesseRalentie` retire 3 m, sans cumul, jamais sous 0 ; elle est lue par le déplacement des PNJ en solo (`soloNpcTurns.ts`), le pas du personnage en solo (`pasDuPjEnCombat`) et le déplacement d'un PJ à la table (`combatPositions.ts`). La marque se pose aussi à la table, par le même `masteryOnAttack`.
- **Poussée** : V4-113 n'est pas fait, mais V4-68 a déjà posé la brique C11 (`deplacementForce.ts`, une seule fonction). La botte rend `push: { metres: 3 }` ; en solo, `soloBottes.ts` lit la taille de la cible (TG et Gig ne bougent pas, taille inconnue lue Moyenne) et la repousse par `deplacerDeForce` (`deplacementForceSolo.ts`), désormais partagé avec la bousculade de V4-68 : sur le plan sa place, sinon sa zone, que la boucle de tour reporte dans la scène (`zoneForcee`). Aucune attaque d'opportunité. À la table, l'indication reste : le MJ déplace le jeton.
- **Inspiration héroïque** (esquisse B choisie par l'auteur) : la pastille du jet demande `offrirInspiration` ; quand le personnage a l'Inspiration et que le d20 d'une attaque, d'un test ou d'une sauvegarde tombe (sauf un 20), le serveur s'arrête, garde le dé dans `pending_request.inspiration_offer` (aucune migration : champ JSON facultatif) et la pastille montre « Relancer · Inspiration » et « Garder ». `POST /api/solo/tour/inspiration` tranche (`decideHeroicInspiration`, logique pure dans `inspirationHeroique.ts`) : relancer retire le point et relance le d20 au serveur, le nouveau est gardé même pire ; sans inspiration, « Tu n'as pas d'Inspiration héroïque à dépenser. ». Les réactions peuvent encore intervenir ensuite. Recharger la page ne relance pas gratuitement : l'offre posée est rendue telle quelle.
- **Limites comblées** (9 décembre 2026, demande de l'auteur après la fusion de la PR 294) :
  - « Annuler ce tour » rend l'Inspiration dépensée : l'état d'avant la relance est mis dans l'instantané du tour.
  - Les boutons de la fiche et l'outil de dés proposent aussi la relance, par la même pastille B (l'offre reste dans la demande en attente).
  - Bottes des PNJ (choix de l'auteur : « ceux qui ont le trait Maîtrise ») : seul un PNJ dont la fiche porte un trait « Maîtrise des armes » / « Weapon Mastery » joue la botte de l'arme du SRD que nomme son attaque (`bottesDesPnj.ts`, liste des armes lue dans le ruleset de la partie, une fois par tour). En solo (`soloNpcTurns.ts`) : marques, Écorchure, Renversement (sauvegarde au serveur), Poussée par la brique C11, sur le personnage comme sur un autre PNJ ; ses marques tombent au début de son tour suivant. À la table (`targetedRoll.ts`), même `masteryOnAttack` pour une créature du catalogue qui porte le trait ; la Poussée reste une indication.
- **Limites restantes** : la taille du personnage reste Moyenne ; la phrase « j'utilise mon inspiration » n'est pas lue (sous l'esquisse B, la pastille la propose d'elle-même) ; une attaque de PNJ arrêtée pour la réaction du personnage ne joue pas sa botte ; le chemin de la table n'a pas de test unitaire (seulement d'intégration contre la base), sa logique est celle du personnage, déjà testée.

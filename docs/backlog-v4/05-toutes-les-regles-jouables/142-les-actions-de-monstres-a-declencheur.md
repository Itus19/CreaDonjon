# ☑ V4-142 — Les actions de monstres à déclencheur : avaler, se fractionner, regards, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-140 (10 décembre, ADR 0160) a laissé : les actions bonus et réactions des monstres du SRD 2024 qui demandent un déclencheur, une créature nouvelle ou un état durable. Elles restent affichées avec la puce « décrite ».

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/reactionsAuxEvenements.ts` (brique A8, V4-109).
- **Avaler** (ver pourpre, béhir, remorhaz, tarasque) : Aveuglé et Entravé, abri total, acide au début de chaque tour du monstre, régurgiter sur 30 dégâts ; à faire avec V4-115 ou ici.
- **Se fractionner** (pouding noir, gelée ocre) : deux créatures nouvelles au combat, la moitié des PV chacune.
- **Regards et cris à déclencheur** : Regard troublant (diable des chaînes, au début du tour du personnage), Cri (criard), Nuage d'encre (pieuvres).
- **Réactions particulières** : Détourner l'attaque (chef gobelin), Protection (gardien protecteur), Dévier le projectile (géant de pierre), Antennes réflexes (oxydeur), Poursuite (nalfeshnee).
- **Actions bonus particulières** : Moulinet (Rampage), Piqué, Ramener (ettercap), Marche des arbres, Saut éthéré, Bulles, Disparition, Consumer la vie, Cri de guerre ; les sauvegardes en action bonus (Gémissement, Regard pétrifiant, Cauchemar) au tour solo.
- **Sorts de renfort** lancés en action bonus en solo : Bénédiction, Sanctuaire, Invisibilité, Arme spirituelle, Restauration partielle.
- **Le trajet d'un téléport** (il suit aujourd'hui le chemin à pied) ; **la taille d'une forme** (l'hybride de taille G d'un lycanthrope, les formes du vampire) ; à la table, se cacher reste au MJ.

**Critères d'acceptation**
- [x] En solo, un ver pourpre avale sa proie empoignée, et un pouding noir tranché se fractionne.
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-140. Avaler : V4-115.

## Ce qui a été fait (12 décembre 2026, ADR 0171)

- **L'empoignade à la touche** (`priseALaTouche`, 26 attaques du SRD 2024, anglais et français) : « If the target is a Large or smaller creature, it has the Grappled condition (escape DC 19) » se joue au tour solo des PNJ, taille de la cible vérifiée, avec la source de la prise ; « and it has the Restrained condition until the grapple ends » (ou « While Grappled, the target has the Restrained condition ») pose aussi Entravé, qui tombe avec la prise (marque `entrave_par_prise`, dans le tour des PNJ comme quand le personnage se dégage). Le DD d'évasion de la fiche sert à se dégager (`ddDEvasion`).
- **Engloutir** (`engloutissementDe` : ver pourpre, béhir, remorhaz, tarasque) : son attaque faite, la créature engloutit en action bonus une créature qu'elle empoigne, assez petite, sur une sauvegarde ratée (le personnage d'abord) ; l'engloutie est Aveuglée, Entravée, plus empoignée, à l'abri total du dehors (marque `englouti_par:<ligne>` : elle ne vise que son ventre, et seul celui-ci l'atteint, aussi pour l'attaque d'arme du personnage et le jet ciblé de la table). Au début de chacun de ses tours, ses sucs la rongent (dés du serveur). À la fin du tour du personnage englouti, 30 dégâts ou plus portés de l'intérieur (PV gardés dans `engloutissement:pv`) font jouer la sauvegarde de Constitution ; ratée, elle régurgite tout, À terre. Morte, elle libère ce qu'elle tenait, À terre.
- **Se fractionner** (`divisionDe`, `divisionSolo.ts` : pouding noir, gelée ocre) : au début du passage des PNJ, une créature en péril ou touchée par la foudre ou le tranchant, Grande ou Moyenne, à 10 PV ou plus et sa réaction libre, se divise : sa ligne garde la moitié des PV (et pour maximum), une taille de moins (`taille:<taille>`), et une seconde ligne de la même fiche entre au combat à la même initiative et joue aussitôt.
- **Relevé** : `docs/couverture-srd.md` régénéré, monstres jouables 96 → 97 sur 334 (le béhir ; les autres gardent un trait décrit) ; 104 → 98 actions de monstre décrites.
- **Limites** (ADR 0171) : « le pouding » visé par le personnage est la première ligne vivante de la fiche ; « Annuler ce tour » ne recolle pas une division ; une division par le coup d'un allié se lit au passage suivant ; la prise d'une touche suspendue par une fenêtre de réaction n'est pas reprise ; un PNJ englouti ne fait pas régurgiter ; un sort du personnage en solo ne vérifie pas l'abri de l'engloutissement ; grenouille, crapaud géants et kraken restent décrits. À la table, seul l'abri total est lu : avaler et se fractionner restent au MJ.
- **Reste**, repris par [V4-176](176-les-actions-de-monstres-a-declencheur-suite.md) : regards et cris à déclencheur, réactions et actions bonus particulières, sorts de renfort, trajet d'un téléport, taille d'une forme.

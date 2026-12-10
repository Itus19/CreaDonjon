# ☐ V4-141 — Les actions de monstres à déclencheur : avaler, se fractionner, regards, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] En solo, un ver pourpre avale sa proie empoignée, et un pouding noir tranché se fractionne.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-140. Avaler : V4-115.

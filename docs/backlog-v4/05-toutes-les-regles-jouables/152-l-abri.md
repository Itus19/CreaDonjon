# ☐ V4-152 — L'abri : Abri partiel et Abri important lus à l'attaque et aux sauvegardes de Dextérité · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'abri (SRD 5.2.1, « Abri » : partiel +2, important +5 à la CA et aux sauvegardes de Dextérité, total : pas de cible) n'est lu nulle part dans le moteur. V4-146 (le paladin complet) l'a trouvé en route : le Châtiment de protection (Dévotion 15) donne un Abri partiel au paladin et à ses alliés dans son aura, jusqu'au début de son tour suivant, chaque fois qu'il lance Châtiment divin.

**À faire.**
- **Noyau, tests d'abord** : une cible de modificateur `cover` (partiel, important), lue par la CA d'une cible à l'attaque et par ses sauvegardes de Dextérité ; portée par une aura (`zAura`), comme l'Aura de protection.
- **Châtiment de protection** : lancer Châtiment divin (par emplacement ou sans) pose sur le paladin un effet jusqu'au début de son tour suivant, qui allume l'aura d'abri ; en solo et à la table.
- L'abri d'un mur ou d'un obstacle sur le plan (V3.2-122) se décide au même ticket, ou se nomme en ticket.
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur.

**Critères d'acceptation**
- [ ] Un allié à 3 m d'un paladin de la Dévotion de niveau 15 qui vient de lancer Châtiment divin a +2 à la CA contre l'attaque d'un gobelin, jusqu'au début du tour suivant du paladin, en solo et à la table.
- [ ] Le relevé régénéré donne le Châtiment de protection jouable.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-146.

## Ce qui a été fait

- **Noyau** (`src/core/rules/abri.ts`, tests d'abord dans `abri.test.ts`) : la cible de modificateur `cover` (`op: "max"`, 2 partiel, 5 important) ; deux abris ne s'additionnent pas, le plus fort l'emporte et l'abri total (`null`) passe avant tout (`abriLePlusFort`). La fiche (`characterSheet`) rend `cover` et ajoute l'abri reçu aux **sauvegardes de Dextérité** ; la **CA** de la fiche n'en tient pas compte : l'abri s'ajoute au moment de l'attaque, au plus fort avec celui du plan (V3.2-127, `planCover.ts`).
- **L'aura allumée par un état** : `zAura.while_conditions`, lu par `aurasCovering` (l'aura ne s'étend que tant que sa source porte l'un de ces états).
- **Châtiment de protection** : une aura d'Abri partiel (3 m, 9 m avec Aura étendue, `self`, éteinte si le paladin est Neutralisé) dans `modifiers-2024.json`, allumée par la marque `protective-smite`. Châtiment divin (par emplacement ou le gratuit du Châtiment du paladin) la pose sur le paladin en combat (`featureActivation.ts`, `marqueApresActivation`) ; elle tombe au début de son tour suivant (`expiredMasteryMarkers`, comme Esquiver), à la table comme en solo. Sa lacune est retirée de `playable-2024.json`.
- **Lu à l'attaque** : à la table, `resolveTargetedRoll` ajoute l'abri reçu à la CA de la cible (attaque d'arme ou de monstre, fenêtre de réaction comprise, et attaque de sort), avec le fait « Abri partiel (Châtiment de protection) : +2 à la CA de Lia. » ; en solo, le tour des PNJ (`frapper`) prend le plus fort de l'abri du plan et de celui de l'aura, et la sauvegarde de Dextérité du personnage le compte. `abriRecuDesAuras` (`combatAuras.ts`) ne lit rien tant qu'aucun PJ ne porte la marque.
- **L'abri d'un mur ou d'un obstacle sur le plan** de la table : nommé en **V4-161** (le solo l'a déjà, V3.2-127).
- **Aucune interface neuve** : la marque s'affiche comme un état (« Châtiment de protection »), le fait dit l'abri.
- **Après la fusion** : réimporter le SRD (`npm run ingest:srd`) pour que la règle porte son aura en base, puis régénérer le relevé (`scripts/couverture-srd.ts`) : le Châtiment de protection y passe jouable.
- **Limite** : les sauvegardes de Dextérité du personnage en solo lisent l'abri du Châtiment ; l'Aura de protection n'y est toujours pas lue au tour des PNJ (lacune antérieure, hors de ce ticket).

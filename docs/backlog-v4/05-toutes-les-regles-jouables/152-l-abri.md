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

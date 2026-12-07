# ☑ V3.2-178 — Les icônes apparaissent en fondu quand un menu ou un volet s'ouvre · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Quand un menu ou un volet s'ouvre, ses icônes surgissent d'un coup. Un fondu court avec un léger flou qui se dissipe rend l'ouverture plus douce. **Seulement à l'apparition**, jamais au survol : un flou au survol rend l'icône floue au moment où l'on veut la lire. Demande de l'auteur, 7 décembre.

**À faire.**
- Esquisses : fondu et flou ensemble, en cascade (les icônes l'une après l'autre), ou fondu seul ; l'auteur choisit.
- Une animation CSS jouée au montage sur les icônes (`svg`) des menus (`[role="menu"]` : `ActionsMenu`, menu flottant du rail, `AddRuleMenu`) et des conteneurs marqués d'une classe dédiée (feuille du bas, volets du solo). Pas sur le rail lui-même, qui se remonte à chaque navigation.
- Flou de 4 px au plus, 200 ms environ.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Ouvrir un menu à icônes joue le fondu ; le survoler ne floute rien.
- [x] Naviguer d'une page à l'autre ne rejoue pas l'animation sur le rail.
- [x] Avec « réduire les animations », les icônes apparaissent nettes tout de suite.

**Dépend de.** Rien.

**Ce qui a été fait** (7 décembre, fil « Améliorer les animations de l'interface », variantes choisies sur esquisses : https://claude.ai/artifact/TX77Nrc94S5mnYbKapb9G7).
- `app/globals.css` : les `svg aria-hidden` d'un `[role="menu"]` (menu flottant du rail, `ActionsMenu`, `AddRuleMenu`) ou d'un conteneur `.apparition-icones` passent du flou (4 px) au net en 200 ms, en cascade de 35 ms par élément (variante B choisie par l'auteur). Joué au montage seulement.
- `.apparition-icones` posé sur le contenu de la feuille du bas (`FeuilleDuBas`) et sur les volets de lecture et d'une personne du solo (`SoloShell`). Pas sur le rail, qui se remonte à chaque navigation.
- Vérifié dans l'app : animation et délais calculés sur un menu injecté.

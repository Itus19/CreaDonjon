# ☐ V4-195 — Le monde répond aux sorts, suite : la table, le sac, les plans · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-116 a laissé en limites : les briques G1, G2 et G3 existent dans le noyau et se jouent en solo par la phrase ; la table, le rangement dans un contenant et les autres plans attendent.

**À faire.**
- **À la table** : le MJ voit et règle les objets du monde (porte déverrouillée, Verrou magique), pose et perce les illusions (qui les a percées), et choisit la destination d'une Téléportation (la familiarité, le d100 lancé par le serveur). **Esquisses d'abord**, choix de l'auteur avant tout code.
- **Ranger dans un contenant** : une phrase ou l'onglet Sac (« je range la corde dans le sac sans fond ») place un objet dans le contenant d'un objet doté d'une contenance (`contain.lb`) ; la surcharge détruit le sac (SRD) et le dit. L'onglet Sac est un écran : esquisses d'abord.
- **Verrou magique, ouverture impossible** : aujourd'hui le DD le plus haut du moteur (30) ; il faut une issue « impossible sans magie », sans jet, dans le test fin (`fineDc.ts`) et à l'écran.
- **Les autres plans** : Changement de plan ne déplace pas la scène tant que le monde ne décrit aucun plan ; décider avec l'auteur ce qu'est un plan dans le monde de la partie.
- **Familiarité** : « objet lié » et « cercle permanent » (Cercle de téléportation, séquence de runes connue) ne sont pas encore suivis ; « grande familiarité » ne vaut que pour le lieu où l'on se tient. Retenir le temps passé dans une ville.
- **PNJ** : un PNJ lanceur qui pose une illusion (sorts de PNJ, `npcSpells.ts`) ; l'illusion du PNJ trompe le personnage jusqu'à son Étude.
- **Briques du corpus** encore à saisir : Terrain hallucinatoire, Tarot fantasmagorique, Mimique (G2) ; Carafe intarissable (G1) ; Cercle de téléportation, Voie végétale (G3).

**Critères d'acceptation**
- [ ] Les esquisses de la table et du Sac ont été choisies par l'auteur, puis codées.
- [ ] Un objet se range dans le Sac sans fond et ne pèse plus ; surchargé, le sac est détruit.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-116.

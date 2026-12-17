# ☐ V4-196 — Le monde répond aux sorts, suite : la table, l'onglet Sac, les plans · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-116 a laissé en limites : les briques G1, G2 et G3 existent dans le noyau et se jouent en solo par la phrase ; la table, l'onglet Sac et les autres plans attendent. Le rangement par la phrase et l'ouverture impossible du Verrou magique ont été faits dans V4-116 avant sa fusion.

**À faire.**
- **À la table** : le MJ voit et règle les objets du monde (porte déverrouillée, Verrou magique), pose et perce les illusions (qui les a percées), et choisit la destination d'une Téléportation (la familiarité, le d100 lancé par le serveur). **Esquisses d'abord**, choix de l'auteur avant tout code.
- **Ranger depuis l'onglet Sac** : la phrase range déjà (V4-116, `contenants.ts`) ; l'onglet Sac doit montrer ce que contient le Sac sans fond et permettre d'y ranger ou d'en sortir d'un geste. C'est un écran : esquisses d'abord. Le volume (64 pieds cubes) reste à compter si les objets reçoivent un volume.
- **Les autres plans** : Changement de plan ne déplace pas la scène tant que le monde ne décrit aucun plan ; décider avec l'auteur ce qu'est un plan dans le monde de la partie.
- **Familiarité** : « objet lié » et « cercle permanent » (Cercle de téléportation, séquence de runes connue) ne sont pas encore suivis ; « grande familiarité » ne vaut que pour le lieu où l'on se tient. Retenir le temps passé dans une ville.
- **PNJ** : un PNJ lanceur qui pose une illusion (sorts de PNJ, `npcSpells.ts`) ; l'illusion du PNJ trompe le personnage jusqu'à son Étude.
- **Briques du corpus** encore à saisir : Terrain hallucinatoire, Tarot fantasmagorique, Mimique (G2) ; Carafe intarissable (G1) ; Cercle de téléportation, Voie végétale (G3).

**Critères d'acceptation**
- [ ] Les esquisses de la table et du Sac ont été choisies par l'auteur, puis codées.
- [ ] L'onglet Sac montre le contenu du Sac sans fond et y range ou en sort un objet d'un geste.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-116.

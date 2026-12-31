# ☑ V4-355 — La guilde en jeu : la salle, le tableau, la plaque et l'onglet « Guilde » (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Montrer la guilde : ses lieux dans la ville, le tableau qu'on lit sur place, le rang et la compagnie (`specs/societes.md` §11.4, §11.10).

**Lignes directrices** (Fable, 30 décembre). Les règles viennent de V4-352 à V4-354.
1. Les lieux (panneau, comptoir, salle) dans le plan de la ville ; la page de faction.
2. Le tableau : un objet du lieu, lu par un geste, affiché comme une carte de choix.
3. L'onglet « Guilde » du volet « Réputation » (esquisse A de la spec) : rang, progression, quêtes, compagnie. La loyauté se dit en une phrase, jamais en chiffre.
4. Le réglage `guilde` : l'écran est fait (V4-277, V4-352) ; reste ce que `mercenary` change en jeu (spec §11.3).
5. Les trois jeux de libellés de rang.
6. Là où le pouvoir interdit la guilde (`statutDansLEtat`, V4-352), l'histoire a fermé la maison : ce qu'il en reste se lit ici, un panneau sous le manteau (spec §11.2).
7. Laissé par V4-353 : appliquer `droitsDuRang` (la porte sans taxe, le crédit au coffre, le lit à la salle, le rachat des dépouilles), et le choix du jeu de libellés.
8. Laissé par V4-354 : l'onglet montre `scene.compagnies` (nom, qui mène, partage, caisse, membres et leur place) ; la loyauté se dit par `marcheDeLaLoyaute`. Les gestes de phrase existent : un bouton envoie la phrase, il ne refait pas la règle.

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour. Jamais d'émoji.

**Critères d'acceptation**
- [x] On s'inscrit, on lit un tableau, on prend et on rend une affiche, on voit son rang monter.
- [x] En réglage `none`, aucun de ces écrans n'apparaît.

**Dépend de.** V4-353, V4-354.

**Ce qui a été fait** (31 décembre, sans migration). Vérifié par des tests, pas encore dans une vraie partie.
- **L'onglet « Guilde »** du volet « Ta réputation » (esquisse A) : la plaque et ses points, l'épreuve qui manque, ce que le rang ouvre ici, les quêtes prises, la compagnie. Chaque bouton écrit une phrase dans « Que fais-tu ? » et ne refait aucune règle. Lu à l'ouverture du volet (`services/guildeDuPersonnage.ts`).
- **Le tableau** se lit sur place : une carte dans le fil, une ligne par affiche, « Décrocher » ou la raison du refus. Avant, le comptoir proposait d'office la première affiche ; maintenant, c'est le personnage qui choisit. Quand quelqu'un d'autre mène la compagnie, c'est toujours cette personne.
- **La maison** est un lieu de la ville (« Maison de la Guilde d'aventure »), où l'on trouve du monde comme dans une auberge. Un panneau n'a pas de lieu à lui.
- **`mercenary`** : un panneau à la maison de ville, sans rang ni registre ni autres compagnies ; les affiches y viennent des mêmes faits, tout près.
- **La guilde interdite** : l'histoire retient les villes où l'interdit a fermé une maison (`sousLeManteau`). Des affiches y passent encore à l'auberge ou à la taverne, pour qui porte une plaque ou connaît quelqu'un de l'ombre dans cette ville, et qui le demande (« les annonces qui passent sous le manteau »). La marque ne part jamais vers l'écran (`villeSansLEnvers`).
- **Le réglage baissé** en cours de partie ferme les maisons sans rien effacer.
- **Les noms des rangs** (lettres, métaux, noms) se choisissent dans « L'histoire du monde » et valent partout où un rang se dit.
- **Ce qu'un rang ouvre** (`services/droitsDeGuilde.ts`) : la porte sans péage (D, à charte ou tenue par l'État), un mois de vie modeste au coffre (C), un lit à la salle (B, la moitié d'une journée modeste, choix maison), plus de cotisation (S). Là où chaque maison est seule (`small`), la plaque ne vaut que dans la sienne.

*Corrigé au passage* : le réglage « finances » du monde se lisait toujours à son défaut dans les réglages en cours de partie (`getWorldSettingsRaw` ne le demandait pas).

*Reste* : le rachat des dépouilles et l'identification payée demandent quelqu'un au comptoir qui achète et qui examine ; les autres droits attendent leur mécanique (former quelqu'un, V4-275 ; ouvrir un comptoir, V4-292 ; être jugé par la guilde ou reçu par qui gouverne, V4-293 et suivants). L'onglet ne les promet pas. Le personnage voit sa compagnie même dans un monde sans guilde, s'il en a fondé une. Une demande que la guilde refuse d'afficher n'existe pas encore : le panneau sous le manteau montre les affiches ordinaires.

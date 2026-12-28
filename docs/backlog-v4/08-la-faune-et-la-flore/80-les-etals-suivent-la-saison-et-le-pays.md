# ☑ V4-80 — Les étals et les menus suivent la saison et le pays · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut des cartes d'auberge variées, tirées dès qu'on les demande. Aujourd'hui rien ne les relie au pays : on peut servir du gibier en pleine disette. Une fois le ticket fait, ce qu'une auberge sert et ce qu'un marché vend suit le biome, la saison et la réserve de la contrée.

**À faire.**
- Le tirage de la carte d'un lieu puise ses plats et ses denrées dans le catalogue (V4-74), filtré par le biome de la ville, la période et le niveau de la réserve (V4-75) : le pain, la bouillie ou le riz d'après ce que la région cultive (plantes cultivées, spec §3.6), du gibier quand il y en a, des champignons en saison, du poisson sur la côte.
- Le prix monte quand la réserve est à « rare », et la denrée disparaît à « rien ». Quand l'économie des denrées existe (V4-85), c'est elle qui fixe le facteur de prix : ne pas le calculer deux fois.
- Une herboristerie ou un étal d'herbes vend les plantes `medicinal` et `aromatic` du pays, avec leur nom (le personnage les reconnaît alors, V4-77).
- Tirage à graine fixe par lieu et par semaine : la carte ne change pas à chaque question.
- Interface : si l'affichage de la carte change, esquisses d'abord (consigne de l'auteur du 7 décembre).

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] La carte d'une auberge de la taïga en hiver ne propose aucun fruit frais (test).
- [x] Le même lieu la même semaine rend la même carte (test).
- [x] À réserve « rare », le prix du gibier est plus haut qu'à « ordinaire » (test).

**Dépend de.** V4-74, V4-75. À coordonner avec V4-85.

**Ce qui a été fait** (27 décembre 2026, sans migration).
- **La semaine du pays** se calcule à la lecture (`src/core/nature/carteDuPays.ts`) : la contrée de la ville, la période, la météo récente et ce qu'on y a déjà pris donnent les espèces et leur réserve ; la graine tient au lieu et à la semaine.
- **La table** d'une auberge perd ses plats hors saison ; un plat du pays prend leur place et leur prix. Le lexique est dans `src/i18n/platsDuPaysFr.ts`. Une nuit, un service ou un prix réécrit à la main ne bougent jamais.
- **L'étal** d'un marché ou d'une herboristerie (reconnu à l'infobox ou au nom du lieu) vend les denrées et les herbes du pays par portion, sous leur nom. Hors saison, une herbe se vend séchée, plus cher. Le marché ferme la nuit (de 20 h à 6 h) et ne vend pas d'herbe toxique.
- **Un seul facteur de prix** (V4-85) : le plus fort de la réserve et du marché de la ville, jamais les deux multipliés. À « rien », l'offre disparaît. Une réserve maigre se dit au moment de l'achat.
- **L'achat** : une portion entre dans le sac avec son poids et rejoint la même espèce déjà cueillie, reconnue.
- **La même carte** sur la page du wiki, sur le lien de partage et en jeu : la page prend le jour et la graine de la partie la plus récente du monde.
- **L'écran** : esquisse A, prise d'office ; une phrase, « du pays », la mesure, et la case « Suivre la saison et le pays ».

**Choix maison.** Les prix de base des portions et des poignées ne sont pas dans le SRD. Sans carte du monde, le pays est celui de la ville de la scène ou du bloc « Ville » le plus proche.

**Laissé à d'autres.** Les noms propres au monde sur les plats et les étals (V4-37) ; se servir des herbes achetées (V4-77 : elles portent `wild.species`).

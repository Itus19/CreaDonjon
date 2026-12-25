# ☑ V4-86 — Acheter ici, vendre là-bas : vivre du commerce · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand les prix diffèrent d'une ville à l'autre, la personne qui joue doit pouvoir en tirer parti. Une fois le ticket fait, elle apprend où une denrée manque, l'achète où elle abonde, la transporte et la revend.

**À faire.**
- Le prix de vente d'un objet suit l'abondance du lieu (`src/core/rules/trade.ts`) : on vend cher ce qui manque, mal ce qui abonde.
- Des denrées en gros à acheter chez les marchands (un sac de sel, un ballot de laine), avec leur poids ; la charge et la monture comptent (ADR 0139).
- Les rumeurs de prix : un marchand, une auberge ou la rue disent où une denrée manque ; l'information est vraie à la date où elle est partie (V4-46 fera voyager les nouvelles).
- Le wiki de la partie garde ce que le personnage sait des prix, lieu par lieu, avec la date.
- Le marchandage reste un jet arbitré par le moteur.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Acheter du sel sur la côte et le revendre en montagne laisse un gain, route payée (test sur un monde écrit à la main).
- [x] Vendre dix fois la même denrée au même endroit fait baisser son prix de vente (test).
- [x] Une rumeur de prix nomme une ville et une denrée qui manquait bien à sa date (test).

**Dépend de.** V4-85.

**Ce qui a été fait.** 25 décembre 2026 (écran A choisi par l'auteur : « Le comptoir, depuis la barre ») :
- **Vingt lots en gros** (`src/core/economie/negoce.ts`) : sel, blé, laine, fer, épices, soie… avec poids et prix de base, ceux du SRD quand il en donne un. Au prix d'ici, à un marché de jour ou auprès d'une personne qui fait commerce, dans une ville de la carte. « J'achète trois sacs de sel » se comprend, quantité comprise.
- **La revente** suit le lieu : un lot à 80 % du prix d'ici, un objet ordinaire à 50 % au cours de sa famille. Chaque vente récente au même endroit fait baisser la suivante ; le marché oublie une vente par jour.
- **La charge** : les lots pèsent, les bêtes et véhicules portent leur part, et un personnage trop chargé ne prend pas la route.
- **Le marchandage** : un jet de Persuasion ou d'Intimidation, DD 15, un essai par jour et par lieu. Il ne permet jamais de gagner en achetant et revendant sur place.
- **Les rumeurs de prix** : en arrivant dans une auberge, une taverne ou un marché, ou en demandant. Elles sont vraies au jour où elles sont parties.
- **Le wiki de la partie** : un bloc « Cours connus » sur la page de chaque ville (`known_prices`, sans migration), avec le prix, la date et la façon de l'avoir appris. Une partie neuve ne l'emporte pas.
- **L'écran** : la pastille « Denrées » au-dessus de la barre du solo ouvre le comptoir : ce qui se vend, ce qui manque, ce qu'on peut revendre, ce qu'on sait d'ailleurs, la charge. Toucher une ligne écrit la phrase.
- **Le récit** ne reçoit que les lots dont le prix sort de l'ordinaire, huit au plus.
- Décision : [ADR 0186](../../adr/0186-le-negoce-souvenirs-dates-et-ventes-recentes.md).

**À savoir**
- Le SRD ne donne pas de prix pour les fruits secs, la viande, le poisson, la bière, le vin réputé, les planches, la laine, les fourrures, la verrerie, les herbes, l'encens, la teinture et l'ivoire : leurs prix sont des prix maison.
- Une personne ne raconte encore que ce qu'elle sait d'ici : V4-46 fera voyager les nouvelles.

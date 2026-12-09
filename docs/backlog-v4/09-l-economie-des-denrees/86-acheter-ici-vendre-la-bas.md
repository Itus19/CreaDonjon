# ☐ V4-86 — Acheter ici, vendre là-bas : vivre du commerce · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Acheter du sel sur la côte et le revendre en montagne laisse un gain, route payée (test sur un monde écrit à la main).
- [ ] Vendre dix fois la même denrée au même endroit fait baisser son prix de vente (test).
- [ ] Une rumeur de prix nomme une ville et une denrée qui manquait bien à sa date (test).

**Dépend de.** V4-85.

**Ce qui a été fait** (à remplir à la clôture).

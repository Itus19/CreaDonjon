# ☑ V5-74 — Descendre ses parties solo sur la machine · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les parties commencées en ligne y sont encore. Une fois le ticket fait, chacune se descend sur la machine par le fichier de sauvegarde existant (V3.2-236 à 240).

**À faire.**
- Un geste par partie dans la liste du solo, et « toutes » ; les images suivent.
- La partie en ligne reste là, marquée comme descendue ; les versions divergentes relèvent de V5-5.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une partie longue descendue rejoue son dernier tour à l'identique.
- [x] Une descente interrompue ne laisse pas de partie à moitié écrite.

**Dépend de.** V5-72, V5-73.

**Ce qui a été fait** (2 janvier 2027, ADR 0240, sans migration ; codé par Opus, dans le fil de V5-72 et V5-73).
- **Les gestes.** Dans l'app installée, côté table : « Descendre sur cette machine » dans l'onglet « Sauvegarde » d'une partie, et « Tout descendre sur cette machine » au-dessus de la liste du solo dès deux parties. Un écran montre où ça en est, puis le résultat de chaque partie.
- **Ce qui part.** Les règles personnelles (V5-73), la partie entière par la sauvegarde existante, puis ses images.
- **Ce qui ne s'écrase pas.** Une partie plus avancée sur la machine, ou deux versions qui ont divergé : rien ne change, l'écran dit quoi faire.
- **En ligne**, la partie reste jouable et porte la date de sa descente. « Jouer en solo en ligne » n'est plus proposé depuis l'app installée.
- **Essayé** avec deux vraies bases et l'app construite : une partie de 21 tours (959 lignes) descendue en moins de deux secondes, la même ligne pour ligne, hors la date de modification de la partie en ligne ; son dernier tour annulé puis rejoué des deux côtés donne la même scène (lieu, heure, météo, personnes et humeurs). Les tournures et les menus gestes varient d'un rejeu à l'autre, comme sans descente. Coupée avant les images : la partie est entière ici, et recommencer n'apporte que les images.
- **Pas essayé** : une partie de centaines de tours, et les vraies parties de l'auteur (sa base en ligne ne sert pas aux essais).

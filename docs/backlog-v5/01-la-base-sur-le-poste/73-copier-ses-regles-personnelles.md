# ☑ V5-73 — Copier ses règles personnelles depuis la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les règles personnelles ne sont que dans la base en ligne, jamais dans Git. Une fois le ticket fait, la personne les copie sur sa machine d'un geste, et peut recommencer pour les rafraîchir.

**À faire.**
- Lecture en ligne avec la session de la personne, à travers la RLS ; écriture dans la base du poste. Sens unique.
- Les mêmes identifiants des deux côtés, pour qu'une partie descendue retrouve ses fiches.
- Dire ce que la copie consomme (`docs/QUOTAS.md`) ; ne relire que ce qui a changé.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une partie solo avec les règles de l'auteur se joue hors ligne.
- [x] Une règle que la personne ne peut pas lire en ligne n'arrive pas sur sa machine (test).

**Dépend de.** V5-72.

**Ce qui a été fait** (2 janvier 2027, ADR 0239, sans migration).
- **Le geste.** Côté machine, Compte › « Mes règles de la table » : « Copier depuis la table », puis « Reprendre ce qui a changé ». L'écran « Nouvelle partie » y mène tant qu'aucune règle n'est là.
- **Ce qui part.** Les rulesets créés par la personne, leurs fiches, blocs, renvois, traductions et surcharges, avec les mêmes identifiants. Pas ceux d'une autre personne, même lisibles ; une variante bâtie dessus est écartée, et l'écran le dit.
- **Ce qui se relit.** Seulement ce qui a changé en ligne depuis la dernière copie, d'après un registre d'empreintes. Une règle retouchée ou née sur la machine reste, sauf si la même a changé en ligne.
- **Corrigé au passage.** `listOverrideDigests` s'arrêtait à mille règles : la « mise à jour disponible » d'une copie (ADR 0106) ignorait les suivantes.
- **Essayé** avec deux vraies bases et l'app construite : 1 250 règles et deux fiches copiées en moins d'une seconde, quatre changements repris, rien de l'autre compte ; puis, table coupée, un monde neuf avec ces règles, un personnage et cinq gestes.
- **Pas essayé** : les vraies règles de l'auteur (sa base en ligne ne sert pas aux essais).

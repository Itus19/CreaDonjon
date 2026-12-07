# ☐ V3.2-198 — La frise filtrée par genre, et la carte à une date · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Avec une histoire riche, la frise du MJ devient longue ; et rien ne montre comment les frontières ont bougé.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Filtre de la frise par genre (guerres, catastrophes, migrations, économie, politique, climat).
- Un curseur « la carte à une date » pour le MJ : frontières d'une année passée d'après les maîtres successifs, ruines et royaumes disparus.
- **Esquisses d'abord**, choix de l'auteur avant de coder.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §7.4. **Esquisses d'abord**, pour le filtre comme pour le curseur.

- **Le filtre** lit la famille de chaque entrée (les sept familles de §12.10), portée par l'entrée elle-même depuis V3.2-193 ; il ne devine rien d'après le titre. Filtrage côté client sur des entrées déjà autorisées : il ne sert jamais à cacher (règle 6).
- **La carte à une date** repose sur deux fonctions pures du noyau, sur le résumé compact : `maitreEn(ville, année)` et `etatDuMondeEn(année)` (villes vivantes, ruines, États vivants et leurs capitales). Aucune simulation n'est relancée pour dessiner.
- **Le dessin** : la carte ne connaît que les frontières du présent. Pour une année passée, on colorie les **villes** (et leur cellule) par leur maître de l'époque, sans redessiner de frontières exactes : dire dans l'esquisse que c'est une approximation voulue. Les ruines vivantes à cette date s'affichent comme des villes ; les villes pas encore fondées disparaissent.
- **Réservé au MJ** : le curseur et ses données ne sont envoyés qu'au MJ (règle 5) ; la personne qui joue ne reçoit pas le résumé.
- **Coût** : aucune requête de plus, le résumé est déjà chargé avec le monde ; le dire dans `docs/QUOTAS.md`.

*Tests.* `maitreEn` avant la fondation (personne), entre deux prises, après la dernière ; `etatDuMondeEn(présent)` égale la carte.

**Sous-tâches Haiku** : Planches du catalogue.

**Critères d'acceptation**
- [ ] Le filtre ne garde que le genre choisi (à l'écran, test du composant).
- [ ] La carte à une date montre les frontières de cette année (à l'écran).

**Dépend de.** V3.2-193.

**Ce qui a été fait** (à remplir à la clôture).

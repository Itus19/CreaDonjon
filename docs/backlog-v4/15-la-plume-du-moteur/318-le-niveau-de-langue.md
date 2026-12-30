# ☑ V4-318 — Le niveau de langue : chacun parle selon son rang, et selon la personne à qui il parle · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §9 bis · ADR 0198.

**Objectif.** Demande de l'auteur (30 décembre) : un langage soutenu ou familier selon la classe sociale. Aujourd'hui une réplique suit la manière de parler de la personne (hésitant, bavard, posé, bref, familier), lue sur un texte libre, et rien ne tient compte du rang. Une fois le ticket fait, le niveau de langue d'une réplique se déduit de la classe de la personne, de son métier et de son instruction, et l'adresse (tutoyer, vouvoyer, donner du « messire ») de l'écart de rang avec le personnage et de l'attitude.

**À faire.**
- `src/core/plume/niveauDeLangue.ts`, pur, tests d'abord. Quatre niveaux : `populaire`, `courant`, `soigne`, `soutenu`. Le niveau se déduit, sans rien stocker (règle 16), de la classe de la personne (`societeEnVille.ts`, V4-39), haussé d'un cran par un métier de lettres ou de culte, baissé d'un cran sous le coup de la colère ou de l'ivresse quand le moteur les porte.
- **L'adresse** est une seconde déduction : rang de qui parle contre rang connu du personnage, plus l'attitude ressentie. Elle donne le pronom (tu, vous), le titre (« messire », « l'ami », « toi là ») et la déférence. Une personne peut vouvoyer avec mépris ou tutoyer avec chaleur : l'attitude choisit la tournure, le rang choisit le pronom.
- Le rang du personnage est celui que la personne **lui prête** : d'après ce qu'elle voit (tenue, armes, V4-31) et ce qu'elle sait de lui (réputation, charge tenue, V4-292), jamais d'après sa fiche. Un noble en haillons se fait tutoyer.
- Le niveau est une **condition de tournure** (V4-304) pour les répliques, et un rang dans le lexique : « bouffer », « manger », « se restaurer », « souper ». Il se croise avec la manière de parler existante (un bavard populaire, un bref soutenu).
- Les marques du niveau `populaire` (négation sans « ne », « y a », élisions) passent par les filtres de V4-309 et suivent sa limite de lisibilité.
- Les usages d'un peuple peuvent déplacer la règle (un peuple qui tutoie tout le monde, un autre où l'on ne nomme pas ses supérieurs) : lire les mœurs (V4-35) et les coutumes (V4-269) quand elles le disent, sans en inventer.
- Le récit lui-même ne change pas de niveau avec la personne : il garde le registre de la partie (V4-308).

**Sous-tâches Haiku** : compter les tournures de réplique par niveau et par manière.

**Critères d'acceptation**
- [x] La même réponse donnée par une personne de la classe la plus basse et par une de la plus haute ne se lit pas pareil, avec les mêmes faits (test).
- [x] Une personne de haut rang tutoie un personnage qu'elle prend pour un vagabond, et vouvoie le même une fois sa charge connue (test).
- [x] Le niveau et l'adresse se recalculent : rien de nouveau n'est stocké (test).
- [x] Chaque sorte de réplique a au moins une tournure par niveau, ou retombe sur `courant` sans trou.

**Dépend de.** V4-304 ; V4-309 pour les marques écrites ; V4-39 (fait). V4-292 et V4-269 l'enrichissent quand ils existent.

**Ce qui a été fait** (30 décembre 2026, aucune migration).
- **Le noyau** : `src/core/plume/niveauDeLangue.ts` (pur). Le niveau vient de la classe, du métier et de la colère ; l'adresse, de l'écart entre le rang de qui parle et celui qu'elle prête au personnage, croisé avec l'attitude montrée.
- **Le rang prêté** : le train de vie vécu (il se lit à la mise), les vêtements fins ou une armure de prix portés à la vue de tous, un surnom qui honore le personnage dans cette ville. Ni sa fiche, ni sa bourse.
- **Les mots** : `src/i18n/plume/niveauxFr.ts`, 140 lots et 548 tournures (Fable). Par niveau, 96 tournures de réplique, plus 64 croisements soutenu (bref, bavard), 64 croisements populaire (bavard, hésitant) et 36 mots d'attitude. Un test vérifie que jamais « tu » et « vous » ne se mêlent, et qu'aucune sorte, manière, niveau ou pronom n'est sans tournure.
- **Les marques populaires** : « ne » tombe, « il y a » devient « y a », « tu as » devient « t'as », dans la même limite d'un mot sur trois que l'accent et la voix ; rien au réglage « non ».
- **Les mœurs** : une ville très attachée à la liberté ne baisse les yeux devant personne ; une ville où l'autorité prime ne se tutoie pas sans se connaître.
- **Les titres** suivent les pronoms du personnage (« messire », « madame ») ; sans pronom connu, « Votre Grâce » et « camarade », qui vont à tout le monde.
- **Le coût** : par réplique, une lecture de deux blocs du personnage et, dans une ville, une lecture de ses surnoms.
- **Reste** : la charge du personnage attend V4-292 (le calcul la reçoit déjà) ; l'ivresse n'a pas d'état dans le moteur ; le rang dans le lexique (« manger », « souper ») attend V4-305 ; l'étiquette d'une société (`rank`, `decorum`) attend V4-269.

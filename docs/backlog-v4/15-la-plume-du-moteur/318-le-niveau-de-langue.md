# ☐ V4-318 — Le niveau de langue : chacun parle selon son rang, et selon la personne à qui il parle · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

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
- [ ] La même réponse donnée par une personne de la classe la plus basse et par une de la plus haute ne se lit pas pareil, avec les mêmes faits (test).
- [ ] Une personne de haut rang tutoie un personnage qu'elle prend pour un vagabond, et vouvoie le même une fois sa charge connue (test).
- [ ] Le niveau et l'adresse se recalculent : rien de nouveau n'est stocké (test).
- [ ] Chaque sorte de réplique a au moins une tournure par niveau, ou retombe sur `courant` sans trou.

**Dépend de.** V4-304 ; V4-309 pour les marques écrites ; V4-39 (fait). V4-292 et V4-269 l'enrichissent quand ils existent.

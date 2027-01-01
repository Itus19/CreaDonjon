# ☑ V5-38 — Les recettes naissent de l'histoire du monde · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Demande de l'auteur du 31 décembre : plus l'histoire simulée est longue et la magie présente, plus il y a de sorts connus (§8.1). Une fois le ticket fait, le monde du premier jour a ses recettes, ses écoles et ses sorts perdus.

**À faire.**
- Une recette est un savoir de la couche de V4-344 : elle naît dans une ville magique, passe par les porteurs, se perd, dort dans une ruine.
- Les sorts du ruleset servent de catalogue ; les simples d'abord ; le nom de qui l'a trouvée, dans la langue du peuple.
- Mesure au banc de cohérence, sur dix graines, à 100, 500 et 2 500 ans ; tenir le budget de temps de l'histoire (V4-233).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] À graine fixe, 2 500 ans donnent plus de recettes connues et plus de recettes perdues que 500 ans (test, chiffres écrits). Au monde d'essai : 21 connus et 0 perdu à 500 ans, 317 et 97 à 2 500 ans.
- [x] Au cran `aucune`, aucune recette ne naît (test).
- [x] Le pas de la couche ne monte pas de plus de 5 %. Il ne bouge pas : les recettes ont leur propre couche, environ 150 à 200 ms sur les 9 s de 2 500 ans (moins de 2,5 %).

**Dépend de.** V5-32, V5-37, V4-344.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- **La couche `recettes`** (`sim/recettes.ts`, ADR 0229), tous les dix ans, à part des traces : le monde porte le catalogue du jeu de règles (`world.sorts`), une ville trouve, apprend de ses voisines, oublie ; une ruine garde trois sorts. Sans catalogue, l'histoire est la même à l'octet près (test). Règles et mesures sur dix graines : `specs/regles-sans-classes.md` §8.1.
- **Qui l'a trouvé** : un nom dans la langue de son peuple, l'année et la ville, sur la page de la ville (bloc du MJ).
- **En jeu** : quelqu'un d'ici enseigne les sorts de sa ville au prix d'une leçon, sauf au ban ; la carte « Ton savoir » les propose ; un mage du lieu en sait autant que son niveau (il manquait depuis V5-47) ; le livre d'une ruine porte d'abord un sort perdu, qui s'étudie comme un parchemin.
- **2 500 ans** : l'histoire se calcule sur 2 000 ans au plus à la création ; les 500 suivants passent par la suite du jeu, comme une longue absence.
- **Limites.** Un monde déjà créé n'a pas de catalogue et ne change pas. Les sorts d'une fiche retouchée bloc par bloc gardent le coût de leur fiche de base. Une trouvaille n'est pas un événement de la frise.

**Joué dans une vraie partie** (1er janvier 2027, base locale, Anteau à 500 et 1 500 ans, les vraies règles sans classes, sans migration). Une personne née dans une école de magie apprend un sort auprès d'un maître, fait lire un grimoire de ruine par un scribe, l'étudie et le lance. Ce que l'essai a corrigé :
- **Une partie neuve perdait le contenu d'une partie de ses fiches** (plus de cent sur 269 au premier essai) : copier un jeu de règles écrit toutes ses lignes à la même date, et un bloc lu avant sa fiche était ignoré. La fiche passe toujours devant (`sortOverrideRows`). Le mal touchait toute variante copiée, pas seulement ces règles.
- **Dans la rue, aucun maître** : la scène n'y porte pas la ville, et toute partie commence là. L'entraînement et la carte « Ton savoir » la trouvent quand même ; V5-65 l'a fait pour tous les services de la ville.
- **« Je demande à un maître de m'enseigner… »** se comprend, sans compter les journées ; « je fais lire mon livre par un scribe » aussi.
- **S'entraîner à la nage** ne lance plus un jet d'Athlétisme en plus.
- **Qui a canalisé avant la partie naît avec des sorts** : autant que son niveau, de sa ville natale ou de ce qu'on enseigne ailleurs, comme les mages du lieu. Un compagnon qui reprend garde les siens.
- **Les sorts perdus se retrouvent** : à 1 500 ans, 141 perdus et aucun livre n'en portait. Un lieu sur quatre qui peut garder un livre (temple, tombeau, lazaret, forteresse, ville morte) tient maintenant un sort oublié, trouvé avant lui : 25 lieux sur 202.
- **Sans avoir jamais canalisé**, le refus le dit, au lieu de promettre que le repos rendra des points.

# ☑ V4-133 — La Faveur épique jouée et comptée au relevé, pour toutes les classes · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le relevé (`docs/couverture-srd.md`) laisse « Faveur épique » (niveau 19) non évaluée dans chaque classe rendue jouable : guerrier, roublard, magicien, barbare (23 / 24 après V4-130). L'aptitude n'a qu'un bloc de choix (`choices-2024.json`, catégorie `epic-boon`), que le relevé ne compte pas comme mécanique ; et le choix d'un don de Faveur épique n'est vérifié jouable nulle part.

**À faire.**
- **Lire d'abord** : `src/core/rules/coverage.ts` (`coverageOf`, `MECHANICAL_BLOCK_TYPES`), les dons de catégorie `epic-boon` du SRD et leur couverture.
- Décider, avec un test du noyau, qu'une aptitude dont le seul bloc est un choix est jouable quand **chaque option offerte** l'est (le don choisi porte la mécanique), et partielle sinon ; l'appliquer à la Faveur épique des douze classes.
- Rendre jouables les dons de Faveur épique du SRD qui ne le sont pas encore, ou les nommer chacun en ticket.

**Critères d'acceptation**
- [x] Le relevé régénéré donne la Faveur épique jouable (ou partielle, avec ses manques nommés) pour le guerrier, le roublard, le magicien et le barbare.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (fiches de dons), V4-130.

## Ce qui a été fait

- **Règle du relevé** (`coverageReport.ts`, `seulementUnChoixDeDon`) : une aptitude dont le seul bloc mécanique est un choix de don d'une catégorie vaut ce que valent les dons offerts : jouable s'ils le sont tous, partielle sinon, ses manques nommés par don (« Faveur de X : … ») sans les recompter au total par brique.
- **Défaut trouvé** : l'import fusionne les aptitudes de même nom et même texte (`dedupeFeatures`) ; la Faveur épique de huit classes vivait sous `epic-boon`, `epic-boon-2`, `epic-boon-3`, et son choix, écrit sous `barbarian-epic-boon` ou `wizard-epic-boon`, ne s'y attachait pas : un barbare ou un magicien de niveau 19 n'avait aucun don à choisir. L'import cherche désormais les choix sous les clés d'origine du groupe ; les huit classes manquantes ont leur choix dans `choices-2024.json`.
- **Dons choisis qui jouent** (`choices.ts`, `fetchFeatCatalog`) : un don pris par un choix (Faveur épique, Polyvalent, don de niveau) qui porte une activation ou des ressources figure aussi sous sa propre clé sur la fiche, pour que ses réactions et ressources se jouent (Faveur du destin, et la Chance au passage).
- **Faveur de prouesse martiale** : réaction sans coût sur sa propre attaque ratée, opération nouvelle `force_hit` (l'attaque touche, sans critique), au solo et à la table ; éditeur de briques compris.
- **Faveur du destin** : deux réactions (bonus ou malus de 2d4) sur un Test d20 à 18 m, une utilisation partagée rendue au repos court ou long et, d'office, à l'Initiative.
- **Faveur de Vision lucide** : modificateur de sens `sense.truesight` 18 m.
- **Faveur d'attaque irrésistible** (`faveursEpiques.ts`) : Résistance aux dégâts contondants, perforants et tranchants ignorée (`ignore_resistance` sur `deal_damage`, `adjustDamage`), Frappe écrasante sur un 20 au dé (valeur de la caractéristique choisie ; le 20 voyage dans le jeton de dégâts signé, un critique sur 19 ou forcé par un état n'en est pas un), au solo et à la table.
- **Faveur de l'esprit nocturne** (complétée à la demande de l'auteur) : Forme ombreuse, Résistance à tous les dégâts hormis psychiques et radiants dans la Lumière faible ou les Ténèbres (situation `in_shadow`, défense en situation lue avec la lumière à la place du personnage sur le plan, ambiante et sources des PJ, quand les dégâts s'appliquent, `defensesEnSituation`, `lumiereEnPlace`) ; Fusion avec l'ombre, action Bonus qui pose l'état Invisible, refusée en pleine lumière (lumière à sa place, sinon du combat, sinon de la scène) ; l'Invisible prend fin seul quand le personnage attaque, lance un sort, entreprend une action, une action Bonus ou joue sa Réaction (`ends_on` attack_hit, attack_miss, spell_cast, et l'événement nouveau `action_taken`, ADR 0161, émis par le compte du tour : `finirApresUneAction`, au solo et à la table ; l'action Bonus qui le pose ne le fait pas tomber).
- **Faveur de déplacement dimensionnel** (complétée) : Entrechats dimensionnels, sans action, une fois par tour, seulement aussitôt après l'action Attaque ou Magie de ce tour (usages datés `attaque:premiere`, `action:magie` ; un sort lancé à la table date la Magie pour qui porte la faveur ; permis hors combat) : une vraie téléportation de 9 m au plus vers un espace libre que le personnage voit (brique C12, effet `teleport`, part de V4-113). À la table, le point se touche sur le plan, la portée en cercle pointillé (esquisse A) ; le serveur vérifie portée, espace libre et vue (lumière et sens au point), puis écrit la place sans mouvement ni attaque d'opportunité. En solo, « je me téléporte près d'Ysolde » ou « loin d'eux » : le moteur choisit la place, sans plan les zones changent ; les murs et meubles du plan de la pièce coupent la vue, au choix du moteur comme au point touché (`vuDansLaPiece`).
- **Faveur de mémoire magique** : 1d4 du serveur à chaque emplacement du 1er au 4e niveau dépensé (`castSpell`, sorts joués par activation, Contresort du personnage) ; égal au niveau, l'emplacement reste.

## Limites

- Visée infaillible : « jusqu'au début de votre tour suivant » est compté une fois par round.
- Esprit nocturne : une réaction automatique sans fenêtre de jet (Sauvagerie martiale) ne fait pas tomber l'Invisible (ADR 0161). Hors combat en solo, la lumière est celle de la scène. En solo, les dégâts des PNJ n'ont pas encore de type, la Résistance n'y joue donc pas (limite antérieure).
- Déplacement dimensionnel : le plan d'un combat à la table n'a pas de murs (c'est une surface libre) ; la vue au point y lit la lumière et les sens. Un sort lancé à la table ne paie toujours pas l'action Magie au compte du tour (antérieur) : il la date seulement pour qui porte la faveur.

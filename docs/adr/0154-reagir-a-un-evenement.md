# 0154 — Réagir à un événement hors jet, tomber à 0 PV, recharger à l'Initiative

**Statut** : proposée (V4-109, 9 décembre 2026)

## Contexte

Une réaction ne s'ouvrait que sur un jet (`trigger: roll`) ou après son propre sort (`trigger: spell_cast`). Contresort, Représailles, Acharnement, la Robustesse de mort-vivant, Bénédiction du ténébreux et Rage persistante ne pouvaient pas s'écrire (briques A8, A10, A13 de `docs/briques-de-regles.md`).

## Options

1. Un champ propre à chaque règle (« contresort », « acharnement »).
2. Un troisième déclencheur d'activation, fermé, et une courte liste d'opérations fermées que le moteur sait exécuter.

## Décision

Option 2, dans le vocabulaire commun (ADR 0152) :

- `zEventTrigger` : `{ on: "event", event, subject, range?, automatic? }`, événements `spell_cast`, `leaves_reach`, `enters_reach`, `attacked`, `damaged`, `drops_to_zero`, `initiative`. Les trois derniers ne visent que soi.
- `event_operations` sur l'activation : `cancel` (avec sauvegarde, annule l'action qui déclenche), `stay_at_1` (payé par une ressource ou une sauvegarde, sauf types de dégâts ou critique), `weapon_attack`. Chaque opération dit les événements qu'elle accepte.
- `TRIGGER_EVENTS` gagne `drops_to_zero` et `reduces_to_zero` (22 événements) ; `restore_resource` gagne `up_to` (« jusqu'à N ») ; `RULE_RECHARGES` gagne `initiative`, qui recharge aussi à tout repos.
- **La chute est décidée une seule fois**, côté serveur, avant d'appliquer les dégâts : soit au coup du PNJ (l'effet `deal_damage` porte `at_zero`), soit dans `applyResolvedEffects` par une passe à blanc qui ne charge les règles que des acteurs qui tomberaient à 0. Les dés de la sauvegarde viennent du serveur (règle 8).
- **Symétrie PNJ** : un PNJ dont l'incantation porte Contresort contre un sort de niveau 1 ou plus, à composantes, à 18 m ou moins, s'il a sa réaction et un usage. La Robustesse de mort-vivant se lit dans les traits du bloc de stats (anglais et français).
- Interface : l'offre au personnage reprend la forme de l'attaque d'opportunité (esquisse A choisie par l'auteur : deux boutons sur une ligne du fil en solo ; l'offre sous la ligne de celui qui réagit à la table). À la table, le sort d'un personnage qu'un monstre peut contrer attend la réponse du MJ (choix de l'auteur du 10 décembre) : la demande d'origine est gardée sur la ligne du lanceur, revalidée par son schéma à la reprise.

## Conséquences

- Une règle maison s'écrit avec ces briques sans code. Une nouvelle opération demande un ADR.
- Limites connues : annuler un tour ne rend pas l'usage d'Acharnement ; les dégâts d'un PNJ en solo ne portent ni type ni critique, donc « sauf radiant » ne se vérifie qu'à la table.

# 0190 — L'option au jet : une règle dit elle-même ce qu'elle propose de cocher

**Date :** 2026-12-27
**Statut :** acceptée (V4-211, brique A14 ; voie demandée par l'auteur). Applique l'ADR 0179 (sept formes) et l'ADR 0059 (généraliser au troisième cas).

## Contexte

Quatre crochets d'interface portaient chacun une classe (barbare, moine, rôdeur, ensorceleur) et savaient, en dur, quelles pastilles montrer dans l'outil de dés. Une cinquième classe ou une règle maison demandait du code. Aucune brique ne disait à quel jet une règle propose quelque chose, ni ce que cocher demande au moteur.

## Options

- **A.** Garder une table « aptitude vers pastille » dans le code, commune aux classes. Les noms de règles restent en dur, une règle maison n'a toujours rien.
- **B.** Un bloc typé sur la fiche de la règle, qui cite soit un geste que le moteur connaît, soit une activation de la même fiche (retenu).
- **C.** Réécrire Témérité, Métamagie et les autres en briques génériques. Leur mécanique tient à l'ordre exact du jet ; ce serait un nouveau moteur de jets pour les mêmes règles.

## Décision

1. Le bloc `roll_options` (`src/core/schemas/rule-blocks/rollOptions.ts`) liste des options : les jets où chacune se propose, son libellé, son détail, et ce qu'elle demande.
2. Ce qu'elle demande est **une liste fermée de gestes** du moteur (`ROLL_GESTURES`, avec les jets où chacun a un sens) ou **une activation de la même fiche**. Jamais une formule ni un effet écrit dans l'option.
3. Une condition se dit en donnée : `if_option` (une réponse aux choix de la fiche), `after` (un geste pris à l'attaque), `spell` (niveaux, écoles, sorts), `other_creature_m`.
4. Le serveur relit la fiche et vérifie tout. Une option cochée qui joue une activation passe par `activateFeature` : coût, limites et cible y sont déjà contrôlés. Un refus se dit dans les faits, et le jet part quand même.
5. Un geste du moteur reste vérifié sur l'aptitude officielle. Une règle maison qui le cite montre la pastille, mais ne donne pas l'aptitude ; l'éditeur le dit, et propose plutôt une activation de la fiche.

## Conséquences

- Aucun nom de classe dans les pastilles de l'interface. Une classe du Manuel ou une règle maison reçoit les siennes en saisissant sa fiche.
- Aucune migration, mais un réimport (`Features`, `Spells`) après chaque déploiement qui change `data/srd/roll-options-2024.json` : sans lui, les pastilles des classes n'apparaissent pas.
- Une option qui joue une zone ou un point ne se coche pas au jet : elle renvoie à l'onglet Actions, où le plan la pose.
- Un geste nouveau demande une ligne dans `ROLL_GESTURES`, sa pastille et sa vérification au serveur.

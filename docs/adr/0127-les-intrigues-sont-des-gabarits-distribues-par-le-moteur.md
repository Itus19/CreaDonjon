# 0127 — Les intrigues sont des gabarits distribués par le moteur

**Date :** 2026-11-28
**Statut :** proposée (V3.2-107). Direction acceptée par l'auteur le 28 novembre (fil « Concevoir le générateur d'intrigues ») ; le stockage (décision 5) attend sa relecture.

## Contexte

Les quêtes du solo naissent seulement quand l'IA en invente une (V3.2-94) : rien ne les relie à la chronique ni aux PNJ. L'auteur veut des intrigues qui donnent des quêtes, avec de la profondeur, et deux réglages (densité, destinée). `specs/vie-du-monde.md` §6.1 réservait la place d'intrigues à étapes sans les concevoir.

## Options envisagées

- **A. Un conteur à la RimWorld** : des incidents tirés d'un catalogue selon une courbe de tension. Simple, mais sans mémoire ni lien entre incidents.
- **B. Des gabarits à étapes, distribués parmi les vrais PNJ** (Crusader Kings pour l'avancement, Wildermyth pour le casting). Cohérent et vérifiable ; il faut écrire les gabarits.
- **C. Le tamisage de la simulation** (Felt, Winnow) : chercher des histoires dans les faits simulés. Le plus organique, mais suppose une chronique riche qui n'existe pas encore.

## Décision

1. **B**, avec le dosage de A comme réglage de densité, et C plus tard comme source de conditions de casting (V3.2-115).
2. Les gabarits, la distribution et l'avancement sont du **noyau pur** (`src/core/intrigues/`), à graine fixe.
3. Les conditions et les effets sont des **listes fermées** lues par du code (règle 7).
4. Le bloc `personality` gagne un **motif** fermé (`motive`, facultatif, sans changement de version) ; les aspirations restent en texte libre pour le récit.
5. **Stockage** : une intrigue née devient une entité du wiki réservée au MJ, avec un bloc `intrigue` ; rien n'est stocké pour une intrigue qui n'est pas née. Les gabarits vivent dans le code, comme les archétypes de vie.
6. L'IA **habille** une intrigue (nom, phrase, libellés des indices) et la **raconte** ; elle ne décide ni qu'elle existe, ni qu'elle avance.

## Conséquences

- Aucune migration pour V3.2-108 et 110. Le bloc `intrigue` (V3.2-109) s'enregistre comme les autres blocs ; s'il faut une colonne ou une table pour retrouver vite les intrigues actives d'une ville, ce sera une migration à part.
- Sans le régime d'une ville (V3.2-33), un agrégat absent vaut 0 : les gabarits qui exigent une crise ne germent pas encore.
- La qualité dépend de la banque de gabarits ; une vingtaine pour commencer.

# 0239 — Ses règles se copient de la table vers la machine, en sens unique, d'après un registre

**Date :** 2027-01-02
**Statut :** acceptée (V5-73). Suit les ADR 0106 et 0238.

## Contexte

Les règles personnelles ne vivent que dans la base en ligne, jamais dans Git. Pour jouer hors ligne avec elles, il faut les copier sur la machine, avec les mêmes identifiants, et pouvoir recommencer sans tout relire. Aucune requête ne lit les deux bases (ADR 0238, I6).

## Options

- **Tout recopier à chaque fois** : simple, mais relit des mégaoctets en ligne, et efface ce qu'on a retouché sur la machine.
- **Comparer la table à la base de la machine** : ne dit pas qui a changé. Une règle retouchée ici et une règle changée en ligne se ressemblent ; une règle née ici passerait pour une règle retirée en ligne.
- **Comparer la table à ce qu'elle était à la dernière copie** : un registre garde l'empreinte en ligne de chaque règle.

## Décision

La dernière. Le registre (`copie-des-regles.json`, dans le dossier de l'app) ne contient que des empreintes. Une règle neuve ou changée en ligne remplace celle d'ici ; retirée en ligne, elle est retirée ; retouchée ici sans avoir bougé en ligne, ou née ici, elle reste. Le navigateur fait l'aller et retour (machine, table, machine) et l'adresse ne porte qu'un jeton à usage unique, trente secondes.

Seuls partent les rulesets **créés par la personne** et dont toute la chaîne est à elle jusqu'à une base officielle. Un ruleset qu'elle peut lire parce qu'elle joue dans le monde d'une autre personne ne se copie pas.

## Conséquences

- Sans migration. L'écriture passe par l'API de la base de la machine, sous la RLS : elle n'est pas d'un seul tenant. Coupée, elle se reprend ; un ruleset n'entre au registre qu'une fois entièrement posé.
- Registre perdu : la copie suivante reprend tout, et remplace alors les retouches faites ici.
- Un ruleset supprimé en ligne reste sur la machine : une partie peut s'en servir.
- Les traductions d'une fiche n'ont pas de date : elles se relisent toutes.

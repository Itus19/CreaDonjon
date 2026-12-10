# ADR 0156 — Le lignage est une fiche sous son espèce ; taille et vision dans le noir lues par le moteur

- Statut : proposée (V4-58, 10 décembre 2026)
- Contexte du ticket : `docs/backlog-v4/05-toutes-les-regles-jouables/58-des-fiches-d-especes-et-d-historiques-standard.md`

## Contexte

Un lignage avait deux formes contradictoires. Le SRD importe une fiche par lignage (`Subspecies` : Drow, Gnome des roches, Ancêtre draconique rouge…), que l'assistant de création proposait comme espèce ; mais choisir cette fiche faisait perdre les traits de l'espèce, car le moteur ne lisait que les traits de la fiche choisie. En parallèle, `choices-2024.json` reprenait les mêmes lignages comme options d'un choix sur un trait d'espèce (`elven-lineage.lineage`), avec leurs sorts. La taille d'un personnage était toujours Moyenne (`TAILLE_PJ_PAR_DEFAUT`) et aucun trait ne posait la vision dans le noir.

## Options

1. Une fiche de lignage sous l'espèce, qui ajoute ses traits à ceux de l'espèce.
2. Le lignage comme option d'un choix d'un trait d'espèce, sans fiche à lui.

## Décision

Option 1, retenue par l'auteur le 10 décembre.

- `species_traits` gagne `lineage_of` (un renvoi vers l'espèce). Le personnage qui choisit la fiche de lignage reçoit les traits de l'espèce puis les siens, et la taille et la vitesse de l'espèce quand le lignage n'en dit pas. L'import la remplit d'après le SRD (`species` ou `race`), l'import personnel d'après `lineage_of`.
- Les sorts d'un lignage passent par `granted_spells` (ADR 0155) sur la fiche de lignage, et prennent la caractéristique d'incantation choisie sur cette même fiche (`<lignage>.ability`, `ChoiceSource.grantedSpells`). Les options de lignage disparaissent des traits d'espèce.
- La taille est une cible de modificateur, `size` (un rang de `TAILLES`, Moyenne par défaut). L'espèce la pose ; avec deux tailles, elle ouvre un choix `<espèce>.size`. `zSpeciesSizeOption` gagne `size` (facultatif : sinon le libellé est lu). La lutte, la poussée et la traînée lisent la taille de la fiche.
- La vision dans le noir est un modificateur `sense.darkvision` en `min` (« au moins 18 m ») sur les traits qui la donnent : deux sources ne s'additionnent pas. La fiche de l'espèce la déduit des traits, sans la stocker.
- L'historique n'a qu'une forme lue, le bloc `background` ; `custom_table` ne sert plus qu'à un historique qui n'a pas ce bloc (SRD 2014).

## Conséquences

- Les personnages qui avaient choisi un lignage par le choix d'un trait se relisent dans la nouvelle forme (`convertirLignage`, appelé par `zCharacterBlockData`, sauvegardes en fichier comprises) ; `scripts/convertir-lignages-v4-58.ts --write` réécrit la base (2 personnages le 10 décembre). La clé d'une fiche ne change pas ; celle du choix de caractéristique, si.
- Après la fusion : réimporter `Species,Subspecies,Traits` du SRD, puis lancer le script de conversion.

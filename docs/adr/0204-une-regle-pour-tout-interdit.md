# 0204 — L'envers de la loi : une seule règle pour tout interdit

**Date :** 2026-12-30
**Statut :** proposée (V4-282). Prolonge les ADR 0199 et 0200.

## Contexte

Le moteur traite l'interdit par morceaux : le marché noir d'une denrée, les lieux du vice interdits, les façades d'une personne, la résistance cachée, la compagnie de l'ombre. Chacun a sa règle. Un culte proscrit, un peuple persécuté, une façon d'aimer réprimée, une personne en fuite n'en ont aucune.

## Options

- **Un module par interdit** : on continue par morceaux ; treize règles à tenir cohérentes.
- **Garder un « monde de l'ombre » par ville** (lieux, réseaux, effectifs) : une structure de plus dans l'instantané, à faire converger.
- **Une fonction déduite** (retenue) : `enversDe(ville, interdit)`, la même pour les treize genres, qui lit ce que les gens veulent, qui soutient l'interdit et le zèle de la garde.

## Décision

1. **Treize genres d'interdit**, fermés ; chacun se lit là où sa loi existe déjà. Aucune loi nouvelle.
2. **Le reste** d'un interdit se déduit : la demande (les valeurs, pas la loi) fois ce que la pression laisse ; la pression est le zèle pondéré par le soutien des groupes. Il mord fort dix ans, puis l'usage remonte.
3. **Cinq degrés de l'ombre**, du toléré au for intérieur, déduits de la pression ; ils disent le type de lieu et le DD.
4. **Ce qu'on est ne se réprime pas** : une foi, un peuple, une façon d'aimer, une opposition se taisent, ils ne disparaissent pas. Rien n'étant effacé, tout revient quand la pression tombe.
5. **Sept refuges**, déduits, sauf le village de fugitifs qui est une bande d'un genre de plus.
6. **La confiance** en quatre crans ; celle du personnage est gardée avec sa partie.
7. **Ce qui est caché n'est jamais envoyé** : visibilité du MJ jusqu'à la découverte (règles 5, 6 et 11).
8. **Les morceaux existants deviennent des cas de la règle** sans changer leur code en réglage `simple`. Aucune couche nouvelle ; réglage de monde `ombre`.

## Conséquences

- L'échelle de la contestation de l'ADR 0200 gagne une précision : sous une emprise haute, le degré montré est plafonné et saute à son vrai niveau quand l'emprise tombe.
- Les rafles, les règlements de comptes et les sorties au jour sont des événements des couches existantes.
- Le moteur ne crée pas de ville : un refuge devient un État par la porte des bandes, ou reste un repaire.
- Le code : V4-336 à V4-339.

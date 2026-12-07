# 0144 — Les inconnus de la scène

**Date :** 2026-12-07
**Statut :** acceptée (V3.2-268, choix de l'auteur le 7 décembre : « figurants et personnes du wiki », esquisse B)

## Contexte

Le fil parle de gens que le personnage ne connaît pas encore, mais l'onglet « Présents » les montrait sous leur vrai nom : un figurant tiré (V3-C2, V3.2-266) entrait comme « Corwen », une personne du wiki jamais croisée comme « Mabelle ». Seules les personnes que la ville fait vivre (V3.2-31, V3.2-45) avaient déjà un libellé sans nom et un vrai nom secret (ADR 0105). Le brouillard voulu par l'auteur (le wiki visible est ce que le personnage sait) s'arrêtait donc au nom.

## Options envisagées

- **Figurants seuls.** Les personnes du wiki gardent leur nom dès la première vue. Simple, mais le brouillard reste troué.
- **Figurants et personnes du wiki, par le « nom pour la table ».** Retenu. Le mécanisme existe (ADR 0105) : `entities.name` devient ce que voit la table, le vrai nom part dans `entity_true_names`, et la narration qui le dit le rend (`revelerNomsDits`, V3.2-45). Wiki, liens, recherche et contexte du modèle restent cohérents sans rien masquer à l'affichage (règle 5).
- Pour l'écran, trois esquisses ; l'auteur a choisi **B** : ce qu'on voit en titre (« La personne à la cicatrice »), une petite étiquette « inconnu·e », un « ? » dans le rond.

## Décision

1. **Une esquisse porte un titre et, à part, son vrai nom.** `SceneSketch.trueName` (facultatif) garde le nom tiré ; `name` devient le titre vu. Le titre d'un figurant de secours vient d'une liste fermée, appariée au détail tiré ; celui d'un figurant du générateur, de la première proposition de son trait. `loadSceneView` n'envoie jamais `trueName` (règle 5) ; le modèle le reçoit comme secret du MJ, avec la consigne de ne l'écrire que si la personne se présente ou qu'on le dit (ADR 0117).
2. **Une personne du wiki vue pour la première fois se voile.** Quand le moteur marque qui est là (`discoverWhoIsHere`, avant la narration du tour : le modèle ne voit que le titre), un présent jamais découvert, même « mentionné », de type `character`, sans nom pour la table ni personnage revendiqué, reçoit un nom pour la table : la première proposition de sa description visible, sinon « Une personne inconnue ». Seulement dans une partie solo qui a son propre monde (ADR 0126) : un monde partagé avec une table humaine n'est jamais renommé.
3. **Le nom s'apprend dans le récit.** Une narration qui écrit le vrai nom le révèle : pour une fiche, le chemin existant ; pour une esquisse, `name` prend le vrai nom et `trueName` disparaît. Une esquisse ancrée garde son titre comme nom pour la table et son vrai nom en secret.
4. **À l'écran** : un présent est inconnu quand il a un nom pour la table, une esquisse quand elle a un `trueName` ou qu'elle est calculée. Titre en italique, étiquette « inconnu·e », « ? » dans le rond ; le reste de la carte ne change pas.

## Conséquences

- Coût : rien sans présent nouveau ; sinon quatre lectures groupées (réglages, fiches, vrais noms, fiches revendiquées) et les blocs texte, puis une écriture par personne voilée, une fois. `loadSceneView` lit en plus les vrais noms des présents (une lecture groupée, en solo).
- Une personne qui entre pendant la narration (un déplacement proposé) n'est voilée qu'au tour suivant, avant que le modèle ne la voie ; l'écran peut la montrer nommée entre-temps.
- Une personne connue par ouï-dire (« mentionnée ») garde son nom : on sait qui elle est avant de la voir.
- Renommer une fiche renomme les liens qui affichaient son ancien nom (ADR 0105) : la page d'un lieu qui citait « Mabelle » dit « Une femme trapue… » jusqu'à ce que le nom soit appris, puis revient.
- Les parties anciennes, au monde partagé, ne changent pas.

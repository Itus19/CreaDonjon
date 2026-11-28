# 0125 — L'oracle des actions libres : l'IA classe la probabilité, le serveur lance le d20

**Date :** 2026-11-28
**Statut :** acceptée le 28 novembre 2026 (choix de l'auteur dans le fil « Corriger contexte de scène, oracle et JSON », option « un oracle tiré par le serveur ») ; livrée par V3.2-101

## Contexte

L'ADR 0113 fait trancher par un jet les actions qui testent un talent du personnage. Il reste les actions dont l'issue ne dépend d'aucun talent, seulement d'un monde que rien ne fixe encore : « y a-t-il une porte de derrière ? », « le marché est-il ouvert ? ». Classées `none`, elles laissaient le modèle décider de l'issue (manque M8 du backlog du solo), contre la règle absolue 8.

## Options

- **A — Un oracle tiré par le serveur.** Retenu.
- **B — Le joueur décide**, oui ou non, sur la pastille. Simple, mais sans surprise.
- **C — Les deux au choix.** Un bouton de plus à chaque tour concerné.

## Décision

1. Le classement de l'ADR 0113 gagne la réponse `oracle`, avec une probabilité dans une liste fermée : `improbable`, `incertain`, `probable`. Le modèle ne donne ni dé, ni réponse (`.strict()` les refuse).
2. Le serveur lance un d20 contre 15, 11 ou 7. À deux près du seuil : « oui, mais » ou « non, mais » ; 20 naturel : « oui, et » ; 1 naturel : « non, et ».
3. Le fait part dans le fil et chez le narrateur, avec une consigne : raconter la réponse sans la changer. Le wiki l'emporte toujours (ADR 0104) : l'oracle ne répond qu'à ce que le monde ne fixe pas encore.
4. Hors oracle : chercher (un test), ce qu'un PNJ possède ou vend (tiré par le moteur), convaincre (un test).

## Conséquences

- Aucun appel ni aucune requête de plus : le classement existait déjà, le tirage se journalise dans l'événement du tour.
- Ce que l'oracle accorde (une porte) n'entre pas encore au wiki : l'ancrage des inventions est l'étape 4 du backlog du solo.
- Les seuils et marges sont un premier réglage, à revoir à l'usage.

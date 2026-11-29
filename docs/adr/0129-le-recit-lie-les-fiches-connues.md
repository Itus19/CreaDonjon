# ADR 0129 — Le récit lie les fiches que la personne qui joue connaît déjà

**Statut** : acceptée (29 novembre 2026, V3.2-6). Mise en œuvre : V3.2-120.

## Contexte

L'auteur demande que les noms cités par le récit du solo deviennent des liens vers leurs fiches, « à l'image du wiki », avec une réserve : si c'est automatique, la méthode doit être la plus fiable possible. Trois voies étaient ouvertes (ticket V3.2-6) : le modèle pose les liens, le serveur les pose par correspondance de noms, ou rien d'automatique (seulement ce que le moteur a posé lui-même). Deux contraintes ne bougent pas : une référence inventée par le modèle est ce que la règle 9 arrête, et un lien vers une fiche que la personne n'a pas découverte la lui révèle (règle 5, brouillard de guerre du solo).

## Options

1. **Le modèle pose les liens.** Refusé : il invente des identifiants, et rien ne se gagne qu'une correspondance de noms ne donne pas.
2. **Correspondance de noms sur le monde entier.** Refusé : un nom pas encore découvert deviendrait un lien, donc une fuite.
3. **Correspondance de noms sur le monde connu, refaite à l'affichage.** Retenu, avec la part sûre de l'option « rien d'automatique » : la réplique d'un PNJ porte déjà son identifiant (posé par le moteur), son nom se lie par cet identifiant, sans deviner.

## Décision

- **Audience.** L'index des noms est exactement l'onglet Wiki de la colonne Monde (`buildWikiColumn`) : les fiches découvertes dans cette partie, plus la fiche du personnage. Jamais une fiche de plus : ce qu'on ne peut pas ouvrir depuis l'onglet ne se lie pas depuis le récit. Pas d'infobulle : le lien ouvre la fiche, filtrée comme elle l'est déjà.
- **Liaison à l'affichage, jamais stockée.** Le journal garde le texte nu. Le lien se calcule chez le client, dans le fil, à partir de l'index envoyé avec la page. Un texte ancien se relie quand une fiche est découverte ou renommée ; rien ne vieillit en base.
- **Méthode.** Le détecteur du wiki (`detectEntityReferences`, `src/core/linker`) : nom et alias complets, insensible à la casse et aux accents, frontières de mots, le plus long l'emporte. Trois garde-fous propres au récit :
  - **Nom propre seulement** : le passage trouvé doit commencer par une majuscule, ou contenir un mot qui en commence par une (« la Halte » se lie, « une halte » non).
  - **Article retiré** : un nom qui commence par un article (« Le Fanal », « La Halte », « L'Ourse ») se cherche aussi sans lui, pour « du Fanal », « à la Halte », « de l'Ourse ».
  - **Ambiguïté : ne pas lier plutôt que mal lier.** Un passage qui désigne deux fiches (deux PNJ nommés Mira) reste du texte.
- **Une fois par paragraphe.** Seule la première mention d'une fiche dans un paragraphe se lie, comme sur une encyclopédie : un paragraphe couvert de liens ne se lit plus.
- **Le nom d'un PNJ qui parle** (onglet sous sa bulle) se lie par son identifiant, s'il est dans l'index.
- **Ouverture.** Un lien ordinaire vers la fiche (`/m/{monde}/joueur/wiki/{slug}`, sans préchargement) : sur ordinateur, la coquille l'ouvre déjà dans le volet (V3.2-57).

## Conséquences

- **Coût** : une lecture de plus à l'ouverture de l'écran (les alias des fiches découvertes, en une requête groupée), aucune par tour ni par sondage. Le fil sondé toutes les 4 s ne coûte rien de plus.
- **Limite connue** : une fiche découverte au milieu d'une scène ne se lie qu'au prochain rafraîchissement de l'écran (changement de lieu ou de présents, rechargement). Si cela gêne en jouant, l'index pourra voyager avec le fil, au prix d'une lecture par sondage.
- **Limite connue** : un nom propre en tête de phrase qui est aussi un mot courant (« Halte ! ») se lie. Accepté : le nom doit être découvert, et le lien ne révèle rien.
- Aucun changement de prompt ni de schéma : le modèle ne sait rien des liens.

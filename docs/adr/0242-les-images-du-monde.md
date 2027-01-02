# 0242 — Les images du monde : un moteur d'images dans l'app installée, un modèle téléchargé à part

**Date :** 2027-01-02
**Statut :** proposée (V5-55). Attend l'accord de l'auteur sur deux points : la dépendance nouvelle et la colonne `assets.generated`.

## Contexte

L'auteur veut qu'en solo les lieux et les personnes découvertes s'illustrent seuls, dans un style choisi au début de la partie (étude `docs/audit/2026-12-30-generateur-d-images.md`, proposition B). L'app ne sait parler qu'à des modèles de texte. Il faut choisir ce qui peint, où il tourne, et ce qu'on garde d'une image.

## Options

**Le moteur d'exécution.**

- **OpenVINO Model Server** : un serveur à part, à installer et à lancer à côté de l'app. Contraire à la demande (« rien d'autre à installer »).
- **stable-diffusion.cpp** : un seul exécutable, mais mesuré trente fois plus lent ici (3 à 5 minutes par image, étude §1).
- **OpenVINO GenAI, piloté depuis Node** (`openvino-genai-node`) : une bibliothèque chargée par l'app elle-même. Essayé le 2 janvier sans Python : le modèle se charge en 14 secondes, un buste sort en 5,6 secondes, le repeint à partir d'une image existe aussi.

**Le modèle.** SDXL Turbo (4 pas, le plus rapide, le mieux tenu en style, mais sa politique d'usage interdit les actes sexuels) ; DreamShaper XL Turbo (OpenRAIL++, règle la taille et plusieurs espèces, mais plus lourd et moins fidèle à la tenue, étude §12) ; SD 1.5 (léger, rendu photo, écarté).

**Ce qu'on garde d'une image générée.** Rien (on ne sait plus la distinguer d'une image posée à la main, ni calculer le voile du fond de scène) ; un objet rangé dans les réglages de la partie (grossit sans fin, se perd à la copie d'un monde) ; une colonne sur `assets`.

## Décision

1. **Le moteur est OpenVINO GenAI, chargé par l'app installée dans un processus à elle**, « l'atelier d'images » : lancé à la première demande, arrêté après dix minutes sans demande pour rendre sa mémoire. Le serveur de l'app lui parle sur `127.0.0.1`, avec un jeton que l'app installée donne aux deux. Rien ne tourne en ligne : sans app installée, pas d'image générée.
2. **Le modèle n'est pas dans l'installateur.** L'app le télécharge à la première activation (4,5 Go), avec une barre de progression, dans le dossier de données du poste. Par défaut SDXL Turbo en 8 bits (`rupeshs/sdxl-turbo-openvino-int8`). **Le modèle est un champ de la charte d'image** : le remplacer ne demande aucun code, seulement sa fiche (pas, guidage, mots écartés, licence, ce qu'elle autorise).
3. **Le moteur du jeu écrit la consigne** (V5-56, déjà codé) ; aucune IA de texte n'y touche. L'image est un décor : rien de ce qu'elle montre ne revient dans le moteur (règles 8 et 9).
4. **Une colonne `assets.generated`** (JSON, vide pour une image posée à la main) garde la consigne, la graine, la charte, la clarté moyenne et le nombre de « Refaire ». Une image posée à la main n'est jamais remplacée.
5. **Trois crans**, réglés par partie : aucune image, bibliothèque toute faite (V5-61), images générées.

Le détail des contrats est dans `specs/images-du-monde.md`.

## La dépendance (docs/SECURITE.md §6)

| Paquet | Licence | Taille | Livré |
|---|---|---|---|
| `openvino-genai-node` 2026.5 et `openvino-node` | Apache 2.0 | 211 Mo installés sous Linux (mesuré) ; Windows à mesurer | oui, dans l'app installée seulement (`poste/package.json`) |
| Modèle SDXL Turbo 8 bits | Stability AI Community License | 4,5 Go | non, téléchargé par l'app |
| Real-ESRGAN general-x4v3 (agrandissement) | BSD 3 clauses | 5 Mo | non, téléchargé avec le modèle |

Pourquoi pas à la main : un moteur de diffusion est des dizaines de milliers de lignes de calcul optimisé par processeur ; l'écrire est hors de portée. `sharp`, déjà présent, fait la reteinte, la réduction et le WebP.

À surveiller : le paquet télécharge ses bibliothèques natives à l'installation, depuis `storage.openvinotoolkit.org`. La version est épinglée, et la construction de l'installateur vérifie la présence des fichiers attendus.

## Conséquences

- **Une migration**, une colonne nullable sur une table existante, sans règle d'accès nouvelle :

```sql
alter table assets add column generated jsonb;
comment on column assets.generated is 'V5-55 : vide pour une image posée à la main ; sinon la consigne, la graine, la charte, la clarté moyenne (ADR 0242).';
```

- **La mémoire.** L'atelier occupe 8 à 10 Go pendant qu'il peint. Sur 16 Go, il ne tient pas à côté d'un modèle de texte de 5 à 6 Go : les images se font quand le récit se tait (file de V4-26), et V5-54 doit dire sur la Surface si le modèle de texte doit être déchargé entre-temps. Aux crans de récit sans modèle ou à petit modèle, la question ne se pose pas.
- **Pas d'image d'un moment.** Le thème peint une personne ou un lieu. La scène (un combat, une nuit) serait une sorte d'image nouvelle, avec ses propres garde-fous : hors de cette décision.
- **Ce qui dépend encore de V5-54** : les temps réels sur la Surface, la carte graphique intégrée, et le déchargement du modèle de texte. Si la Surface met plus d'une minute par image, le cran « images générées » reste offert mais n'est plus proposé par défaut.
- V5-57 et V5-58 se codent d'après la spec ; V5-59 à V5-61 et V6-21 la citent par section.

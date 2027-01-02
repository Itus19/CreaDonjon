# Les images du monde

Spécification de V5-55 (ADR 0242). Étude et essais : `docs/audit/2026-12-30-generateur-d-images.md` ; les chiffres cités ici en viennent, mesurés sur une machine sans carte graphique (4 cœurs, 15 Go), **pas encore sur la Surface** (V5-54).

Ce document dit **ce qui se peint, avec quoi, où c'est gardé et ce qui est interdit**. Une image est un décor : il n'y a ici aucune mécanique de jeu, les sept formes de `specs/grammaire-des-mecaniques.md` ne s'appliquent pas.

## 1. Vocabulaire

| Terme | Sens |
|---|---|
| **charte d'image** | Les choix d'une partie qui tiennent une série d'images : cran, style, format des personnes, modèle |
| **consigne** | La phrase anglaise que lit le modèle, écrite par le noyau (`src/core/images/consigne/`, V5-56) |
| **couleur repère** | Une couleur franche écrite à la place d'une couleur de peau que le modèle ne sait pas peindre |
| **reteinte** | Le changement, par le code, de la couleur repère vers la couleur de la fiche |
| **repeint** | Une seconde passe du modèle à partir d'une image existante (image vers image) |
| **atelier d'images** | Le processus de l'app installée qui charge le modèle et peint |
| **fiche de modèle** | Ce que l'app sait d'un modèle d'images : pas, guidage, mots écartés, licence, ce qu'elle autorise |

## 2. Invariants

- **I1. L'image ne décide de rien.** Rien de ce qu'elle montre ne revient dans le moteur, le wiki ou le récit (règles 8 et 9, ADR 0148).
- **I2. Le moteur écrit la consigne.** Aucune IA de texte ne la rédige ni ne la retouche. Mêmes faits, même charte, même graine : même consigne.
- **I3. La consigne est bornée par l'audience** (règles 5 et 11). Le service filtre les faits **avant** d'appeler le noyau : un trait caché, un lieu secret, un lien de famille ignoré de la personne qui joue n'entrent pas dans une image qu'elle verra.
- **I4. Une personne qui n'est pas adulte est toujours peinte habillée**, et n'entre jamais dans une image explicite. C'est une règle du code, testée, qu'aucun réglage ni aucune fiche de modèle ne lève.
- **I5. Une image posée à la main n'est jamais remplacée** par une image générée.
- **I6. Jamais une image pendant qu'un récit s'écrit** : la file locale de V4-26 sert le récit d'abord.
- **I7. Tout appel passe par `src/server/ai/`** et écrit `ai_usage_log`, réussi ou non (règles 12 et 13).
- **I8. Sans atelier joignable, rien ne bloque** : la page garde son image d'avant, ou n'en a pas.

## 3. Les crans

Un réglage par partie, `images.cran` :

| Cran | Ce qui se passe | Ce qu'il faut |
|---|---|---|
| `aucune` | Pas d'image nouvelle. C'est le défaut. | rien |
| `bibliotheque` | Une image toute faite, choisie par biome, sorte de lieu, espèce et métier (V5-61) | rien |
| `generees` | Le modèle peint sur la machine | l'app installée, le modèle téléchargé, de la mémoire (§9) |

Le cran `generees` ne s'offre que dans l'app installée. En ligne, il se montre grisé avec sa raison.

## 4. La charte d'image

Rangée dans `campaigns.table_settings.images` (du JSON : aucune migration), lue par une seule fonction du noyau, inscrite au registre des réglages (`specs/debut-de-partie.md`, V4-417).

| Champ | Valeurs | Défaut | Se change en jeu |
|---|---|---|---|
| `cran` | `aucune`, `bibliotheque`, `generees` | `aucune` | oui |
| `style` | `huile`, `encre`, `enluminure`, `aquarelle` (`STYLES`, V5-56) | `huile` | non : c'est lui qui tient la série. Le changer propose de tout refaire. |
| `format` | `portrait`, `buste`, `pied` | `buste` (proposé, à confirmer par l'auteur) | oui, pour les images à venir seulement |
| `modele` | la clé d'une fiche de modèle (§8) | `sdxl-turbo` | oui, mêmes réserves que `style` |

- **Le format** se choisit au début de la partie devant la planche d'exemple `formats-de-personnage.jpg` (étude §10) : les trois formats sur trois personnes. Tailles : 512×512, 512×640, 512×768. Le buste et le pied d'une même personne ne sont pas garantis identiques : une personne a **une** image, au format de la partie.
- **`peuVetu`** (`CharteDImage`, V5-56) n'est pas un champ de la charte : le service le calcule. Il vaut vrai quand la coutume du peuple de la personne le dit **et** que le réglage `scenes_intimes` de la partie est allumé (`src/core/campaigns/recit.ts`). Le noyau l'ignore pour qui n'est pas adulte (I4).
- **La graine** d'une image vient de la graine du monde et de l'identifiant de la page (`graineDImage`) ; « Refaire » l'avance d'un cran.

## 5. La consigne (V5-56, codé)

Contrat : `consigneDImage(faits, charte, graine)` rend `{ consigne, ecartes, graine, largeur, hauteur, reteinte }`. Ce que les essais imposent, et que ses tests gardent :

- **L'ordre** : espèce, genre et métier d'abord ; l'âge en chiffres ; la tenue colorée et l'objet en main (« holding a… ») ; trois traits physiques au plus ; le cadrage ; le style en dernier. Pour un lieu : la sorte de lieu d'abord, la saison en dernier. 77 jetons au plus.
- **Le cadrage** : le buste s'écrit sans le mot « portrait » ; « standing alone, single figure » écarte les animaux intrus ; jamais « tail ».
- **La tenue vient d'une table** par classe et par métier, jamais du seul mot du métier (24 tenues écrites reconnues sur 24, contre 1 sur 6 pour le mot seul, étude §11). La richesse la nuance. Un métier sans entrée prend la tenue ordinaire de sa vie.
- **Les espèces** ont leur fiche de mots (ce qui la fait venir, ce qu'il ne faut pas écrire), étude §7 et §10.
- **Rien d'une autre époque** : les mots qui ont donné une toque de chef, un chapeau de cow-boy ou des tasses à café sont remplacés (étude, passes de V5-56 du 2 janvier).

### La couleur de peau par reteinte

Le modèle ne sait pas peindre une peau grise ni, pour une femme, une peau rouge : le mot part dans le décor. Trois temps (étude §11) :

1. La consigne écrit une **couleur repère** franche : vert pour le gris, bleu pour le rouge (`PEAUX`, V5-56), dite trois fois en tête. Elle s'interdit alors cette couleur et ses voisines dans la tenue et le fond, et tout couvre-chef pour une espèce à cornes.
2. Le fournisseur applique la **reteinte** rendue avec la consigne : une plage de teinte, une teinte d'arrivée, un facteur de saturation. Une opération sur les pixels, sans modèle.
3. Un **repeint** léger (force 0,3, environ 6 secondes) rend sa chaleur au décor. À 0,5 la peau redevient humaine : ne pas dépasser 0,35.

Repli : une personne très couverte rate à chaque essai (la couleur part dans la robe). Quand la tenue couvre les bras et les jambes, la consigne garde la couleur de peau en mots simples et ne rend pas de reteinte : mieux vaut une peau humaine qu'une robe reteinte.

### Ce qu'aucune consigne n'obtient

Les yeux lumineux, les défenses d'une orque, la taille d'un géant sans repère, la peau repère d'une personne couverte (étude §12). **Décision : on les laisse manquer.** « Refaire » tire une autre graine ; un complément entraîné par trait (LoRA) reste possible plus tard, par la fiche de modèle, sans toucher à cette spec. Le noyau n'écrit pas ces traits quand sa fiche d'espèce les sait hors d'atteinte.

## 6. Le fournisseur d'images (V5-57)

Dans `src/server/ai/` : une interface à part de `AiProvider` (un modèle d'images ne complète pas de texte), et un adaptateur pour l'atelier.

```ts
interface FournisseurDImages {
  readonly modele: string;
  /** La file locale partagée avec le récit (V4-26). */
  readonly file: string;
  peindre(demande: DemandeDImage): Promise<ImagePeinte>;
  etat(): Promise<"pret" | "a_telecharger" | "absent">;
}
```

- **Entrée**, validée par Zod (règle 4) : la consigne du noyau telle quelle (consigne, mots écartés, graine, taille, reteinte), la clé du modèle, et de façon facultative une image de départ avec sa force (le repeint de §5, et le portrait d'un proche de V5-84).
- **Sortie** : les octets WebP de l'image et sa clarté moyenne (§7).
- **La chaîne**, dans l'ordre : peindre ; reteinter ; repeindre si une reteinte a eu lieu ; agrandir quatre fois si c'est un lieu (§7) ; mesurer la clarté ; encoder en WebP à qualité 80. La reteinte, la réduction et le WebP se font avec `sharp`, déjà présent.
- **La file** : une demande d'image prend le rang le plus bas de `fileLocale.ts`. Un récit qui arrive passe devant ; une image en cours finit.
- **Le journal** : une ligne `ai_usage_log` par appel, avec le motif `image_personne` ou `image_lieu`, la durée, et l'échec s'il y en a un.
- **Les erreurs** sont dites, jamais bloquantes (I8) : atelier absent, modèle à télécharger, mémoire insuffisante, délai dépassé (trois minutes).
- **Le filtrage par audience** (I3) se fait dans le service qui prépare les faits, pas dans le fournisseur ni dans le noyau.

## 7. Les fichiers

- **Le format** : WebP à qualité 80 pour tout. Un portrait pèse 24 Ko, un paysage 38 Ko, une grande image de lieu 195 Ko (étude §9).
- **Les lieux** se peignent en 768×512 (format 3:2, accord avec V6-21) puis s'agrandissent quatre fois, à 3072×2048, en une seconde (Real-ESRGAN general-x4v3, étude §8). Peindre directement en grand demande 10 à 11 Go : exclu.
- **Deux tailles gardées pour un lieu** : la grande pour la page du wiki, une réduite à 1536 de large pour le fond de scène. Une personne n'a qu'une image.
- **Le rangement** passe par l'interface de stockage (règle 24) et `uploadAsset` : une ligne `assets`, un lien `entity_assets` de rôle `banner` pour un lieu, `portrait` pour une personne. Aucun rôle nouveau.
- **Ce que la ligne garde**, dans `assets.generated` (ADR 0242, une colonne JSON nullable) :

```ts
{ consigne: string; graine: number; refaite: number;
  charte: { style: string; format: string; modele: string };
  clarte: number;            // 0 à 1, moyenne de l'image : le voile du fond de scène s'en sert (V6-21)
  reserve_au_poste?: true }  // §10
```

  Vide : l'image a été posée à la main, et rien ne la remplace (I5).
- **Ce que cela consomme** (`docs/QUOTAS.md`). Une partie solo vit sur la machine : ses images n'occupent que le disque, environ 200 Ko par lieu et 25 Ko par personne, soit une centaine de Mo pour cinq cents lieux. Un monde en ligne (la table) ne reçoit une image générée que par un geste (« Illustrer », V5-59), réduite à 1920 de large avant l'envoi : 80 Ko environ, sur le gigaoctet du stockage. Rien ne s'envoie seul en ligne.
- **L'image visible** suit la visibilité de sa page : `visibility_level` de la ligne `assets` reprend celui de l'entité.

## 8. La fiche de modèle

Une table en code, dans `src/server/ai/`, une entrée par modèle connu :

| Champ | SDXL Turbo (défaut) | DreamShaper XL Turbo |
|---|---|---|
| dépôt | `rupeshs/sdxl-turbo-openvino-int8` | `samabogbog/dreamshaper-xl-v2-turbo-openvino` |
| taille | 4,5 Go | 6,2 Go |
| pas, guidage | 4, 0 | 6, 2 |
| mots écartés | ignorés (guidage 0) | pris en compte |
| mémoire en pointe | 8 à 10 Go | 9,5 à 12,6 Go |
| licence | Stability AI Community License | CreativeML OpenRAIL++-M |
| `autorise.explicite` | non | oui |

- Un modèle ne se choisit que parmi les fiches connues : pas d'adresse libre saisie à l'écran (`docs/SECURITE.md` §6, on ne télécharge pas un fichier inconnu).
- Aucun modèle essayé ne gagne partout (étude §12) : SDXL Turbo reste le défaut, plus rapide, plus léger, et le seul avec lequel la reteinte prend bien.
- Ajouter un modèle, c'est ajouter une ligne et l'essayer sur les planches de l'étude.

## 9. L'atelier d'images (V5-58)

- **Un processus de l'app installée**, à côté du serveur et de la base, qui charge `openvino-genai-node`. Lancé à la première demande, arrêté après dix minutes sans demande : il rend alors ses 8 à 10 Go.
- **Il n'écoute que `127.0.0.1`**, sur un port choisi par l'app, et n'accepte que les demandes portant le jeton que l'app donne au serveur par son environnement (`poste/src/noyau/environnement.ts`). Il ne lit aucun fichier hors du dossier des modèles et ne parle à aucune base.
- **Le téléchargement** se fait à la première activation du cran `generees`, sur un geste, avec la taille annoncée, une barre de progression et une reprise possible. Il n'est pas dans l'installateur (limite de 2 Go, et chaque mise à jour le retéléchargerait). Le fichier se vérifie par son empreinte avant usage. Un écran des réglages montre les modèles présents et permet de les effacer.
- **La mémoire.** Sur 16 Go, l'atelier ne tient pas à côté d'un modèle de texte de 5 à 6 Go. La file (I6) empêche les deux de travailler ensemble ; V5-54 dira si le modèle de texte doit aussi être déchargé entre-temps. Avant de se lancer, l'atelier vérifie la mémoire libre ; s'il en manque, il refuse avec une raison lisible.
- **Le chargement** prend une quinzaine de secondes la première fois (mesuré ici, disque chaud), puis 5 à 15 secondes par image selon le format.

## 10. Les contenus

Les réglages de la partie commandent (`table_settings.recit`, `src/core/campaigns/recit.ts`). Sans eux, tout le monde est habillé.

| Ce qui se peint | Condition |
|---|---|
| Une personne habillée selon sa classe, son métier, sa richesse | toujours |
| Une personne peu ou pas vêtue (peuple naturiste) | adulte (I4), coutume de son peuple, `scenes_intimes` allumé |
| Une blessure, du sang sur une personne | `violence_crue` allumé |
| Une image explicite | adulte d'âge connu (I4), `intime_explicite` allumé, modèle dont la fiche dit `autorise.explicite`, partie sur la machine |

- **Adulte d'âge connu** : la même règle que l'intime du récit (`specs/plume-du-moteur.md` §13 sexies). Un âge inconnu vaut refus.
- **Une image explicite ne quitte jamais la machine** : elle porte `reserve_au_poste`, l'échange entre la table et la machine (ADR 0241) ne la monte pas, et « Illustrer » ne la propose pas pour un monde en ligne.
- **La licence du modèle compte** : SDXL Turbo interdit les actes sexuels même hébergé chez soi ; avec lui, le réglage explicite n'a aucun effet sur les images, et l'écran le dit.
- **Aujourd'hui le thème ne peint qu'une personne ou un lieu.** La ligne « image explicite » ne sert donc à rien tant que l'image d'un moment n'existe pas (ADR 0242) : elle est écrite ici pour que ce ticket futur trouve ses garde-fous posés.

## 11. Ce que l'interface attend (V6-21, V5-59, V5-60)

- **Le fond de scène** prend l'image réduite du lieu, sous un flou et un voile calculé d'après `clarte`. La composition ne se garantit pas : la lisibilité vient du voile, pas de l'image. Une fausse signature apparaît parfois en bas à droite ; le voile la couvre.
- **L'heure et la météo** ne refont pas l'image : une teinte posée par le code (proposé, à confirmer par l'auteur). Un lieu a une image.
- **En attendant l'image**, le fond montre celle du lieu parent, sinon un dégradé ; l'image arrive en fondu. Elle peut venir trente secondes ou plus après le récit.
- **Les lieux ordinaires** (une rue, une pièce sans nom) reprennent l'image de leur lieu parent au lieu d'en demander une (proposé, à confirmer par l'auteur) : cinq cents lieux ne font pas cinq cents images.
- **« Refaire »** sur toute image générée ; **« Illustrer »** sur une page sans image (V5-59) ; jamais de remplacement d'une image posée à la main (I5).
- **Quoi illustrer seul** (V5-60) : le lieu où entre le personnage, les personnes qu'il rencontre, les personnes importantes. Une à la fois, dans l'ordre de la rencontre.

## 12. Les tests exigés

- T1. Noyau : ceux de V5-56 (déterminisme, mots interdits par espèce, I4).
- T2. Fournisseur : une image demandée pendant un récit attend (file) ; une ligne `ai_usage_log` par appel, échec compris ; aucune importation hors de `src/server/ai/`.
- T3. Service : un trait caché, un lieu secret, un lien de famille ignoré n'entrent pas dans la consigne (I3).
- T4. Rangement : une page à image posée à la main garde son image (I5) ; une image `reserve_au_poste` ne part pas dans l'échange.
- T5. Contenus : aucune combinaison de réglages ne rend une consigne dévêtue ou explicite pour qui n'est pas adulte ou d'âge inconnu (I4).
- T6. À la main, sur la Surface (V5-54, fin de backlog) : les temps, la mémoire, et une partie d'une heure avec les images allumées.

## 13. Questions pour l'auteur

1. La dépendance nouvelle et la colonne `assets.generated` (ADR 0242).
2. Le format par défaut des personnes : le buste ?
3. L'heure et la météo en teinte plutôt qu'en images refaites ?
4. Les lieux ordinaires reprennent l'image de leur lieu parent ?

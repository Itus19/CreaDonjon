# Générer la carte du monde sans import : étude (V4-38)

28 décembre 2026. Question : comment obtenir une carte depuis l'écran « Nouvelle partie », sans que l'auteur fabrique un fichier à la main, et à quel prix.

**Réponse courte.** Embarquer le générateur d'Azgaar (voie 1). Une copie de ses fichiers, posée dans l'app et ouverte dans un cadre caché, rend une carte complète en 3 secondes, sans réseau, et notre import la lit déjà.

## 1. Ce que l'app attend d'une carte

- **La simulation** lit le « monde abstrait » (`src/core/worldgen/world.ts`) : villes et leurs agrégats, routes et distances, États, peuples, régions, fleuves, volcans, emplacements libres, religions, climat, denrées par biome, guerres du présent.
- **L'écran** lit la géométrie (ADR 0133, `mapGeometry.ts`) : cellules et sommets, hauteurs, biomes, États, eau, rivières, routes, côtes, position des villes. Sans elle, la partie se joue, mais sans carte dessinée.

Toute voie doit produire les deux.

## 2. Ce qui a été essayé

Le site public d'Azgaar (1.164.0, licence MIT), dans un navigateur sans écran, sur la machine de développement :

| Mesure | Résultat |
|---|---|
| Générer une carte (6 001 cellules, 674 villes, 22 États), dessin compris | 2,3 s |
| Même graine, même taille : même carte | oui (deux essais) |
| Copie des fichiers servie en local, dans un cadre caché, tout le réseau extérieur coupé | la carte se génère, aucun fichier manquant |
| La chaîne entière : ouvrir le cadre, générer, récupérer l'export « Complet » | 2,8 à 3,3 s |
| Poids de la copie | 1,9 Mo, dont 0,55 Mo de scripts une fois compressés |
| Poids de l'export, qui reste dans le navigateur | 9 à 12 Mo |
| Notre import sur quatre de ces cartes | 653 à 1 235 villes, géométrie complète, 1 000 ans d'histoire en 1,4 à 3,4 s |

L'essai a d'abord échoué au dernier pas : l'import refusait les cartes de 1.164. C'est corrigé (V4-243).

*Précisé par V4-244 :* une seule carte ne charge pas toutes les bases de noms. La copie complète pour la génération pèse 3 Mo.

**Pas mesuré** : la Surface de l'auteur et un téléphone, plus lents.

## 3. Les trois voies

### Voie 1. Embarquer le générateur d'Azgaar

L'écran ouvre la copie dans un cadre caché (`?seed=…&width=…&height=…`), attend la carte, récupère l'export et le donne à l'import actuel.

- **À l'écran** : tout, comme aujourd'hui.
- **Prix** : trois tickets (un `M`, deux `S`) : V4-244 à 246.
- **Dépendance** : Azgaar's Fantasy Map Generator, MIT, 1,9 Mo de fichiers statiques, chargés seulement quand on génère. Aucun paquet npm. La licence est à joindre à la copie (`NOTICE.md`).
- **Limites**
  - Il n'a pas d'interface de programmation : on s'appuie sur une variable globale et sur son bouton d'export, qui peuvent changer. On fige donc une version, et un test vérifie la chaîne à chaque montée. Le changement de format de 1.164 montre que ce risque est réel.
  - Le même code tourne avec les droits de l'app s'il partage son adresse. Il range aussi deux réglages dans le stockage du navigateur. Le cadre doit être isolé (`sandbox`) : c'est le premier point à essayer dans V4-244.
  - Le site public charge un outil de mesure d'audience de Google et des polices : à retirer de la copie.
  - L'app interdit aujourd'hui tout cadre (`X-Frame-Options: DENY`) : une exception pour ce seul dossier.
  - Il faut un navigateur : la génération ne se fait pas sur le serveur. C'est déjà le cas de l'import et du calcul de l'histoire.

### Voie 2. Un générateur maison

Un module de `src/core/worldgen` qui ne produit que ce que nous lisons.

- **À l'écran** : autant que ce qu'on écrit. Sans côtes, reliefs et rivières crédibles, la carte dessinée perd ce que l'ADR 0133 voulait garder.
- **Prix** : dix tickets environ, surtout `M` et `L` (estimation) : cellules et relief ; côtes et lacs ; températures et pluies ; rivières ; biomes et denrées ; peuples et noms (V4-37 aide) ; États et provinces ; villes et populations ; routes par terre et par mer ; religions, volcans et guerres du présent. Puis un long réglage à l'œil.
- **Dépendance** : `d3-delaunay` (ISC, petite), ou aucune si l'on écrit la triangulation.
- **Pour** : du code à nous, testable, à graine fixe, qui tourne aussi sur le serveur ; un monde réglable (« un archipel froid »).
- **Contre** : refaire en plusieurs semaines ce qui existe déjà, pour un résultat longtemps plus pauvre.

Les autres générateurs trouvés (mapgen4, world-forge, map-generator de khalidibnwalid) sont aussi des apps de navigateur, sans bibliothèque prête ; aucun ne rend nos deux formats.

### Voie 3. Garder l'import, plus court

Un bouton ouvre Azgaar dans un onglet, puis on exporte (« Export », « Full ») et on dépose le fichier.

- **À l'écran** : tout, comme aujourd'hui.
- **Prix** : un ticket `S`.
- **Limites** : il reste cinq gestes et un fichier de 10 Mo ; il faut du réseau ; le site change de version sans prévenir et peut casser l'import, comme en 1.164.
- **Pour** : on retouche sa carte à la main avant de jouer. L'import reste donc, quelle que soit la voie.

## 4. Comparaison

| | Voie 1, Azgaar embarqué | Voie 2, maison | Voie 3, import court |
|---|---|---|---|
| Un clic pour un monde neuf | oui | oui | non |
| Tickets | 3 | environ 10 | 1 |
| Carte dessinée | complète | selon l'effort | complète |
| Marche hors ligne | oui | oui | non |
| Code tiers dans l'app | oui, figé et isolé | non | non |

## 5. Recommandation

**La voie 1**, en gardant l'import de fichier pour qui veut retoucher sa carte. Elle donne le but (« un monde neuf à chaque partie ») pour trois tickets, et rien n'est perdu si l'on veut un jour la voie 2 : les deux rendent le même monde abstrait.

# Backlog V3.2 — 23. Les flux et les quotas

Demande de l'auteur (7 décembre, fil « Cartographier les flux de l'application ») : voir l'application en schémas pour trouver les nœuds et les goulets d'étranglement. La carte est `docs/FLUX.md` ; ce thème reprend les goulets que l'auteur a choisi de traiter d'abord (« suivons tes recommandations ») : les sondages du solo et le fil (G1 à G4), puis une **mesure** de l'ouverture et du tour (G5, G6) avant d'y toucher.

## Ce qui existe

- **Trois sondages** dans l'écran solo : `SoloScreen` (`/fil`, 4 s), `FicheJouableSolo` (`/sheet`, 4 s), `OngletChangements` (`/consequences`, 8 s, onglet ouvert seulement). Aucun ne regarde si l'onglet est visible.
- **La relecture après geste** : `apresGeste` (fil et fiche) et `SoloContexte.inscrireRecharge`, qui relient les deux colonnes sans sondage.
- **Le jeu à distance** fait déjà ce qu'on veut : relecture au signal et au retour sur l'onglet (`components/distance/useTableADistance.ts`).
- **Le protocole de mesure** de `docs/CABLAGE.md` §2, et le cliquet `lib/cablage.test.ts`.

## Les règles qui tiennent

- `docs/QUOTAS.md` Q2 : pas de sondage sans raison écrite, arrêt quand l'onglet est caché. T3 : une mesure coûte du quota, on mesure avant et après, pas à chaque essai.
- `docs/CABLAGE.md` C1 à C7 ; la double vérification de session (C7, G7 de `FLUX.md`) ne se touche pas.
- Règle 5 : une donnée portée autrement passe le même filtrage serveur.
- Tout ticket qui change un chargement met à jour le schéma concerné de `docs/FLUX.md` et la ligne de `QUOTAS.md` Q2.

## Ordre

V3.2-243 (petit, gain immédiat), 244, puis 245 qui retire les sondages ; 246 mesure, et ses chiffres décident des tickets suivants (ouverture, tour).

Après la mesure (7 décembre, `historique/cablage-mesures.md` §8, l'auteur a retenu les cinq) : 272 (un seul appel d'IA par tour, ADR), 274 (la fiche calculée une fois), puis 273 (le résultat avant le récit, ADR), 275 (l'ouverture porte la fiche), 276 (l'après-tour en parallèle). Les lectures de tête de l'ouverture (17 requêtes) ne valent pas de ticket. 277 suit 272 : le DD palier « moyen » par défaut devient celui de la chose visée et de la scène (choix de l'auteur, 7 décembre).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-243](243-les-sondages-du-solo-s-arretent-onglet-cache.md) | ☑ | Sonnet | sans | Un onglet solo oublié ne consomme plus rien |
| [V3.2-244](244-le-fil-ne-relit-que-le-nouveau.md) | ☑ | Sonnet | sans | Le fil ne relit que ce qui est nouveau |
| [V3.2-245](245-le-solo-relit-apres-un-geste-sans-sonder.md) | ☑ | Opus | sans | Le solo relit après un geste, il ne sonde plus |
| [V3.2-246](246-mesurer-l-ouverture-du-solo-et-un-tour.md) | ☑ | Opus | **avec** | Mesurer l'ouverture du solo et un tour, étape par étape |
| [V3.2-272](272-un-seul-appel-d-ia-par-tour.md) | ☐ | Opus | **avec** | Un tour ne fait plus attendre deux fois le modèle |
| [V3.2-273](273-le-resultat-avant-le-recit.md) | ☐ | Opus | **avec** | Le résultat du tour s'affiche avant le récit |
| [V3.2-274](274-le-contexte-du-personnage-une-seule-fois.md) | ☐ | Opus | sans | Un geste ne recalcule la fiche qu'une fois |
| [V3.2-275](275-l-ouverture-porte-la-fiche.md) | ☐ | Sonnet | sans | L'écran solo s'ouvre avec la fiche déjà remplie |
| [V3.2-276](276-l-apres-tour-en-parallele.md) | ☐ | Sonnet | sans | Les suites d'un tour partent ensemble |
| [V3.2-277](277-le-dd-vient-de-la-chose-et-de-la-scene.md) | ☐ | Opus | sans | Le DD d'un jet vient de ce qu'on vise et de la scène, pas d'un 15 par défaut |

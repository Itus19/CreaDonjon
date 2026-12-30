# Backlog V4 — 15. La plume du moteur

Demande de l'auteur (30 décembre 2026, fil « Raconter sans IA ou avec une IA minuscule ») : une application **la plus complète possible sans IA**, dont le moteur raconte et romance lui-même ; un récit riche, varié, qui tient des centaines d'heures sans s'épuiser et qu'on peut encore enrichir ; des gens qui zozotent ou qui ont un accent, et que cela se lise ; des mots justes tirés de la situation (une bougie, la nuit : la pénombre).

## Ce qui existe

- Le moteur décide tout avant le récit (ADR 0148), et le jeu tourne sans modèle au cran « sans récit » (V4-225).
- Environ 680 faits sont des phrases françaises écrites en dur dans les services (`faits.push`).
- Le moteur dit la scène par tournures tirées à graine fixe (V4-226, `src/core/rules/texteDeScene.ts`, 138 lignes de tournures), et les présents répondent par gabarits selon leur manière de parler (V4-229).
- `specs/moteur-de-jeu.md` §7 bis interdit tout détail d'ambiance et tout accord, par prudence.

Le moteur **dit**. Il ne **raconte** pas encore : il n'ordonne pas, ne lie pas, n'accorde pas, ne colore pas, et ses tournures sont peu nombreuses.

## Le principe : romancer, c'est déduire

Une IA romance en inventant. Le moteur romance en **déduisant** : il sait qu'il fait nuit et qu'une bougie brûle, donc il peut écrire « pénombre » ; il sait que la salle est pleine, donc « brouhaha ». Un détail n'entre dans le texte que si une cause le porte dans l'état du jeu. Rien de ce que la plume écrit ne revient dans le moteur.

Les tournures et les champs lexicaux s'écrivent **pendant le développement** (par Claude, relus par l'auteur), par milliers. À l'usage, le texte est immédiat, identique si on rejoue le tour, et ne coûte ni modèle ni requête.

## Les briques et leur chaîne

```
état du jeu ─▶ faits typés ─▶ plan du récit ─▶ grammaire de tournures ─▶ accord ─▶ voix ─▶ texte
               (V4-303)       (V4-306)          (V4-304)                  (V4-305)  (V4-309, 310)
                                  ▲                 ▲        ▲
                    déductions sensibles      registres   mémoire du récit
                         (V4-307)             (V4-308)       (V4-311)

autour : l'atelier et le banc de lecture (V4-312), l'écriture des tournures (V4-314),
         le combat (V4-313), le voyage et le temps long (V4-315), les réglages (V4-316),
         et le texte de la plume donné à un modèle minuscule pour reformulation (V4-317)
```

| Brique | Ce qu'elle fait | D'où vient l'idée |
|---|---|---|
| Le fait typé | Le moteur dit ce qui s'est passé en données, pas en phrase | Le journal de Dwarf Fortress |
| Le plan du récit | Ordonne, fond deux faits, lie les phrases, tait le banal | La génération de texte classique (planifier, agréger, réaliser) |
| Les déductions sensibles | Tire de l'état ce qu'on voit, entend, sent | Réseaux d'associations de mots |
| La grammaire de tournures | Tournures emboîtées, la plus précise l'emporte | Tracery, Improv (jeu Voyageur), Caves of Qud |
| L'accord | Genre, nombre, élision, contraction, conjugaison | jsRealB, RosaeNLG |
| Les registres | Ton de la partie et du lieu, longueur selon la situation | Wildermyth |
| Les voix | Défauts de prononciation et accents dans les répliques | Demande de l'auteur |
| Le niveau de langue | Populaire, courant, soigné, soutenu selon le rang ; tutoyer ou vouvoyer selon l'écart de rang | Demande de l'auteur |
| La mémoire | Ne pas se répéter, rappeler ce qui a compté | Dwarf Fortress, Wildermyth |

## Les outils vérifiés (30 décembre 2026)

Licences et tailles lues sur le registre npm ; les licences des données sont à confirmer par V4-302 avant tout emploi.

| Outil | Ce que c'est | Licence | Taille | Avis |
|---|---|---|---|---|
| `tracery-grammar` | Grammaire de remplacement emboîtée | ISC | 29 Ko | L'idée est à reprendre, pas le paquet : pas de graine fixe ni de conditions, et cent lignes suffisent dans le noyau |
| `improv` | Grammaire qui choisit selon un modèle du monde | MIT | petit, dépend de `lodash` | Même avis : reprendre le choix « la tournure la plus précise », l'écrire dans le noyau |
| `jsrealb` | Réalisateur français et anglais (Université de Montréal) : conjugue, accorde, élide | ISC d'après npm | 3,9 Mo avec son lexique | Le plus complet en français ; trop gros et trop large pour le noyau, bon modèle pour notre accordeur |
| `rosaenlg` | Gabarits de texte multilingues | Apache-2.0 | 70 Mo | Écarté : trop lourd, lié à un moteur de gabarits |
| `french-verbs`, `french-contractions`, `french-determiners`, `french-adjectives-wrapper` | Petites briques françaises de RosaeNLG | Apache-2.0 | 20 à 120 Ko chacune | Candidates si l'on préfère ne pas écrire l'élision et la conjugaison ; à trancher par V4-302 |
| `lefff-helper`, `french-verbs-lefff` | Le lexique Lefff des formes françaises | paquet Apache-2.0, données Lefff sous leur propre licence libre | 4 à 6 Mo | En dépendance de développement, pour vérifier notre petit lexique |
| JeuxDeMots | Réseau d'associations d'idées en français (« bougie » : flamme, cire, pénombre) | données libres (CC BY-SA d'après une source de 2008, à confirmer) | plus d'un million de relations | Source d'idées pour écrire les champs lexicaux, pendant le développement seulement |
| Thésaurus de Grammalecte / LibreOffice | Synonymes français | libre (LGPL ou CC BY-SA selon la version, à confirmer) | quelques Mo | Même emploi : aide à l'écriture, pas embarqué |

**Il n'existe pas d'outil qui romance tout seul sans IA.** Ce qui existe, ce sont ces pièces : une grammaire, un accordeur, des listes de mots liés. Le projet étant personnel, une licence à partage à l'identique est acceptable.

**Recommandation** : aucune dépendance nouvelle à l'exécution. La grammaire, le plan et l'accord s'écrivent dans `src/core/plume/` (pur, règle 19), le lexique ne contient que les mots de nos tournures, et les sources libres servent à l'écrire et à le vérifier. V4-302 confirme ou s'arrête pour demander.

## Les règles qui tiennent

- **Déduire, jamais inventer.** Un test refuse un détail sans cause.
- **Les chiffres restent lisibles.** La plume raconte au-dessus, elle ne cache ni un jet ni un prix.
- **Rien de caché ne se dit** (règle 5) : une reprise, un rappel, une voix ne révèlent que ce que le personnage sait.
- **Graine fixe** : le même tour rejoué donne le même texte.
- **Le texte n'est jamais relu comme une donnée** (ADR 0148, point 4).
- **Les tournures sont des libellés** : `src/i18n/plume/`, jamais dans le noyau, écriture épicène d'abord.
- **Mesurer avant d'affirmer** : « tient trois cents heures » est un chiffre du banc de lecture (V4-312), pas une impression.
- **Pas de couche nouvelle** dans le pas annuel (gel de V4-261) : les accents se tirent une fois, de la graine.

## L'audit du 30 décembre

`docs/audit/2026-12-30-recit-sans-ia.md` : le texte de scène actuel se compose en 0,01 ms par tour, mais ne compte que 55 moules de phrase sur cent heures dans un même lieu. Six corrections à la conception (page de lecture dès V4-304, poids au journal, rythme, corps du personnage, conversion des faits plus lourde que prévu) et cinq tickets ajoutés (V4-319 à 323).

## Ordre

```
Concevoir   V4-302 (spec et ADR) : fait, `specs/plume-du-moteur.md`, ADR 0198
Le socle    V4-304 (grammaire) ─▶ V4-312 (atelier et banc)
            V4-303 (fait typé, famille par famille)      V4-305 (accord)
Raconter    V4-306 (plan du récit) ─▶ V4-307 (déductions sensibles) ─▶ V4-308 (registres) ─▶ V4-311 (mémoire)
Les voix    V4-309 (défauts de prononciation, peut partir tôt) ─▶ V4-310 (accents des peuples)
            V4-318 (niveau de langue selon le rang, adresse selon l'écart de rang)
Étendre     V4-313 (combat)   V4-315 (voyage, repos, commerce, temps long)
Écrire      V4-314 (les tournures, un lot derrière chaque brique)
Ce qui manquait (audit du 30 décembre)
            V4-319 (le geste du personnage, tôt)   V4-320 (la première vue)   V4-321 (la vie du lieu)
            V4-322 (rappel d'ouverture et résumé de séance)
Régler      V4-316 (écran, esquisses)
Avec IA     V4-317 (un modèle minuscule reformule le texte de la plume)
Alléger     V4-323 (retirer l'ancien récit structuré, sur le oui de l'auteur)
```

Chaque brique améliore le texte dès qu'elle est fusionnée : après V4-304 et un premier lot de V4-314, la scène est déjà plus variée.

## Sources

- Caves of Qud, histoire générée puis rationalisée : <https://pcgworkshop.com/archive/grinblat2017subverting.pdf>
- Wildermyth : <https://en.wikipedia.org/wiki/Wildermyth>
- jsRealB : <https://github.com/rali-udem/jsRealB> ; RosaeNLG en français : <https://rosaenlg.github.io/rosaenlg/rosaenlg/4.1.0/tutorials/example_fr_FR.html>
- JeuxDeMots : <https://linuxfr.org/news/jeuxdemots-un-jeu-en-ligne-pour-produire-des-donnees-lexicales>
- Luth, petits modèles français (V4-317) : <https://github.com/kurakurai/luth>

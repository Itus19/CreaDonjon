# 0146 — Le résultat du tour avant le récit : une réponse en deux temps

**Date :** 2026-12-07
**Statut :** acceptée le 8 décembre 2026 (fusion de V3.2-273 décidée par l'auteur, attente du récit : option A, les trois points). Complète l'ADR 0145 et `docs/FLUX.md` §4 (goulot G6).

## Contexte

Mesuré par V3.2-246 : tout le tour solo tient dans une seule requête (`POST /api/solo/tour`, et `.../encaisser` pour un dé annoncé à la main). Le moteur a fini en quelques secondes, mais la réponse attend la narration : avec un modèle local, l'écran reste figé jusqu'à 100 s. Le jet lancé depuis la fiche ou la pastille répond déjà en deux requêtes depuis V3.2-20 (`narrer: false`, puis `.../raconter`).

## Options

- **A — Deux requêtes**, comme le jet de la fiche : le tour répond, l'écran redemande le récit à `.../raconter`. Mais `raconter` relit les faits dans le journal, et le journal ne porte pas tout ce que la route ajoute après `playTurn` (réponse à une quête, négociation, indices, dissimulation, échecs constatés) : il faudrait d'abord les journaliser. Une fonction Vercel de plus par tour.
- **B — Une requête, deux temps.** La route écrit le tour en première ligne dès que le moteur a fini, puis le récit en seconde ligne, dans la même réponse (JSON par ligne, `application/x-ndjson`). Retenu.
- **C — Diffuser le récit mot à mot.** Plus vivant, mais la sortie du modèle est un objet structuré validé par Zod (règle 9) : on ne peut rien montrer avant qu'il soit complet et validé.

## Décision

1. Quand un tour en campagne est joué et qu'un fournisseur d'IA est configuré, `POST /api/solo/tour` et `POST /api/solo/tour/encaisser` répondent `200` en `application/x-ndjson`, deux lignes : `{"temps":"tour","tour":…}` (le `TurnOutcome` complet, `narration: null`), puis `{"temps":"recit","recit":…}` (`narration`, `time`, `scene`, `sansNarration`, `sansNarrationDetail`, la forme de `NarrationTourResponse`).
2. Tout le reste ne change pas de forme : demande de jet posée, fenêtre de réaction, refus (4xx), tour sans fournisseur, hors campagne restent du JSON ordinaire. Le lecteur (`lib/solo/tourEnDeuxTemps.ts`) accepte les deux.
3. **Règle 8** : la première ligne est écrite avant que la narration soit appelée ; un test sur le texte des deux routes le vérifie.
4. **La narration reste best-effort** : un échec, une sortie invalide, une coupure après la première ligne donnent un récit manqué avec sa raison (`sansNarration`), jamais une erreur. Le tour affiché reste joué.
5. Les étapes d'après-tour (quêtes, indices, PNJ qui observent…) restent **avant** la première ligne : elles font partie du résultat. V3.2-276 les regroupe.
6. Les routes qui attendent un modèle déclarent `maxDuration = 300`, le plafond du plan Hobby de Vercel avec le calcul fluide.
7. La barre reste occupée jusqu'au récit (les trois points du fil restent visibles) : on ne joue pas un second tour pendant que le premier se raconte.

## Conséquences

- Le résultat mécanique s'affiche au bout de quelques secondes, quel que soit le modèle.
- Le fil est relu deux fois par tour au lieu d'une (une lecture de `GET /fil` de plus) ; aucune fonction Vercel de plus. La durée de la fonction ne change pas : elle attend toujours le modèle.
- `.../raconter` reste pour le jet de la fiche, l'outil de dés et l'ouverture ; `encaisser-fiche` garde `narrer: false`.
- La reprise après une fenêtre de réaction (`roll-windows/[windowId]`) raconte encore en un temps : à revoir si elle se fait sentir.

## Précision (V4-18, 27 décembre 2026)

L'option C vaut désormais pour le récit en texte simple (ADR 0148, point 7), qui n'a rien à valider : des lignes `{"temps":"morceau","morceau":{"garde":n,"texte":…}}` s'intercalent entre les deux temps (garder les `n` premiers caractères de l'aperçu, puis écrire `texte`). `.../raconter` répond de même, sans la ligne du tour. La ligne du récit fait foi.

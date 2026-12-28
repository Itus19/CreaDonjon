# ☑ V4-246 — Régler la carte à générer : taille, terres, nombre d'États · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un monde neuf peut être un archipel ou un continent, avec trois royaumes ou vingt.

**À faire.**
- Trois réglages en mots, repliés, avec « Au hasard » par défaut : l'étendue du monde, la forme des terres, le nombre d'États.
- Les passer au générateur, qui lit ses options dans le cadre (relever lesquelles acceptent un réglage de l'extérieur en 1.164).

**Sous-tâches Haiku** : les libellés dans `messages/`.

**Critères d'acceptation**
- [x] Les mêmes réglages et la même graine rendent le même monde (test).
- [x] Un archipel a plus d'îles qu'un continent, sur dix graines (test).

**Dépend de.** V4-244, V4-245.

**Ce qui a été fait** (28 décembre 2026)
- « Régler la carte », replié sous « Un monde neuf », avec « Au hasard » partout au départ : étendue (petite, moyenne, grande), forme des terres (un continent, plusieurs, un archipel, une grande île), nombre d'États (environ 4, 12 ou 25). Changer un réglage périme la carte, comme changer la graine.
- Le générateur garde ses réglages verrouillés dans son stockage (`fmg-locks`). Celui du cadre isolé est le nôtre : le pont l'y remplit avant le démarrage, sans toucher au code d'Azgaar. La table des mots est dans `lib/monde/reglagesDeCarte.ts`.
- Vérifié sur dix graines par `npm run verifier:azgaar`, dans Chromium : même monde à réglages égaux ; 17 à 39 îles pour un archipel, 7 à 13 pour un continent ; 4 et 25 États exactement.
- L'étendue règle les distances (1, 3 ou 5 milles par point), pas le climat, qu'Azgaar tire à part.

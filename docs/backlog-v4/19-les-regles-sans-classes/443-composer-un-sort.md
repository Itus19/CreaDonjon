# ☐ V4-443 — Composer un sort : intention, élément, réglages · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [19-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le cœur de la magie (§7.2 à §7.4). Une fois le ticket fait, le noyau transforme une composition en charge d'effets, avec son coût et son plafond.

**À faire.**
- Tests d'abord. Composition vers charge d'effets du vocabulaire commun (ADR 0152), jouée par `runEffectList` : aucun exécuteur nouveau.
- Le coût (table des réglages), le plafond, forcer et le contrecoup (une table tirée, brique G4), les mélanges cachés tant qu'on n'a pas essayé.
- Une composition qui demande une brique absente est refusée avec la raison en mots (§7.6) ; jamais d'effet seulement décrit.
- Lignes directrices à écrire par Fable avant le code : la table intention × brique, et les douze premiers sorts de référence avec leur charge attendue.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] « Blesser + Feu, 8d6, rayon 6 m » coûte 5 et donne la même charge que Boule de feu (test).
- [ ] Feu 4 et Blesser 9 plafonnent le sort à 4 points (test).
- [ ] Forcer de 6 points est refusé ; forcer de 3 demande un jet de Volonté contre 10 + coût (test).

**Dépend de.** V4-442.

**Ce qui a été fait** (à remplir à la clôture).

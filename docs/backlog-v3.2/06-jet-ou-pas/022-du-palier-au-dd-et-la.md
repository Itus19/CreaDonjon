# ☑ V3.2-22 — Du palier au DD, et la réussite automatique · `S` · sans modèle IA · Modèle conseillé : Opus — **fait le 26 novembre**

Thème : [06-jet-ou-pas](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Le noyau pur, tests d'abord.

- `src/core/rules/checkDifficulty.ts` : le type `CheckTier` (`tres_facile` à `quasi_impossible`), `dcForTier` (5, 10, 15, 20, 25, 30), `autoSuccess({ tier, modifier })` : vrai si 1 + modificateur ≥ DD ; le `trivial` du modèle se lit sur le classement.
- Le type de classement (`none` | `trivial` | `check` + action + palier) et son schéma Zod, partagés par le serveur.

**Critères d'acceptation**
- [x] Chaque palier donne son DD ; un palier inconnu, un DD chiffré ou un champ de trop sont refusés par le schéma (`src/core/rules/checkDifficulty.ts`).
- [x] Modificateur +5 contre « très facile » (DD 5) : réussite automatique ; +3 contre « facile » : non.
- [x] `trivial` donne toujours la réussite automatique (lu sur le classement, V3.2-24).

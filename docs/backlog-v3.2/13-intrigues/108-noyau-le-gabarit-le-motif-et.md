# ☑ V3.2-108 — Noyau : le gabarit, le motif et la distribution des rôles · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `src/core/intrigues/` : le schéma Zod d'un gabarit (rôles, conditions, étapes), le motif fermé ajouté au bloc `personality` (version du bloc incrémentée, valeur par défaut pour les blocs existants).
- `castIntrigue(gabarit, candidats, graine)` : une fonction pure qui cherche, pour chaque rôle, les PNJ qui remplissent ses conditions (relation hostile, motif, métier, régime de la ville, lien dans la chronique), et tire une distribution à graine fixe. Un gabarit dont un rôle ne trouve personne n'est pas retenu.
- Les conditions sont un petit langage fermé, lu par du code, jamais un interpréteur (règle 7).
- Tests d'abord.

**Critères d'acceptation**
- [x] Tests : même monde et même graine, même distribution ; un rôle impossible écarte le gabarit ; un PNJ ne tient pas deux rôles incompatibles dans la même intrigue.
- [x] `npm run test:core` passe.

**Fait (28 novembre).** `src/core/psyche/motives.ts` (treize motifs), champ `motive` du bloc `personality` (facultatif, `null` par défaut, sans changement de version), `src/core/intrigues/template.ts` (schéma du gabarit, conditions et effets fermés, un rôle ne cite qu'un rôle distribué avant lui), `src/core/intrigues/casting.ts` (`castIntrigue` avec retour arrière borné, `chooseIntrigue` pondéré). 16 tests dans `casting.test.ts`.

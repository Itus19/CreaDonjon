# ☑ V3.2-152 — `CLAUDE.md` sous 200 lignes, consignes chargées à la demande · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Claude Code charge un fichier de `.claude/rules/` qui déclare `paths:` seulement quand la session touche un fichier correspondant.

- Garder dans `CLAUDE.md` : langue, projet, les 24 règles absolues, le cap du solo, méthode, quand s'arrêter, ce qu'il ne faut pas faire, vocabulaire.
- La table des documents de référence devient des règles à chemins : `supabase/migrations/**` (SCHEMA, SECURITE §2), `src/core/**` (tests d'abord, `etude-regles-jouables`), `src/components/**` et `src/app/**` (CHARTE-UI, catalogue, CABLAGE), `src/server/ai/**` (ADR 0104, prompts), `src/app/api/**` et `src/server/**` (SECURITE §2, QUOTAS). `CLAUDE.md` garde une table réduite pour ce qui n'a pas de chemin (PDD, backlog).
- « Saisir des règles » devient un skill `saisir-regles`, chargé quand l'auteur demande une saisie.
- ADR qui note la décision et ce qui reste toujours chargé.

**Critères d'acceptation**
- [x] `CLAUDE.md` fait moins de 200 lignes et garde les 24 règles absolues, mot pour mot.
- [ ] Une session qui ouvre un fichier de `supabase/migrations/` voit la consigne SCHEMA et SECURITE §2 ; une session qui n'ouvre que du wiki ne la voit pas.
- [x] Aucune consigne ne disparaît : chaque ligne retirée de `CLAUDE.md` est retrouvée dans une règle, un skill ou un document.

**Dépend de.** V3.2-149, 151.

**Fait le 5 décembre** (PR #138, ADR 0134). `CLAUDE.md` : 198 lignes (221 avant), 15 Ko (18 avant), règles absolues inchangées. Cinq règles à chemins dans `.claude/rules/` : `base-et-migrations` (dont le SQL complet à montrer à l'auteur), `noyau`, `interface`, `routes-et-serveur`, `ia`. Skill `saisir-regles`. Chaque ligne retirée de la table des documents se retrouve dans une règle, la ligne `specs/*.md` ou l'index des ADR. Le deuxième critère suit la documentation de Claude Code ; il reste à le constater dans une vraie session (ouvrir une migration et voir la consigne arriver).

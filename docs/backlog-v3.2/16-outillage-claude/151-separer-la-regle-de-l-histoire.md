# ☑ V3.2-151 — Séparer la règle de l'histoire, et indexer · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Déplacer vers `docs/historique/` : le registre des failles de `SECURITE.md` (§3), les mesures « avant » et le recâblage de `CABLAGE.md` (§3 et §7), l'état des correctifs et la raison d'être de `CHARTE-UI.md` (§7 et §8). Chaque section déplacée laisse une ligne de renvoi ; les liens qui y pointaient sont corrigés.
- `docs/adr/README.md` : une ligne par ADR (numéro, titre, statut, ce qu'il remplace). `CLAUDE.md` renvoie à cet index plutôt qu'au dossier.
- `docs/BACKLOG_V3.2.md` : la table des tickets **ouverts** en tête ; les tickets ☑ dans une table « Terminés » en fin de fichier.

**Sous-tâches Haiku** : l'index des ADR (recopie des titres et statuts), la vérification des liens.

**Critères d'acceptation**
- [x] `SECURITE.md`, `CABLAGE.md` et `CHARTE-UI.md` perdent ensemble au moins 45 Ko sans perdre une règle (112 → 66 Ko).
- [x] Aucun lien Markdown cassé dans `docs/` (vérifié par une recherche des cibles).
- [x] L'index des ADR liste les 121 ADR et dit comment l'allonger.

**Fait le 5 décembre** (PR #138). `docs/historique/` reçoit le registre des failles (les 8 lignes encore ouvertes restent dans `SECURITE.md` §3), les mesures et le recâblage d'octobre, les correctifs de septembre de la charte (§7d et §7g, encore ouverts, y restent). `docs/adr/README.md` généré depuis les en-têtes des ADR. `BACKLOG_V3.2.md` : 17 tickets ouverts en tête, 135 terminés en fin de fichier ; les parties 14 et 16 ajoutées à « Où trouver un ticket ». Fait par Opus en direct : un script de quelques lignes coûtait moins qu'une délégation.

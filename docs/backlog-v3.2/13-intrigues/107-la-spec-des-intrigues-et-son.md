# ☑ V3.2-107 — La spec des intrigues et son ADR · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Écrire `specs/intrigues.md` d'après la proposition du 28 novembre : vocabulaire (gabarit, rôle, motif, étape, indice, contact, dénouement), format d'un gabarit, cycle de vie, ce que voient le joueur et l'IA, ce qui est stocké.
- **La décision de stockage** (ADR) : la recommandation est une entité du wiki réservée au MJ (`visibility_level`), avec un bloc `intrigue` (gabarit, rôles distribués, étape), et les dates d'avancement dans la table d'états prévue par V3.2-32. Comparer avec une table propre. Mettre `docs/SCHEMA.md` à jour si une migration en découle.
- **La liste fermée des motifs**, inspirée des neuf motifs de Doran et Parberry (savoir, confort, réputation, sérénité, protection, conquête, richesse, capacité, équipement), adaptée à un monde médiéval-fantastique (vengeance, foi, amour, devoir), et sa place dans le bloc `personality` à côté des aspirations en texte libre.
- Renvoyer depuis `specs/vie-du-monde.md` §6.1 vers la nouvelle spec.

**Critères d'acceptation**
- [x] La spec et l'ADR sont relus et acceptés par l'auteur.
- [x] Aucune contradiction avec `docs/SCHEMA.md`, ADR 0104, 0115, 0117.

**Fait.** `specs/intrigues.md`, ADR 0127, renvoi depuis `specs/vie-du-monde.md` §6.1 (PR #75, fusionnée le 29 novembre). Aucune migration : les types de bloc ne sont pas contraints en base.

# ☑ V3.2-94 — Une quête proposée, acceptée, suivie · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Un PNJ qui confie une tâche dans le récit : l'IA la **propose** comme quête (sortie structurée, `ai_proposals`, règle 9) ; le moteur la valide contre le wiki (le donneur existe, il est présent) et crée la page de quête dans le monde de la partie, état `not_started`.
- La personne qui joue l'accepte ou la refuse (« j'accepte », ou un bouton sur la carte de la quête dans le fil) ; acceptée, elle passe `in_progress` et entre dans la colonne Quêtes.
- Une quête déjà écrite dans le wiki par l'auteur se propose de la même façon quand son donneur la confie.

**Critères d'acceptation**
- [x] Une quête proposée dont le donneur n'est pas présent est refusée par le moteur.
- [x] Accepter, refuser et « Annuler ce tour » sont testés.

**Fait (ADR 0128).** Récompense, choix de l'auteur du 28 novembre : l'XP est toujours donnée, chiffrée par le moteur selon l'enjeu que l'IA choisit (`modeste`, `serieux`, `grand`) ; la récompense matérielle n'est jamais automatique (V3.2-116).

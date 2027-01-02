# ☐ V5-88 — Emporter le monde de sa table sur la machine · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Aujourd'hui seules les parties solo et les règles descendent sur la machine. Le MJ doit pouvoir emporter le monde de sa table pour le lire et y écrire sans Internet, pendant que la table continue en ligne. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- Les deux services de l'emport, chacun d'un côté (W8) : la table sert les lignes lisibles par la personne (RLS, jamais le service-role), la machine les reçoit d'un seul tenant par le chemin de la reprise d'une sauvegarde, **sans recaler les comptes** (§3.4). Modèles : `descente.ts`, `copieDesRegles.ts`, `lib/poste/passage`.
- Les règles d'abord (ADR 0239), puis le monde, puis les images par lots de 50 Mo (ADR 0240). Le registre s'écrit après la base (§6.1).
- Seulement un monde dont la personne est propriétaire (§3.1). La liste `verrouillees` (§3.3) part au registre.
- Le geste : un bouton « Emporter sur la machine » là où se descendent déjà les parties (onglet « Sauvegarde » de la machine), avec le poids annoncé avant de commencer. Écran : esquisses d'abord, le fil prend celle qu'il recommande.
- `docs/QUOTAS.md` : mesurer la sortie réseau d'un emport sur un monde de test et l'écrire dans le ticket (§3.5).

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Un monde emporté a sur la machine les mêmes identifiants, les mêmes visibilités et les mêmes auteurs qu'en ligne (test d'intégration, comptes de test existants).
- [ ] Le cahier privé d'une autre personne n'arrive pas sur la machine.
- [ ] Coupé pendant les images, relancer n'apporte que les images manquantes.
- [ ] Le monde d'une table où la personne ne fait que jouer est refusé.
- [ ] Le poids lu en ligne est affiché et noté dans le ticket.

**Dépend de.** V5-87.

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V3.2-170 — Un surnom, et la rue qui réagit à ton passage · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Deux marques de *Fable* : le surnom que la foule donne au héros, et les passants qui s'écartent ou acclament. Ici, ils découlent de ce que la ville sait vraiment.

**À faire.**
- **Surnom** : quand la renommée d'une ville passe un seuil, la narration propose un surnom tiré des hauts faits connus (« le Boucher de Hornver ») ; le moteur le vérifie (un haut fait connu de la ville le justifie, règle 9) et le retient par ville (table `pc_titles`, une petite migration, `specs/reputation.md` §8). Les PNJ qui ont entendu la rumeur l'emploient.
- **La rue** : un résumé en une ligne de ce que la ville pense du personnage (« on s'écarte sur ton passage », « des enfants te suivent »), calculé par le moteur depuis les rumeurs et leur jugement moyen, donné à la narration en dehors des secrets.
- Aucun chiffre vers l'IA (règle 8), des bandes nommées.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un surnom sans haut fait connu qui le justifie est refusé.
- [x] Une ville qui ne sait rien du personnage ne lui donne ni surnom ni réaction.

**Dépend de.** V3.2-168.

**Ce qui a été fait.**
- Migration `20261207200000_surnoms.sql` : table `pc_titles` (un surnom par ville, `deed_id` en cascade, RLS MJ seulement) et `set_title` dans `ai_proposals.kind`.
- `src/core/reputation/rue.ts` (tests) : `humeurDeLaVille` (craint, admire, méprise, partagé, d'après la réaction d'un auditeur neutre à chaque rumeur, pondérée par sa portée), `laVilleDit` (une phrase par humeur et par force de la renommée ; `null` quand la ville ne sait rien), `jugerSurnomPropose` (refuse `deja`, `forme`, `renommee_trop_faible` sous « connu », `sans_haut_fait` sans rumeur répandue de cette nature qui le relie au personnage).
- Contexte de la narration : balise `la-rue` dans le bloc du personnage (`ceQueLaVilleDit`, à chaque tour), avec la consigne de la montrer parfois ; quand la ville peut le surnommer, la consigne du champ `pc_title` ({title, deed_kind}).
- `proposerSurnom` : jugé, consigné (`set_title` appliqué ou refusé), retenu dans `pc_titles` lié au tour, entendu aussitôt (facette `title:<id>` de la ville). Le volet « Ta réputation » affiche le surnom entendu. « Annuler ce tour » l'efface.

**Écarts.**
- Les PNJ qui ont entendu la rumeur emploient le surnom par la consigne de la narration (la ligne de la rue le cite), sans savoir rangé dans `npc_knowledge`.
- L'humeur de la ville vient de la réaction d'un auditeur neutre, pas encore des normes de la ville (bloc `regime`).
- Une lecture de plus par tour narré (les hauts faits de la partie), en plus de celle du tirage des rumeurs.

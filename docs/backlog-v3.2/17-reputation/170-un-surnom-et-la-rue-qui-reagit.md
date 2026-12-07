# ☐ V3.2-170 — Un surnom, et la rue qui réagit à ton passage · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Deux marques de *Fable* : le surnom que la foule donne au héros, et les passants qui s'écartent ou acclament. Ici, ils découlent de ce que la ville sait vraiment.

**À faire.**
- **Surnom** : quand la renommée d'une ville passe un seuil, la narration propose un surnom tiré des hauts faits connus (« le Boucher de Hornver ») ; le moteur le vérifie (un haut fait connu de la ville le justifie, règle 9) et le retient par ville (table `pc_titles`, une petite migration, `specs/reputation.md` §8). Les PNJ qui ont entendu la rumeur l'emploient.
- **La rue** : un résumé en une ligne de ce que la ville pense du personnage (« on s'écarte sur ton passage », « des enfants te suivent »), calculé par le moteur depuis les rumeurs et leur jugement moyen, donné à la narration en dehors des secrets.
- Aucun chiffre vers l'IA (règle 8), des bandes nommées.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un surnom sans haut fait connu qui le justifie est refusé.
- [ ] Une ville qui ne sait rien du personnage ne lui donne ni surnom ni réaction.

**Dépend de.** V3.2-168.

**Ce qui a été fait** (à remplir à la clôture).

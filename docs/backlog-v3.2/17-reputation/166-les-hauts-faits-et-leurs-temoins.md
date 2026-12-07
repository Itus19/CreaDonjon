# ☐ V3.2-166 — Les hauts faits du personnage et leurs témoins · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aujourd'hui, un acte marquant (tuer un garde, sauver un enfant, voler le temple) ne laisse de trace que chez les PNJ présents (V3.2-157). Le moteur doit le retenir comme **haut fait** : ce qui s'est passé, où, quand, et qui l'a vu, pour que la rumeur puisse en naître.

**À faire.**
- La table `pc_deeds` et le type `set_deed` d'`ai_proposals` (une migration, RLS MJ seulement), selon `specs/reputation.md` §2 et §8.
- Sources tenues par le moteur, sans IA : un PNJ tué ou épargné à terre, un vol vu, une quête accomplie, une intrigue déjouée, un sort lancé en public.
- Source proposée par la narration : `pc_deed` (nature dans la liste fermée, gravité nommée), jugée par le moteur (règle 9, `ai_proposals`), comme les ressentis de V3.2-157.
- Les témoins sont les présents de la pièce : chacun l'apprend (`npc_knowledge`, source `observation`, lié au tour). « Annuler ce tour » efface le haut fait et ce savoir.
- Règles 8, 9, 14 ; ADR 0122.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Tuer un PNJ devant deux autres crée un haut fait avec deux témoins, qui le savent.
- [ ] Un haut fait sans témoin existe quand même, mais personne ne le sait.
- [ ] « Annuler ce tour » le défait.

**Dépend de.** V3.2-165.

**Ce qui a été fait** (à remplir à la clôture).

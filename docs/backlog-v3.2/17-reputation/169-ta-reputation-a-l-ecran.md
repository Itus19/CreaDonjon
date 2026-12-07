# ☐ V3.2-169 — Ta réputation à l'écran, telle que tu la connais · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** La personne qui joue doit sentir sa réputation, sans lire ce que le personnage ne peut pas savoir.

**À faire.**
- Une rubrique « Ta réputation » (onglet Personnage ou volet de la ville) : par ville et faction **où le personnage a entendu parler de lui** (une rumeur racontée devant lui, un PNJ qui l'a reconnu), la renommée en mots (inconnu, on parle de toi, connu, célèbre) et ce qu'on en dit, déformations comprises.
- Ce que le personnage a entendu est une facette `rumour:<id>` de la ville (`entity_facet_discoveries`, `specs/reputation.md` §7) : aucune table.
- Jamais la portée chiffrée, jamais la véracité, jamais une rumeur que le personnage n'a pas entendue (règle 5, filtrage côté serveur).
- Réutiliser les éléments du catalogue (`docs/CHARTE-UI.md` §9) ; planche à jour.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Une rumeur jamais entendue par le personnage n'apparaît pas, même dans la réponse de la route.
- [ ] Une rumeur déformée s'affiche telle qu'on l'a entendue.

**Dépend de.** V3.2-168.

**Ce qui a été fait** (à remplir à la clôture).

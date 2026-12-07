# ☑ V3.2-169 — Ta réputation à l'écran, telle que tu la connais · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** La personne qui joue doit sentir sa réputation, sans lire ce que le personnage ne peut pas savoir.

**À faire.**
- Une rubrique « Ta réputation » (onglet Personnage ou volet de la ville) : par ville et faction **où le personnage a entendu parler de lui** (une rumeur racontée devant lui, un PNJ qui l'a reconnu), la renommée en mots (inconnu, on parle de toi, connu, célèbre) et ce qu'on en dit, déformations comprises.
- Ce que le personnage a entendu est une facette `rumour:<id>` de la ville (`entity_facet_discoveries`, `specs/reputation.md` §7) : aucune table.
- Jamais la portée chiffrée, jamais la véracité, jamais une rumeur que le personnage n'a pas entendue (règle 5, filtrage côté serveur).
- Réutiliser les éléments du catalogue (`docs/CHARTE-UI.md` §9) ; planche à jour.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Une rumeur jamais entendue par le personnage n'apparaît pas, même dans la réponse de la route.
- [x] Une rumeur déformée s'affiche telle qu'on l'a entendue.

**Dépend de.** V3.2-168.

**Ce qui a été fait.**
- Quand le personnage entend parler de lui : la réputation qui le précède à l'arrivée (V3.2-168), ou un présent qui lui raconte ce qu'on dit de lui (champ de narration `pc_hears_rumour`, `raconterSaReputation` : le moteur vérifie que ce PNJ a vraiment entendu la rumeur ; lié au tour). Une facette `rumour:<id>` de la ville (`entendreSaReputation`), aucune table.
- `src/core/reputation/entendu.ts` (`ceQueTuAsEntendu`, tests) : seulement les rumeurs entendues, dans la version de la ville ; renommée devinée d'après elles seules ; une rumeur éteinte reste en souvenir mais ne fait plus la renommée ; ni portée ni véracité dans la sortie.
- `lireTaReputation` + route `GET /api/campaigns/:id/solo/reputation` (Zod, réservée à qui joue le personnage, filtrée avant l'envoi). Volet « Ta réputation » du rail de jeu (`components/solo/VoletReputation.tsx`, dev-sonnet), lu à l'ouverture ; planche Solo, section `volet-reputation`.

**Écarts.**
- Par ville seulement : les factions n'ont pas encore leur rubrique (le personnage entend parler de lui dans un lieu, la facette va sur sa ville).
- La version affichée est celle que la ville raconte ; un PNJ d'une faction peut en avoir entendu une autre.

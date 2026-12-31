# ☐ V4-384 — La blessure dit qui elle touche et comment : la cible et la nature du coup dans la phrase · `S` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §12 · V4-313 (le combat raconté) · V4-314 (les tournures).

**Objectif.** À la relecture du 31 décembre 2026, l'auteur a trouvé les phrases de combat imprécises : « L'attaque du loup atteint son but et entame un peu. » Entame un peu quoi ? Les fragments sans complément sont corrigés dans les données (V4-314). Il reste la cause de fond : le symbole `blesse` ne reçoit aucune case. La phrase ne peut donc dire ni qui est blessé, ni si le coup tranche, perce ou écrase, alors que le fait le sait (`cible`, `moyen.cle`).

**Déjà là.** `situationDuCoup` (`src/core/plume/combat.ts`) donne la gravité (`part_pv`), `grave`, `benin`, `sanglant`, et le type de dégâts quand une condition `degats:<type>` existe : feu, froid, foudre, acide, poison, nécrotique, radiant, psychique, tonnerre, force. Les trois types d'armes n'ont pas de condition.

**À faire.**
- Donner au symbole `blesse` (et à `encaisse`) la case `@cible`, pour écrire « blesse {nom:cible} » ou « {le:cible} blesse » selon ce que l'accord sait faire ; pour le personnage, les trois personnes du récit.
- Ajouter les conditions `degats:slashing`, `degats:piercing`, `degats:bludgeoning`, pour que la plume dise « entaille », « perce », « meurtrit » d'après le coup, jamais au hasard.
- Ne jamais dire deux fois la même chose dans un tour : quand deux coups se suivent, le second ne redit pas « le coup » ni la même gravité avec les mêmes mots.
- Fable écrit ensuite les tournures (au moins douze par type et par gravité), dans V4-314.

**Critères d'acceptation**
- [ ] Un coup d'épée qui porte ne se dit jamais avec un mot d'écrasement, ni un coup de masse avec un mot de coupure (test).
- [ ] La phrase de blessure nomme la cible ou la reprend par un pronom accordé (test).
- [ ] Aucune tournure de `blesse` ne finit sur un verbe qui attend un complément (test sur une liste de verbes : entamer, toucher, porter, compter).
- [ ] Le test doré est réenregistré, et la page de lecture relue.

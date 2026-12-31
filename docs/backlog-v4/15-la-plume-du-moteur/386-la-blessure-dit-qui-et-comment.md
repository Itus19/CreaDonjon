# ☑ V4-386 — La blessure dit qui elle touche et comment : la cible et la nature du coup dans la phrase · `S` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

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
- [x] Un coup d'épée qui porte ne se dit jamais avec un mot d'écrasement, ni un coup de masse avec un mot de coupure (test).
- [x] La phrase de blessure nomme la cible ou la reprend par un pronom accordé (test).
- [x] Aucune tournure de `blesse` ne finit sur un verbe qui attend un complément (test sur une liste de verbes : entamer, toucher, porter, compter).
- [x] Le test doré ne couvre que les scènes et les répliques : aucune de ses phrases n'a changé, rien à réenregistrer. La page de lecture est relue.

## Ce qui a été fait (31 décembre 2026)

- **Qui.** Deux accords nouveaux (`accord.ts`) : `{lui:x}` (« lui laisse », « te laisse ») et `{cod:x}` (« l'entaille », « te perce »), élidés devant ce qui suit. Un genre inconnu ne refuse que « le » et « la ». Toutes les tournures de `blesse` nomment la cible par l'un des deux ; le personnage se dit aux trois personnes.
- **Comment.** Les conditions `degats:slashing`, `piercing` et `bludgeoning` existaient déjà. Il manquait les textes : douze lots neutres (trois types, quatre gravités, six textes chacun) et six lots de registre. Les lots sans type ne disent plus « plaie » ni « entaille ». Le type arrive aussi pour l'attaque en réaction et pour le sort d'attaque du personnage, qui ne le donnaient pas.
- **Sans se redire.** `developper` reçoit une gêne comptée (`gene`), à côté du filtre `convient` : un mot fort déjà écrit dans le tour, « coup » deux fois dans la même phrase, deux deux-points. La phrase la moins gênée l'emporte ; une phrase déjà lue ne revient jamais pour autant.
- **Le sujet.** Trois cadres faisaient de la garde ou de la cible le sujet de la blessure (« Bran ne pare pas à temps et l'entaille ») : corrigés.

Reste aux tournures (Fable, V4-314) : porter chaque type et chaque gravité de six à douze textes ; ajouter à la fin des lots, sans déplacer les textes.

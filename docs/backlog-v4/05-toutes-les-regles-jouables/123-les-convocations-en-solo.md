# ☐ V4-123 — Les convocations en solo : une créature alliée que le moteur fait jouer · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. À la table, une convocation pose une ligne de combat alliée, avec un profil calculé au lancer. En solo, `summon` ne fait rien : le tour le dit, et rien ne change. Une fois le ticket fait, un sort de convocation lancé en solo fait apparaître la créature dans la scène, alliée du personnage. Elle joue juste après lui, suit les ordres donnés dans sa phrase (« le dragon souffle sur les gardes »), prend l'action Esquiver sans ordre, et disparaît à 0 PV ou à la fin du sort.

**À faire.**
- **Lire d'abord** : `docs/adr/0104-le-cap-du-mode-solo.md`, ADR 0121 (combat solo), `soloNpcTurns.ts`, `castSoloSpell`, `combatForms.ts`.
- **La créature dans l'état du combat solo** : son profil (`creatureProfile`), ses PV et sa source (sort et concentration). La fin de la concentration la renvoie.
- **Son tour** : juste après le personnage. L'ordre est lu dans la phrase par le lexique (cible, attaque, action), sinon elle prend Esquiver. Ses attaques passent par l'effet `attack` et la multiattaque (V4-104), avec le nombre d'attaques du profil.
- **Les PNJ la prennent pour cible** selon leur but de combat, comme un autre adversaire.
- **Affichage** : si la créature demande un élément d'écran nouveau, **esquisses d'abord**.
- Tests du noyau d'abord.

**Critères d'acceptation**
- [ ] Convocation de dragon lancée en solo pose l'esprit draconique, qui attaque la cible nommée dans la phrase suivante.
- [ ] Sans ordre, il esquive ; à 0 PV ou à la fin de la concentration, il disparaît.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-117 ; V4-64 (tour en plusieurs gestes).

**Ce qui a été fait** (à remplir à la clôture).

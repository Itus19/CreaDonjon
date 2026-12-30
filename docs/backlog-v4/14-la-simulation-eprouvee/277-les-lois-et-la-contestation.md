# ☐ V4-277 — Les lois ont des gagnants et des perdants, et on les conteste (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder la conception de [V4-276](276-concevoir-les-lois-et-la-contestation.md) : une loi pèse sur des groupes et non sur l'État entier, un groupe lésé et organisé conteste par degrés, et le pouvoir cède, réprime ou retire la loi. Dans l'histoire simulée comme au présent du jeu.

**À faire** (détail dans les lignes directrices que V4-276 écrira ici).
- Le noyau d'abord, tests d'abord : la forme de société et ses groupes, l'effet d'une loi par groupe, le grief, le degré, l'issue. Que des données pour le catalogue.
- Les couches `edits`, `reponses`, `societe`, `politique` lisent ces effets à la place de `EFFETS_DANS_L_HISTOIRE`. Aucune couche nouvelle (V4-261).
- Le journal dit la cause : telle émeute pour telle loi, telle loi retirée après telle grève.
- Au présent : les événements de la semaine et le tamis (V4-222) reçoivent ces faits ; le personnage peut s'en mêler par les faits qui pèsent (V4-220).
- Le banc de cohérence gagne ses mesures (lois contestées, issues), sur dix graines d'Anteau.

**Critères d'acceptation**
- [ ] À graine fixe, une loi qui lèse un groupe organisé sous un pouvoir faible est contestée ; la même sous un pouvoir tenu ne l'est pas au grand jour.
- [ ] Le régime d'un État se lit sur ses axes, chaque changement nomme sa cause, et un peuple qui vote ses lois porte d'abord son grief au vote.
- [ ] Une société sans classes joue sans erreur et conteste à sa façon.
- [ ] Chaque contestation du journal nomme sa loi, et chaque loi retirée sa contestation.
- [ ] Le temps du pas annuel ne monte pas de plus de 5 % sur Anteau.
- [ ] Les histoires déjà simulées se relisent (champs optionnels de l'instantané).

**Dépend de.** V4-276. Attend le banc de partie V4-262, comme les autres codes du thème.

**Ce qui a été fait** (à remplir à la clôture).

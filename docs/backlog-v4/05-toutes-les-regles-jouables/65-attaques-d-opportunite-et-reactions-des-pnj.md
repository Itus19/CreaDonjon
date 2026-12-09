# ☐ V4-65 — Les attaques d'opportunité et les réactions des PNJ et des monstres · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§3) : aucune attaque d'opportunité, ni à la table ni en solo ; les réactions d'un bloc de stats (Parade, etc.) s'affichent mais rien ne les déclenche ; un PNJ lanceur ne garde pas sa concentration sur un coup. Une fois le ticket fait, quitter l'allonge d'un ennemi sans se désengager provoque son attaque, et un PNJ ou un monstre joue ses réactions.

**À faire.**
- **Attaque d'opportunité** (SRD 2024) : une créature qui sort de l'allonge d'un ennemi qui la voit, sans Se désengager ni être déplacée de force, subit une attaque de corps à corps ; une par round (la réaction). En solo : le moteur la joue pour les PNJ (`soloNpcTurns.ts`) et la propose au personnage par la fenêtre de réaction (V3.2-221) quand un PNJ s'éloigne de lui. À la table : la fenêtre la propose au MJ et aux joueuses.
- **Sur le plan** (positions réelles, ADR 0077) on sait qui sort de l'allonge ; **sans plan**, le passage de `engaged` à `near` ou `far` en tient lieu.
- **Réactions des blocs de stats** : lire `reactions` du bloc d'actions, les déclencher dans le tour du personnage (Parade contre une attaque qui touche), une par round.
- **Concentration d'un PNJ lanceur** (V3.2-161) : jet de Constitution sur chaque coup, comme le personnage (`concentrationCheck`).

**Critères d'acceptation**
- [ ] En solo, s'éloigner d'un PNJ au contact sans se désengager lui donne une attaque ; avec Se désengager (V4-66), non.
- [ ] Un PNJ qui fuit son ennemi au contact laisse au personnage une attaque d'opportunité proposée.
- [ ] Une réaction de bloc de stats (Parade) se joue une fois par round, par le serveur (règle 8).
- [ ] Un PNJ concentré peut perdre sa concentration sur un coup.
- [ ] Tests du noyau d'abord.

**Dépend de.** V4-64 (le tour en plusieurs gestes : le déplacement dans le tour). Se fait avec V4-66 (Se désengager).

**Ce qui a été fait** (en cours, 9 décembre 2026).
- Noyau `src/core/rules/opportunite.ts` (tests d'abord) : sortir de l'allonge sur le plan (`sortDeLAllonge`, allonge lue dans le texte des attaques, `allongeDuPnj`) ou de « au contact » sans plan (`sortDuContact`) ; qui frappe (`attaquantsDOpportunite` : réaction libre ce round, debout, ni rendu ni en fuite, arme au contact, pas désengagé ni déplacé de force) ; la réaction « +N à la CA » d'un bloc de stats lue dans son texte anglais ou français (`reactionDeCa`, Parade, Parade-riposte) et jouée seulement si elle fait rater le coup ; la phrase de recul (`estRetraite`, `RETREAT_VERBS_FR`) ; où reculer sur le plan (`placeDeRecul`).
- `turn_usage.budget.disengaged` (facultatif) : Se désengager (V4-66) le posera ; il empêche l'attaque d'opportunité.
- Solo : « je recule », « je m'éloigne », « je bats en retraite »… ou un pas sur le plan qui sort d'une allonge (`scenePlan.ts`) : chaque PNJ qui le peut frappe (`opportunitesContreLePj`, serveur, règle 8), sa réaction est datée sur sa ligne (`reaction_at`), le personnage concentré fait son jet. Parade et ses semblables sur les coups du personnage (`paradeDuPnj`, dans la résolution de l'attaque solo).
- Concentration des PNJ : elle vit sur la ligne de combat (`combat_participants.concentration`) ; un sort de PNJ à concentration la pose ; le cœur commun des dégâts (`applyResolvedEffects`) fait le jet de Constitution d'un PNJ ou d'un monstre touché, à la table comme en solo (laissé au MJ quand un joueur frappe).
- Attaque d'opportunité du personnage (esquisse B, choix de l'auteur du 9 décembre) : un PNJ qui perd courage au contact du personnage met le tour des PNJ en pause (`scene.npcEnPause.opportunite`) ; la carte du fil (`CarteOpportunite`, `opportunity_offer`) porte « Frapper au passage » et « Le laisser partir » ; la route `POST /api/campaigns/[id]/solo/opportunite` (`repondreOpportunite`) lance la frappe avec l'arme de corps à corps tenue (sinon les mains nues), date la réaction du personnage, puis le tour des PNJ reprend. Une autre phrase jouée vaut « Le laisser partir ». Planche `carte-opportunite` du catalogue.
- Suite (même fil) : un PNJ qui quitte l'allonge du personnage en se déplaçant sur le plan sans fuir (tireur qui gagne un abri, PNJ qui change de cible) met le tour en pause et offre la même carte ; la reprise le pose à sa place et joue son attaque (`npcEnPause.vers`, `cibleId`). Une attaque d'opportunité qui touche le personnage qui recule ouvre sa fenêtre de réaction (Bouclier) ; la reprise (origine `solo_opportunity`, `reprendreOpportunites`) tranche le coup, puis joue celles qui restaient, et l'écrit au journal.
- Table (esquisse A, choix de l'auteur, 9 décembre) : un jeton déplacé (`moveParticipant`) qui sort de l'allonge d'un ennemi qui peut réagir pose une offre sur la ligne de ce dernier (`turn_usage.once`, clé `opportunite:<ligne>`, datée du tour ; `proposerOpportunitesALaTable`). Le MJ la voit sous la ligne dans le suivi d'initiative (ou sous le plan), la joueuse dans son écran de combat (`combat_player_view.opportunities`, migration `20261209170000`). « Frapper au passage » (`POST …/combats/[id]/opportunite`) : le serveur lance l'attaque (bloc de stats du monstre, arme tenue du personnage) et les dégâts, date la réaction, journalise ; « Laisser partir » : l'offre tombe.
- Reste : seul le point d'arrivée d'un pas compte, pas le trajet ; « Annuler ce tour » (solo) et « ↶ Annuler » (table) ne rendent pas une réaction dépensée ; à la table, pas de fenêtre Bouclier contre une attaque d'opportunité (le MJ l'applique à la main).
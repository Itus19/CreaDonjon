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

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V4-70 — Le guerrier complet, niveaux 1 à 20, Champion compris · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Première classe rendue jouable de bout en bout, choisie par l'auteur le 9 décembre (V4-30, `docs/audit/2026-12-09-inventaire-regles-jouables.md` §7). Le relevé donne 12 aptitudes jouables sur 20 (`docs/couverture-srd.md`, « Guerrier »). Une fois le ticket fait, un guerrier Champion se joue seul du niveau 1 au niveau 20, en solo comme à la table, et le relevé le dit à 100 %.

**À faire.**
- **Les règles qui manquent**, d'après le relevé (à relire au départ, il se régénère) : Décalage tactique (5), Botte tactique (9), Inflexible au-delà du premier usage (9, 13, 17), Attaques avisées (13), Faveur épique (19, le choix d'un don épique à la montée de niveau) ; pour le Champion : Style de combat supplémentaire (7), Héros du champ d'honneur (10), Critique supérieur (15), Survivant (18).
- **Vérifier en jeu les règles déjà jouables** quand le tour solo a plusieurs gestes (V4-64) : Attaque supplémentaire et ses suites (11, 20), Fougue, Second souffle, Sens tactique, Athlète accompli, les styles de combat.
- Les briques qui manquent viennent du catalogue de V4-54 ; s'il n'est pas encore écrit, le ticket les ajoute au catalogue.
- Les sous-classes de guerrier du Manuel (V4-53, V4-62) suivent, une fois celle-ci finie.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le guerrier à 20 / 20.
- [ ] Un guerrier Champion de niveau 20 joue un combat solo complet : trois attaques supplémentaires, Fougue, Inflexible, Survivant.
- [ ] Tests du noyau d'abord.

**Dépend de.** V4-64 (le tour en plusieurs gestes) ; utile après V4-65 et V4-66.

**Ce qui a été fait** (9 décembre 2026).
- **Inflexible** jouait déjà ses 1, 2 puis 3 usages (niveaux 9, 13, 17) : rien à faire.
- **Les bottes d'armes en solo** (manquaient tout à fait : seule la table les jouait) : à la pose de l'attaque, les marques Vexé, Sapé, Étudié changent l'avantage du d20 (`soloBottes.ts`) ; à la résolution, la botte de l'arme s'applique (marque, Écorchure, Renversement lancé par le serveur contre la fiche allégée) ; un PNJ sapé attaque avec le désavantage (`resoudreAttaquePnj`) ; les marques finissent au bon tour (`soloNpcTurns.ts`).
- **Attaques avisées (13)** : marque « Étudié » posée sur un raté, lue et consommée comme Vexation (`weaponMastery.ts`), au solo et à la table ; aptitude jouée en code (`coverage.ts`).
- **Botte tactique (9)** : en solo, la phrase choisit (« pour le repousser », « pour le ralentir », « en le sapant ») ; à la table, trois choix sans coût dans la fenêtre de réaction de l'attaque qui touche (opération `replace_mastery`, aussi dans l'éditeur de réactions). L'arme doit être maîtrisée.
- **Décalage tactique (5)** : une retouche d'activation (`activation.<id>.effects`, `patches.ts`) ajoute à Second souffle la moitié de la Vitesse en mouvement ; l'activation se joue retouchée (`featureActivation.ts`).
- **Début du tour du personnage** (`debutDeTour.ts`) : ses déclencheurs `turn_start` partent enfin, en solo (après le tour des PNJ) et à la table (tour suivant). **Héros du champ d'honneur (10)** : l'Inspiration héroïque si le personnage ne l'a pas. **Survivant (18)** : Ralliement héroïque (en sang et debout : 5 + Constitution PV) ; Défier la mort par deux cibles de modificateur nouvelles, `death_save` (avantage) et `death_save.crit_range` (18 vaut 20), lues par `deathSaveRules`.
- **Données** : Critique supérieur (15, 18-20), Style de combat supplémentaire (7), Faveur épique (19, un don de Faveur épique).
- **Reste, hors de ce ticket** : « sans provoquer d'attaque d'opportunité » (Décalage tactique, Athlète accompli) attend V4-65 ; dépenser l'Inspiration héroïque pendant un tour solo n'existe pas encore (elle se gagne, se dépense depuis la fiche) ; Poussée et Ralentissement restent des indications (pas de déplacement forcé ni de Vitesse des PNJ). Ces deux derniers manques ont leur ticket : **V4-119** (la Poussée attend V4-113).
- **Après la fusion** : `npx tsx scripts/ingest-srd.ts --only=Features` (et les sous-classes), puis `npx tsx --env-file=.env.local scripts/couverture-srd.ts` pour le relevé à 20 / 20.

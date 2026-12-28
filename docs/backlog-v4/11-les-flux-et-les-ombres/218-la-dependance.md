# ☑ V4-218 — La dépendance : l'effet, l'envie, le manque et le sevrage, pour le personnage et les PNJ · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une substance prise n'a aujourd'hui aucun effet durable. Une fois le ticket fait, la prendre fait de l'effet, en reprendre installe une dépendance, et s'en passer coûte quelque chose : pour le personnage comme pour un PNJ, avec la même règle (`docs/CAP.md` §2 ter).

**À faire.**
- **Réutiliser les afflictions** (`src/core/rules/afflictions.ts`, V4-94) : une dépendance est un effet qui dure, avec ses compteurs (prises récentes, jours sans), son prochain jet et sa guérison. Aucune brique nouvelle si les briques d'effets existantes suffisent (`docs/briques-de-regles.md`, V4-54) ; sinon, une brique étroite, dite dans le ticket.
- **Les quatre temps** : l'effet de la prise (bonus ou malus des briques existantes, états, Épuisement) ; la tolérance (il en faut plus) ; l'envie et le manque (jet de sauvegarde après un délai sans prise, désavantage, Épuisement qui monte) ; le sevrage (une suite de jets réussis, ou un soin : Restauration partielle, Médecine sur des jours de repos).
- **La base : la dépendance de Pathfinder 1** (décision de l'auteur du 20 décembre ; D&D 5e n'a pas de règle officielle, seulement des règles de fans inégales). Règle sous licence ouverte (OGL), *Drugs and Addiction* du GameMastery Guide : la dépendance est une maladie à trois degrés (légère, moyenne, sévère, donnés par la substance, `docs/economie/substances.md`) ; une dose prise pendant l'effet d'une précédente monte le DD de 2 ; après un jour sans drogue, un jet par jour, dont le DD baisse de 2 par jour jusqu'à celui de la substance ; 2 réussites d'affilée guérissent une dépendance légère, 3 une moyenne ou sévère ; une rechute remet le DD au plus haut et efface les réussites.
- **Traduite en 2024, ce sont nos règles** : la sauvegarde est de Constitution ; les malus de caractéristique de Pathfinder deviennent des niveaux d'Épuisement et le désavantage (léger : désavantage à un type de test pendant le manque ; moyen : un niveau d'Épuisement ; sévère : deux, et pas de récupération naturelle de l'Épuisement). Ces chiffres sont une proposition à valider par l'auteur, en données dans le ruleset personnel (règle 8) ; le moteur ne fixe aucun chiffre en dur. Attribution : le texte OGL repris se cite dans `NOTICE.md`.
- **Les PNJ** : un PNJ dépendant le porte dans sa psyché comme un besoin (V4-221) : c'est un levier (il vend un secret pour une dose, il vole), un secret qu'on peut découvrir, une faiblesse qu'un autre exploite (intrigues).
- **À l'écran** : la dépendance du personnage se lit sur sa fiche comme une affliction ; une dépendance cachée d'un PNJ suit la visibilité (règle 5).

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/vie-du-monde.md` §16 (la dépendance dans la condition d'une personne) ; `docs/economie/substances.md` (les degrés).

*Où ça vit.* Une famille de plus dans `rules/afflictions.ts` : `dependance`, à côté de `poison` et `contagion`. Elle vit dans un effet qui dure (`ActiveDurableEffect`), avec `EtatDAffliction` : les prises de la fenêtre (dates), les jours sans prise, les réussites d'affilée, le DD courant, les niveaux d'Épuisement posés par le manque. Du Zod sur des données déjà en JSON : pas de SQL. Aucune brique nouvelle : désavantage, Épuisement et effets de la prise passent par les briques existantes.

*Les chiffres : une proposition, à valider par l'auteur.* Ils vont en données dans le ruleset personnel (une table des degrés, et pour chaque substance son degré, son effet et, si besoin, son propre DD) ; le moteur n'en fixe aucun en dur. Les tests injectent une table d'essai.

| | Légère | Moyenne | Sévère |
|---|---|---|---|
| DD de base (sauvegarde de Constitution) | 10 | 13 | 16 |
| Prises dans la fenêtre de 7 jours avant le premier jet | à la 4ᵉ | à la 3ᵉ | à la 2ᵉ |
| Délai sans prise avant le manque | 3 jours | 2 jours | 1 jour |
| Effet du manque, tant qu'il dure | désavantage aux tests d'une caractéristique (celle que dit la substance) | 1 niveau d'Épuisement | 2 niveaux d'Épuisement, qu'aucun repos ne retire |
| Réussites d'affilée pour guérir | 2 | 3 | 3 |

*Les quatre temps.*
- **La prise** : l'effet de la substance (données). À partir du seuil du tableau, chaque prise demande une sauvegarde ; chaque prise de plus dans la fenêtre monte le DD de 2. Un échec installe la dépendance, au degré de la substance. Une seule prise n'installe donc jamais rien.
- **La tolérance** : une personne dépendante ne tire l'effet de sa substance que pendant la moitié de sa durée.
- **Le manque** : passé le délai, un jet par jour, à l'aube. Le DD part du DD courant (la base, plus 2 par prise de trop) et baisse de 2 par jour jusqu'à la base. Échec : l'effet du manque dure jusqu'à l'aube suivante et les réussites repartent de zéro. Réussite : pas d'effet ce jour-là, une réussite de plus.
- **Le sevrage** : les réussites d'affilée du tableau guérissent. Une prise pendant le manque le fait cesser tout de suite, retire l'Épuisement qu'il a posé, remet le DD au plus haut atteint et efface les réussites : c'est la rechute.

*Les soins.* Restauration partielle : compte pour une réussite et lève l'effet du jour. Restauration supérieure et Guérison : guérissent. Une personne qui soigne, un jour de repos : test de Médecine DD 15, qui donne l'avantage au jet du jour.

*Les PNJ.* Même fonction, mêmes données. Un PNJ tiré dépendant à la découverte (part de consommateurs de sa ville, V4-217) ne garde rien : son état sort de sa graine et de la date ; il ne se garde que s'il change en jeu, comme toute affliction d'un PNJ. La dépendance entre dans sa condition (V4-221) : en manque, +25 de pression.

*Attribution.* Ce qui est repris de *Drugs and Addiction* (GameMastery Guide, licence OGL) se cite dans `NOTICE.md`, avec le texte de licence demandé.

*Pièges.* Ne pas poser un Épuisement que rien ne retire : celui du manque s'en va avec la guérison ou la prise. Le jet du manque suit l'horloge du jeu (`minuteDeJeu`, `prochaineAube`), y compris pendant un voyage ou un long repos. Les excitants ordinaires ont un degré léger : leur manque ne doit pas devenir une corvée (désavantage, jamais d'Épuisement).

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Trois prises rapprochées d'une substance forte installent une dépendance ; une seule non (test, chiffres des données).
- [x] Sans prise après le délai, le manque impose ses effets ; le sevrage réussi les retire (test).
- [x] Un PNJ et le personnage dépendants de la même substance suivent la même règle (test).

**Dépend de.** V4-217, V4-94 (fait). Avec V4-221.

**Ce qui a été fait** (28 décembre 2026). Sans migration. Les décisions sont dans `specs/vie-du-monde.md` §16.6.
- La règle : `src/core/rules/dependance.ts` (prise, tolérance, manque, sevrage, soins), branchée sur les afflictions (`afflictions.ts`, famille `dependance`). Aucun chiffre dans le code : deux blocs de règles neufs, `substance` et `dependence`, sur des types de fiche qui existaient (`item`, `rule`). Aucune brique d'effet neuve.
- En jeu : prendre une dose par la phrase, en acheter une à une fumerie ou à qui revend, entamer un lot, mâcher une plante cueillie ; le jet de l'aube, le Repos long, les soins (un jour de repos, et les trois sorts qui soignent, qui agissent maintenant aussi sur les poisons et la peur en solo) ; l'onglet « Substance » du MJ ; la fiche dit la dépendance ou le manque.
- Les PNJ : `dependancePnj.ts` rejoue leurs jours avec les mêmes fonctions ; le récit reçoit les signes.
- L'import personnel lit les familles `Substances` et `Dependence`.
- **Reste à l'auteur** : valider les effets, les prix et la table proposés, puis les importer dans son ruleset. Sans ces fiches, rien ne se joue.
- **Laissé à V4-221** : la pression d'une personne en manque, la dose comme monnaie d'échange, et garder l'état d'un PNJ que le personnage a changé (la spec y demande l'accord de l'auteur avant toute migration).
- Non fait : un verre d'alcool servi à table ne compte pas comme une prise (seule une dose qu'on porte compte). Pas joué dans un navigateur.

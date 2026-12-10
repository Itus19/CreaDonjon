# ☑ V4-130 — Le barbare complet, niveaux 1 à 20, Voie du Berserker comprise · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quatrième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125) et le magicien (V4-129). Le relevé donne 6 aptitudes jouables sur 24 (`docs/couverture-srd.md`, « Barbare »). Une fois le ticket fait, un barbare Berserker se joue seul du niveau 1 au niveau 20, en solo comme à la table, et le relevé le dit à 100 %.

**Pourquoi le barbare maintenant.** C'est la classe la moins bloquée du relevé : aucun sort (rien n'attend V4-120 ni les sorts de zone), une seule ressource déjà en données (la Rage), et ses aptitudes reposent sur des briques qui existent (avantage, résistance, déplacement forcé de V4-68, réaction sur événement de V4-109, état Effrayé de V4-105). Le moine attend la Poussée (V4-113) pour sa Paume, le clerc et le druide leurs sorts.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Rage (1, prolongée de tour en tour par une attaque, une sauvegarde imposée ou une action Bonus ; ni sort ni Concentration), Sens du danger (2), Témérité (2, à la première attaque du tour, l'avantage jusqu'au début du tour suivant et l'avantage pour qui l'attaque), Savoir primal (3, la Force à la place pour cinq compétences pendant la Rage), Déplacement rapide (5), Instinct sauvage (7), Bond agressif (7), Coup brutal (9, 13, 17 : renoncer à l'avantage pour 1d10 puis 2d10 et un ou deux effets), Rage implacable (11), Rage persistante (15), Puissance indomptable (18), Faveur épique (19), Champion primitif (20) ; pour le Berserker : Frénésie (3), Rage aveugle (6), Représailles (10), Présence intimidante (14).
- **Vérifier en jeu les règles déjà jouables** depuis le tour en plusieurs gestes (V4-64) : Défense sans armure, Bottes d'armes, Attaque supplémentaire.
- Ce ticket ne fait pas V4-106 (un autre fil) : le Sens du danger ne dépend que de l'état Neutralisé, pas d'une source.
- Toute interface neuve (choisir la Témérité et le Coup brutal à la table) passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit (« sans retenue », « coup brutal pour le repousser »).

**Critères d'acceptation**
- [x] Le relevé régénéré donne le barbare à 24 / 24, ou nomme chaque morceau sorti en ticket.
- [x] Un barbare Berserker de niveau 20 joue un combat solo complet : Rage avec Bond agressif, Témérité et Frénésie, deux Coups brutaux, Rage implacable, Représailles, Présence intimidante.
- [x] Tests du noyau d'abord.

**Dépend de.** V4-64 à V4-68, V4-105, V4-109 (faits).

**Ce qui a été fait** (10 décembre 2026).
- **Noyau** (`src/core/rules/barbare.ts`, tests d'abord) : Rage prolongée de tour en tour (attaque, sauvegarde imposée, action Bonus ; ni sort ni Concentration ; fin en armure lourde), Témérité (première attaque de Force du tour), Coup brutal 9/13/17 (avantage renoncé, 1d10 puis 2d10, un puis deux effets ; marques `botte:<effet>:<source>:<round>` lues par les bottes d'armes, l'attaque d'opportunité et les sauvegardes), Frénésie, Rage implacable (DD qui monte de 5, retombe à 10 au repos), Rage aveugle (immunité aux états Charmé et Effrayé en Rage), Sens du danger, Savoir primal, Puissance indomptable, Champion primitif (plafond 25) ; Déplacement rapide, Instinct sauvage, Bond instinctif, Faveur épique, Représailles et Présence intimidante en données (`modifiers`, `choices`, `playable-2024.json`).
- **Solo** : la phrase choisit (« j'entre en rage », « je garde ma rage », « sans retenue », « coup brutal au jarret ») ; les PNJ voient la Témérité et la garde déchirée ; les sauvegardes du personnage au tour des PNJ prennent l'avantage de sa fiche ; la Rage s'éteint en fin de tour si rien ne l'a prolongée.
- **Table** (esquisses choisies par l'auteur : A, B, A) : pastille « Témérité » dans l'outil de dés ; pastille « Coup brutal » qui renonce à l'avantage avant le d20, l'effet se choisissant dans l'outil des dégâts après la touche (dés du serveur) ; le bouton de la Rage devient « Prolonger » quand elle est active. `barbareAuJet.ts` est partagé par le solo et la table (la Témérité lui est passée par la route : `featureActivation` importe `targetedRoll`).
- **Couverture** : Coup brutal (x3) et Frénésie joués en code (`APTITUDES_JOUEES_EN_CODE`).

**Limites laissées.**
- Coup appuyé à la table : le MJ déplace la cible sur le plan (le moteur le lui dit) ; en solo, la poussée est jouée.
- Effet « Chancelant » : le désavantage s'applique à toutes les sauvegardes de la cible jusqu'au début du prochain tour du barbare (le texte dit « la prochaine »).
- Rage implacable : chaque tentative fait monter le DD, réussie ou non.
- Relevé régénéré après fusion : 23 / 24 ; la Faveur épique (bloc de choix seul, non comptée, comme pour les autres classes) part en V4-133.
- L'immunité à un état donnée par une règle (`conditionImmunities` de la fiche, Rage aveugle) est faite ici pour le personnage ; V4-131 en garde l'aura (Aura de dévotion) et le plein soleil à la table.

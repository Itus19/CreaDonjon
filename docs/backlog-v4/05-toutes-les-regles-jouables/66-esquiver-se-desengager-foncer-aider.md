# ☐ V4-66 — Esquiver, Se désengager, Foncer et Aider, jouées par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : ces quatre actions communes n'existent qu'en partie. Un PNJ « esquive » sans effet, le personnage ne peut pas esquiver, Se désengager n'a rien à empêcher, Foncer n'existe qu'accordé en action bonus, Aider n'est que le familier qui aide le personnage. Une fois le ticket fait, chacune a son effet réel, pour le personnage comme pour les PNJ, en solo comme à la table.

**À faire.**
- **Esquiver** : jusqu'au début de son tour suivant, les attaques contre la créature ont le désavantage (si elle voit l'attaquant) et ses sauvegardes de Dextérité l'avantage ; perdu si elle est Neutralisée ou si sa Vitesse tombe à 0. Effet qui dure, posé par le moteur (`durableEffects.ts`). L'esquive des PNJ (`npcRolls.ts`) le pose aussi.
- **Se désengager** : pas d'attaque d'opportunité contre elle jusqu'à la fin du tour (V4-65).
- **Foncer** : déplacement en plus égal à la Vitesse pour ce tour (`grantTurnBudget`, `extraMovement`).
- **Aider** : le personnage aide un compagnon ou un allié (avantage à son prochain test ou à sa prochaine attaque contre un ennemi à 1,5 m de l'aidant) ; un PNJ allié peut aider le personnage. Réutiliser `scene.aideRecue`.
- **Lexique** (`src/i18n/fr.ts`) : « j'esquive », « je me désengage », « je fonce », « j'aide <nom> » reconnus sans IA (ADR 0145).
- **Action bonus** : les règles qui les accordent en action bonus (`BONUS_ACTION_OPTIONS` : Ruse du roublard, etc.) passent par le même chemin.

**Critères d'acceptation**
- [ ] Une attaque contre une créature qui esquive se fait au désavantage, jusqu'au début de son tour.
- [ ] Après « je me désengage », s'éloigner ne provoque pas d'attaque d'opportunité.
- [ ] « je fonce » double le déplacement du tour.
- [ ] Le personnage aide un compagnon, qui attaque avec l'avantage.
- [ ] Tests du noyau d'abord ; aucune de ces phrases n'appelle de modèle.

**Dépend de.** V4-64. Se fait avec V4-65.

**Ce qui a été fait** (à remplir à la clôture).

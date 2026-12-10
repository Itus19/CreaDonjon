# ☑ V4-111 — Les charges d'objet · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Huitième du classement de V4-54 : 47 objets magiques du SRD regagnent des charges, presque toujours « 1d6 + 1 à l'aube », souvent avec un risque à la dernière charge (sur un 1 au d20, l'objet se détruit). Le bloc `charges` porte la recharge en texte ; une ressource `dawn` remet tout. Une fois le ticket fait, une baguette ou un bâton se recharge comme le dit sa fiche et se paie par ses charges.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **A5** : la recharge d'une ressource rend une quantité en formule (`1d6 + 1`, lancée par le serveur), à l'aube ou à un autre moment du vocabulaire ; la dernière charge dépensée peut déclencher un jet (« sur un 1, l'objet est détruit ») par le vocabulaire des effets.
- Le coût d'une activation d'objet se paie en charges, et le niveau du sort lancé monte avec les charges dépensées (Baguette de projectiles magiques) : `cost.resources` en formule et `slot.level` existent, les relier.
- Le bloc `charges` passe à cette forme dans **V4-59** ; ce ticket fournit la recharge et la destruction.
- Exemples à faire passer en test : Baguette de projectiles magiques, Bâton de guérison, Bâton de feu.

**Sous-tâches Haiku** : compter les objets du SRD qui regagnent des charges.

**Critères d'acceptation**
- [x] Une baguette regagne 1d6 + 1 charges à l'aube, tirées par le serveur, sans dépasser son maximum.
- [x] Dépenser sa dernière charge peut la détruire.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-59 (objets).

**Ce qui a été fait** (10 décembre 2026).
- **Noyau** (`src/core/rules/chargesObjet.ts`, 18 tests sur la Baguette de projectiles magiques, le Bâton de guérison, le Bâton de feu et le Bâton de frappe) : `aubesEntre` (l'aube à 6 h, l'heure où `lightingAt` rend la pénombre), `rechargerALAube` (un tirage par aube passée, borné à ce qui manquait ; sans formule, tout revient), `jetDeDerniereCharge` (seulement quand la dépense vient de vider l'objet).
- **Le bloc commun** `resources` reçoit deux champs facultatifs, sans changer de version : `recharge_amount` (formule, lue à l'aube comme à un repos : `rechargeTrackers` tire aussi pour un repos court ou long) et `last_charge` (dé, seuil, issue `destroyed` ou `mundane` avec la fiche que l'objet devient). Les deux issues : sur les 18 objets du SRD 2024 qui ont un jet de dernière charge, 14 sont détruits et 3 deviennent un bâton de combat ordinaire (règle des trois atteinte). Restent une lacune : « sur un 20, l'objet regagne 1d8 + 2 charges » (Bâton de surpuissance, Bâton du mage, deux cas) et le Bâton de surpuissance qui garde son +2. Le bloc « Objet équipable » des artéfacts du wiki accepte les mêmes deux champs (aucun écran ne les saisit : l'éditeur attend V4-63).
- **Coût en charges et niveau du sort** : `requires` d'une activation lit maintenant les mêmes nombres que son coût (`slot.level`, `amount`). La baguette s'écrit donc `cost.slot` niveau 1, `resources` = `slot.level` charges, `requires` = `slot.level ≤ 3`.
- **État de jeu** : `dawn_checked_at`, l'heure de jeu jusqu'où les aubes sont comptées (facultatif dans le `jsonb`, aucune migration). La première lecture pose la marque sans rien rendre.
- **Serveur** (`src/server/services/chargesObjet.ts`) : `rendreLesChargesDeLAube` après chaque repos de la fiche (l'horloge avance) et à chaque tour solo ; sans horloge (table sans scène), un repos long compte pour une aube. `jouerLaDerniereCharge` après une activation qui paie des charges et après une charge d'objet dépensée à la main (onglet Actions) : d20 du serveur, l'objet quitte le sac (un de moins dans une pile) ou pointe vers sa fiche ordinaire. Les faits vont au journal de la séance et, en solo, au récit du tour.
- **Objets du ruleset** : un objet du sac dont la fiche porte un bloc `resources` (une baguette convertie) donne ses charges à la fiche, un compteur par objet (`item.<id>.<clé>`), lu dans le même lot que l'armure et l'arme (aucune lecture de plus).
- **Ce qui attend V4-59** : les fiches d'objets du SRD gardent leur bloc `charges` en texte ; c'est V4-59 qui les écrit dans cette forme et qui joue l'activation d'un objet (« lance un sort »). Une activation d'objet devra viser la clé par objet (`item.<id>.<clé>`). L'Utilisation d'objets magiques du Voleur (1d6 : sur un 6, la charge n'est pas dépensée) se branchera là, dans `jouerLaDerniereCharge` et la dépense.
- Comptage Haiku fait à la main : 41 objets magiques du SRD 2024 regagnent des charges, dont 39 à l'aube.
- `docs/couverture-srd.md` régénéré : rien ne baisse (aptitudes 105 → 110 jouables, par les réingestions des tickets précédents).

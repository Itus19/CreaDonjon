# ☑ V4-137 — Le Pacte de la lame et ses manifestations : arme de pacte, Lame assoiffée, Frappe occulte, Buveuse de vie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un occultiste qui a choisi le Pacte de la lame se bat avec son arme de pacte, en solo comme à la table. Sorti de V4-136 (l'occultiste complet), parce que tout dépend d'une notion qui n'existe pas encore : l'arme liée.

**À faire.**
- **L'arme de pacte** : par une action Bonus, invoquer une arme de corps à corps courante ou de guerre, ou se lier à une arme magique touchée (refusé si une autre créature y est harmonisée). Tant que dure le lien : maîtrise de l'arme, Charisme à l'attaque et aux dégâts au lieu de Force ou Dextérité, dégâts nécrotiques, psychiques ou radiants au choix. Le lien se garde sur la fiche (état de jeu, jamais une valeur dérivée stockée).
- **Lame assoiffée** (5) puis **Lame dévorante** (12) : Attaque supplémentaire, une puis deux, avec l'arme de pacte seulement (le moteur sait déjà compter les attaques de l'Attaque supplémentaire, V4-70).
- **Frappe occulte** (5) : une fois par tour à la touche, dépenser un emplacement de pacte pour 1d8 + 1d8 par niveau d'emplacement de force, et À terre si la cible est TG ou moins.
- **Buveuse de vie** (9) : une fois par tour à la touche, 1d6 nécrotique, psychique ou radiant, et un dé de vie dépensé pour regagner le résultat + Constitution.
- Esquisses à la table (désigner l'arme, choisir le type, proposer la Frappe occulte à la touche) et choix de l'auteur avant de coder ; en solo, la phrase choisit.
- Retirer les manques `V4-137` de `data/srd/playable-2024.json` une fois joué.

**Critères d'acceptation**
- [x] Le relevé donne Pacte de la lame, Lame assoiffée, Lame dévorante, Frappe occulte et Buveuse de vie jouables.
- [x] Un occultiste de niveau 12 au Pacte de la lame joue un combat solo : trois attaques au Charisme, une Frappe occulte, la Buveuse de vie.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-136.

## Ce qui a été fait (12 décembre 2026, moteur et solo)

- **L'arme de pacte** (`src/core/rules/pacteDeLaLame.ts`, `src/server/services/armeDePacte.ts`) : l'activation `pact-weapon` (action Bonus) pose l'effet `pact-weapon[-type]` lié à l'arme (`armeLiee`, comme l'Arme sacrée). L'arme liée porte la propriété `pact` et le type choisi ; `weaponAttackAbility` prend le Charisme s'il est meilleur. Une arme invoquée est un objet du sac `conjured: "pact"`, qui disparaît quand elle quitte la main ou qu'un nouveau lien est posé. L'ancien lien ne tombe qu'une fois le nouveau posé : un refus ne coûte rien. La maîtrise est déjà toujours comptée aux attaques d'arme (V1-B5).
- **Lame assoiffée / dévorante** : cible `attacks_per_action.pact` (2 puis 3), lue seulement avec l'arme de pacte (`attaquesParActionAvec`, solo et table).
- **Frappe occulte** : réaction aux dégâts (`when.wielding: pact`), `cost.slot.pact` : proposée à la fenêtre des dégâts au niveau des emplacements de pacte libres, (1 + niveau)d8 de force. Une aptitude possédée peut désormais dépenser un emplacement par la fenêtre, comme un sort. À terre : activation enchaînée `follow_up` sur la cible du jet, filtrée « TG ou moins », dite dans les faits du tour solo comme dans le résultat de la table.
- **Buveuse de vie** : trois réactions typées (1d6 nécrotique, psychique ou radiant) qui partagent leur limite (`limit.group`), et « dé de vie » à part : clé de coût réservée `hit_die` (le plus gros dé qui reste), soin 1 dé + CON, au moins 1.
- **Solo** : la phrase (« j'invoque une épée longue de pacte », « je lie ma rapière à mon pacte, dégâts radiants ») dans la chaîne du tour (`turnLoop.ts`) ; la Frappe occulte et la Buveuse de vie passent par la fenêtre des dégâts du solo.
- **Table** (esquisses A + A, choisies le 13 décembre) : carte « Arme de pacte » dans les actions (`CarteArmeDePacte.tsx`, route `actions/pact-weapon` : invoquer, lier, rompre ; type en pastilles) ; l'arme liée porte l'étiquette « Pacte » et sa touche au Charisme (`armeFiche`, `ItemCard`) ; Frappe occulte et Buveuse de vie sont des pastilles de la fenêtre des dégâts, sans écran nouveau.
- **Vérifié** : tests du noyau, du service, de la fenêtre et de l'écran ; le combat solo d'un occultiste de niveau 12 se vérifie à l'écran avec les autres contrôles de l'auteur, en fin de V4. Le relevé se régénère après la fusion (ingestion `Feats` comprise).

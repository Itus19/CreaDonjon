# ☐ V4-137 — Le Pacte de la lame et ses manifestations : arme de pacte, Lame assoiffée, Frappe occulte, Buveuse de vie · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Le relevé donne Pacte de la lame, Lame assoiffée, Lame dévorante, Frappe occulte et Buveuse de vie jouables.
- [ ] Un occultiste de niveau 12 au Pacte de la lame joue un combat solo : trois attaques au Charisme, une Frappe occulte, la Buveuse de vie.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-136.

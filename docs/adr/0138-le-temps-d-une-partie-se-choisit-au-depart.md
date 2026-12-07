# 0138 — Le temps d'une partie se choisit au départ

**Statut** : acceptée (7 décembre 2026, V3.2-184). Fil « Régler l'âge, le calendrier et l'âge du monde ».

**Contexte.** Un monde neuf prenait le calendrier républicain sans qu'on l'ait choisi, et un monde importé d'Azgaar n'avait pas de date du jour. Sans elle, ni l'âge d'un personnage, ni la saison, ni la date de la scène d'ouverture ne se calculent. La durée d'histoire simulée était fixée à 300 ans par l'import.

**Options.** A : garder le défaut et demander de régler l'outil Calendrier avant de jouer. B : changer le défaut, et choisir le temps sur l'écran « Nouvelle partie ».

**Décision.** B. `DEFAULT_CALENDAR` devient le grégorien sans année bissextile ; le républicain reste un modèle. L'écran « Nouvelle partie » écrit le calendrier du monde neuf avec sa date du jour : exacte, tirée au hasard, ou tirée dans une saison, toujours depuis la graine de la partie (même graine, même date). Pour une carte, l'année est l'année présente de la carte, et l'âge du monde (300 à 2 000 ans) est la durée passée à `simulateHistory`. L'import seul (accueil) règle au moins l'année présente.

**Conséquences.** Un monde qui n'a jamais enregistré son calendrier passe au grégorien à la lecture : ses dates gardent leurs numéros de mois, et le jour de la semaine change. Un monde copié garde son temps. Au-delà de quelques siècles, le plafond de 500 événements stockés écarte d'abord les règnes : le moteur d'histoire plus profond est un chantier à part.

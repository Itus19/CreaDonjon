# ☑ V3.2-217 — Les sorts du magicien de niveau 1 se jouent : Orbe chromatique, Simulacre de vie, Détection de la magie, Élémentalisme, Réparation · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Retour de l'auteur (7 décembre), après la création d'un magicien haut-elfe de niveau 1 : « 10 règles de ton personnage ne sont pas entièrement jouables », dont cinq sorts « non évalués ». Le JSON du SRD ne décrit ni l'énergie au choix de l'Orbe chromatique, ni ses rebonds, ni les PV temporaires de Simulacre de vie, ni ce que détecte Détection de la magie ; Élémentalisme et Réparation n'ont aucune conséquence mécanique, mais la fiche ne le disait pas. Une fois fait, chacun se joue en solo par le moteur (ADR 0059) et la fiche est « jouable ».

**À faire.**
- Bloc `effects` : cinq briques facultatives (`grant: "temp_hp"`, `damage_type_choice`, `leap`, `described`, `detect`) ; trois genres de sort de plus (`temp_hp`, `detect`, `described`) dans `spellGenre`.
- `data/srd/spell-effects-2024.json`, fusionné par `ingest-srd.ts` (`mergeSpellEffects`) : l'effet et la montée en puissance de chaque sort, le texte décrit cité du SRD français.
- `castSoloSpell` : l'énergie nommée dans la phrase (sinon choisie par le moteur contre les défenses connues de la cible, et dite) ; le rebond sur deux d8 identiques, sans emplacement de plus ; les PV temporaires ; les auras à portée ; l'effet décrit donné au récit mot pour mot.
- Le type des dégâts d'un sort d'attaque part enfin avec eux : la cible y oppose ses résistances.
- Détection de la magie tient dix minutes : la scène garde le sort ouvert et le tour redit les auras tant que la concentration dure.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Tests du noyau : les genres, le choix de l'énergie, les dés identiques, la cible d'un rebond, la phrase des auras, la durée.
- [x] Tests du service : l'énergie nommée part avec les dégâts ; un rebond vise un autre adversaire sans emplacement ; les PV temporaires vont au lanceur ; les auras sans nom d'objet ; l'effet décrit n'est pas « laissé au récit ».
- [x] Test des données : chaque sort saisi existe, ses briques et sa montée en puissance sont valides, et son genre est celui attendu.
- [ ] À l'écran, après `npm run ingest:srd` : les cinq sorts sortent de l'avertissement « pas entièrement jouables ».

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026. `src/core/rules/spellCastChoices.ts` (énergie, rebond, auras, durée), `spellCast.ts` (genres), `blocks.ts` (briques), `src/server/services/soloSpells.ts`, `spellDetection.ts` (les auras d'une pièce : objets magiques des inventaires, sorts en cours sur les présents), `turnLoop.ts` (type des dégâts, détection tenue), `scripts/ingest-srd.ts`, `data/srd/spell-effects-2024.json`. Écarts : la composante matérielle coûteuse (le diamant de 50 po de l'Orbe chromatique) n'est vérifiée pour aucun sort ; un objet du wiki (pas une fiche de règle) ne rayonne pas, faute de marque « magique ». Les cinq autres règles du magicien : V3.2-218 à 221.

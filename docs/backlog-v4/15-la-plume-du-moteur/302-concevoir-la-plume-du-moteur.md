# ☑ V4-302 — Concevoir la plume du moteur : les briques, leurs contrats, la règle « déduire, jamais inventer » · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le récit sans IA tient aujourd'hui en trois morceaux séparés (les faits écrits en dur, le texte de scène de V4-226, les répliques de V4-229). Une fois le ticket fait, une spec et un ADR disent comment huit briques s'enchaînent pour qu'un tour se lise comme un récit, et ce que chacune reçoit et rend.

**À faire.**
- Écrire `specs/plume-du-moteur.md` : la chaîne du [contexte](00-contexte.md) (fait typé, plan du récit, déductions sensibles, grammaire de tournures, accord, registre, voix, mémoire), avec pour chaque brique son entrée, sa sortie, et un exemple suivi de bout en bout sur trois tours (une arrivée de nuit, un jet raté, un coup en combat).
- Écrire l'ADR « la plume du moteur » : **romancer, c'est déduire**. Un détail sensible (pénombre, brouhaha, odeur de tourbe) n'entre dans le texte que si une cause le porte dans l'état du jeu. Il amende `specs/moteur-de-jeu.md` §7 bis, qui interdisait tout détail d'ambiance.
- Trancher les dépendances, avec licence, taille et raison (`docs/SECURITE.md` §6). Recommandation du contexte : aucune dépendance à l'exécution, la grammaire et l'accord s'écrivent dans `src/core` ; un lexique de formes vérifié contre une source libre pendant le développement seulement. **S'arrêter et demander à l'auteur** si la conception conclut autrement.
- Dire ce qui est gardé tel quel (graine fixe, texte jamais relu comme une donnée, tournures dans `src/i18n/`, épicène d'abord) et ce qui change (le genre connu d'une fiche peut être accordé, le texte de la plume peut être donné à un modèle pour reformulation, V4-317).
- Fixer le format du fait typé (V4-303) et celui d'une tournure (V4-304) assez précisément pour que les deux tickets partent en parallèle.
- Relire les tickets V4-303 à 317 et les corriger d'après la conception.

**Sous-tâches Haiku** : relever les familles de `faits.push` par fichier et par sorte (jet, combat, voyage, commerce, repos, conversation).

**Critères d'acceptation**
- [x] La spec suit trois tours d'exemple de l'état du jeu jusqu'au texte final, brique par brique.
- [x] L'ADR est à l'index, la décision sur les dépendances est écrite avec ses chiffres.
- [x] Chaque ticket du thème cite la section de la spec qu'il code.

**Dépend de.** Rien. Part tout de suite.

**Ce qui a été fait** (30 décembre 2026).
- **La spec** : `specs/plume-du-moteur.md`, seize sections : la chaîne, le contrat de chaque brique (types d'entrée et de sortie), les crans des mesures, les registres et leurs longueurs, les huit façons de prononcer et leur limite de lisibilité, la mémoire en anneau, les cibles du banc, trois tours suivis de l'état au texte.
- **L'ADR 0198**, proposée : romancer, c'est déduire. `specs/moteur-de-jeu.md` §7 bis porte l'amendement.
- **Les dépendances** : aucune, ni à l'exécution ni au développement. Licences relevées : `tracery-grammar` ISC, `improv` MIT, `jsrealb` ISC, `rosaenlg` et ses briques Apache-2.0, Lefff LGPL-LR. Celle de JeuxDeMots n'a pas pu être confirmée : rien n'en est copié.
- **Les tickets recalés** : chaque ticket cite sa section de spec ; V4-305 (temps des verbes, pas de script contre le Lefff), V4-307, V4-311 (anneau de 256, environ 5 Ko), V4-312 et V4-314 (cibles chiffrées).
- **Laissé ouvert** (spec §16) : les poids du plan et les crans sont des valeurs de départ que le banc réglera ; le passé simple n'est pas au lexique.

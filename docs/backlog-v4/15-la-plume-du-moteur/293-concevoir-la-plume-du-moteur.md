# ☐ V4-293 — Concevoir la plume du moteur : les briques, leurs contrats, la règle « déduire, jamais inventer » · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le récit sans IA tient aujourd'hui en trois morceaux séparés (les faits écrits en dur, le texte de scène de V4-226, les répliques de V4-229). Une fois le ticket fait, une spec et un ADR disent comment huit briques s'enchaînent pour qu'un tour se lise comme un récit, et ce que chacune reçoit et rend.

**À faire.**
- Écrire `specs/plume-du-moteur.md` : la chaîne du [contexte](00-contexte.md) (fait typé, plan du récit, déductions sensibles, grammaire de tournures, accord, registre, voix, mémoire), avec pour chaque brique son entrée, sa sortie, et un exemple suivi de bout en bout sur trois tours (une arrivée de nuit, un jet raté, un coup en combat).
- Écrire l'ADR « la plume du moteur » : **romancer, c'est déduire**. Un détail sensible (pénombre, brouhaha, odeur de tourbe) n'entre dans le texte que si une cause le porte dans l'état du jeu. Il amende `specs/moteur-de-jeu.md` §7 bis, qui interdisait tout détail d'ambiance.
- Trancher les dépendances, avec licence, taille et raison (`docs/SECURITE.md` §6). Recommandation du contexte : aucune dépendance à l'exécution, la grammaire et l'accord s'écrivent dans `src/core` ; un lexique de formes vérifié contre une source libre pendant le développement seulement. **S'arrêter et demander à l'auteur** si la conception conclut autrement.
- Dire ce qui est gardé tel quel (graine fixe, texte jamais relu comme une donnée, tournures dans `src/i18n/`, épicène d'abord) et ce qui change (le genre connu d'une fiche peut être accordé, le texte de la plume peut être donné à un modèle pour reformulation, V4-308).
- Fixer le format du fait typé (V4-294) et celui d'une tournure (V4-295) assez précisément pour que les deux tickets partent en parallèle.
- Relire les tickets V4-294 à 308 et les corriger d'après la conception.

**Sous-tâches Haiku** : relever les familles de `faits.push` par fichier et par sorte (jet, combat, voyage, commerce, repos, conversation).

**Critères d'acceptation**
- [ ] La spec suit trois tours d'exemple de l'état du jeu jusqu'au texte final, brique par brique.
- [ ] L'ADR est à l'index, la décision sur les dépendances est écrite avec ses chiffres.
- [ ] Chaque ticket du thème cite la section de la spec qu'il code.

**Dépend de.** Rien. Part tout de suite.

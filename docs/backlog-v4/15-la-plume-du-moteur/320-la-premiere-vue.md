# ☐ V4-320 — La première vue : un lieu, une personne, une créature, un objet se décrivent d'après leur fiche · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §13 ter · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** Un lieu se dit aujourd'hui par deux repères, une personne par son nom. Le moteur en sait bien plus : les traits tirés (V4-31), le métier, la tenue et ce qui est porté à découvert, la sorte et le rang du lieu, son plan, son biome, la taille et l'allure d'une créature. Une fois le ticket fait, la première rencontre a droit à deux ou trois phrases composées de ces données ; les fois suivantes, seulement ce qui a changé.

**À faire.**
- Un fait `premiere_vue` par sorte de chose, avec les données **que le personnage peut percevoir** : rien de caché, rien que sa Perception passive n'aurait pas montré (règle 5, V3.2-81).
- Pour une personne : deux traits marquants parmi ceux de la fiche (les plus rares d'abord), la tenue ou l'objet visible, puis l'air. `portraitDeSecours.ts` existe : le reprendre, ne pas le doubler.
- Pour un lieu : sa sorte et son rang, ce que le plan montre, une touche sensible (V4-307).
- Pour une créature : sa taille, son allure, ce qui la distingue, d'après sa fiche standard (V4-60) ; son nom seulement si le personnage la connaît.
- Ce qui a déjà été décrit se sait par les découvertes existantes ; aucune table nouvelle. À la revoyure, la plume ne redit que le changement (blessure, tenue, foule, saison).
- La page du wiki garde sa description écrite : la plume ne l'écrit pas dans le wiki.

**Sous-tâches Haiku** : compter les traits disponibles par sorte de fiche.

**Critères d'acceptation**
- [ ] Une personne jamais vue est décrite par des traits de sa fiche, et jamais par un trait caché (test).
- [ ] La deuxième rencontre ne redit pas la description (test).
- [ ] Dix personnes tirées au hasard donnent dix descriptions de moules différents (test).

**Dépend de.** V4-304, V4-305 ; V4-31 (fait).

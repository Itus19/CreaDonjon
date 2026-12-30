# ☑ V4-320 — La première vue : un lieu, une personne, une créature, un objet se décrivent d'après leur fiche · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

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
- [x] Une personne jamais vue est décrite par des traits de sa fiche, et jamais par un trait caché (test).
- [x] La deuxième rencontre ne redit pas la description (test).
- [x] Dix personnes tirées au hasard donnent dix descriptions de moules différents (test).

**Dépend de.** V4-304, V4-305 ; V4-31 (fait).

**Ce qui a été fait (30 décembre 2026).**
- `src/core/plume/premiereVue.ts` choisit ce qui se décrit ce tour : deux personnes en entrant, une ensuite, celle à qui l'on parle d'abord. 299 tournures par Fable (`src/i18n/plume/premiereVueFr.ts`).
- Une personne : ses deux traits les plus rares (`partDuTrait`, d'après les poids du tirage ; une taille moyenne ne se dit pas), puis son allure ou ce qu'elle porte à découvert ; l'air vient avec son geste, comme avant. Une créature : sa sorte, sa taille, une chose que son corps laisse deviner. Un lieu : sa sorte, son rang, sa grandeur au plan, ses repères.
- Rien de caché : l'encadré des traits ne sert que s'il est lisible de qui joue ; un objet dissimulé, une créature invisible ou déguisée se taisent ; dans le noir sans lumière, rien ne se décrit, sauf pour un personnage qui y voit : tout est gris, et ni teint, ni yeux, ni couleur de cheveux ou d'étoffe ne se disent.
- Le « déjà vu » tient dans les facettes découvertes (`seen`, `seen:<quoi>`), sans migration, et seulement pour ce qui est bien dans le texte. À la revoyure : une blessure (la moitié des points de vie perdue), un objet nouveau, la saison dehors ; un lieu revu ne redit pas ses repères. La foule se dit à chaque entrée, comme avant.
- Le portrait de secours (`portraitDeSecours.ts`) reste pour le portrait de la page, en une liste ; ici, les mêmes traits se mettent en phrases.
- Traits par sorte de fiche : 9 pour une personne, 3 pour une créature (sorte, taille, cinq distinctions possibles), 3 pour un lieu.

**Ce qui n'y est pas.** Un objet posé ne se décrit pas : le moteur n'en connaît que le nom. Une esquisse non plus : elle n'a pas de fiche, son nom la décrit déjà. Une blessure ne se remarque qu'une fois par personne. Une page dont les traits ne sont qu'en texte libre ne donne pas de description.

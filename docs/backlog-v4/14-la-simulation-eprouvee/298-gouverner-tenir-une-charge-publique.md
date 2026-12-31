# ☑ V4-298 — Gouverner : tenir une charge publique, du conseil de ville au trône · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le personnage élu, nommé, investi d'un fief ou couronné décide avec les leviers que le régime lui donne, et en subit les suites : soutien des groupes, contestation, chute. Un PNJ au pouvoir décide avec les mêmes leviers.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Le bloc Régime (stabilité, emprise, légitimité, groupes d'intérêt), les édits, les réponses aux crises, les successions et les révoltes existent, mais décidés par tirage pour des souverains qui ne sont que des noms. Les lois à gagnants et perdants et la contestation sont codées par V4-277.

**Travail.**
- Obtenir la charge : élection, nomination, achat, héritage, fief reçu, usurpation, selon les axes du régime (V4-276).
- Les leviers : les lois et édits de V4-277, l'impôt et la dépense de V4-283, les nominations ; ce qu'on décide seul et ce qu'il faut faire passer (assemblée, conseil, veto).
- L'effet attendu d'une décision, calculé avant de trancher, sur les mêmes tableaux que la simulation.
- Perdre la charge : fin de mandat, vote, révolte, coup, disgrâce.
- Le souverain PNJ remplace son tirage par un choix calculé sur ces leviers. **Cela change les histoires : attend le banc V4-262 et la table V4-263.**

**Critères d'acceptation.**
- [x] Une loi prise par le personnage produit les mêmes effets que la même loi prise par un PNJ (test).
- [x] Un prince qui décrète contre trois groupes voit la contestation monter selon l'échelle de V4-277.
- [x] Le banc d'histoire reste dans ses fourchettes, ou l'écart est expliqué.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.4 à §12.7, §12.10. **Un seul mécanisme pour un PNJ qui règne** : son choix calculé est la décision qui penche de `specs/histoire-du-monde.md` §33 (V4-268), pas un second tirage. ADR 0213.

**Dépend de.** V4-293, V4-277, V4-262, V4-263.

**Ce qui a été fait** (31 décembre).
- `src/core/fonctions/gouverner.ts` : les règles, sur les tables de V4-277. La loi du personnage se pose sur la page de la ville comme celle d'un PNJ ; un test compare les deux pages et les groupes, et vérifie que l'effet annoncé est celui que la contestation compte.
- **Obtenir une charge**, par la voie que suit la ville : l'élection et l'entre-soi (on brigue, on fait campagne une saison par quatre gestes, le vote se calcule), le sort, l'épreuve, l'achat, le signe des dieux, la faveur ; un fief se donne à qui est renommé en bien ; un trône de naissance ne se demande pas, il se prend quand la capitale se soulève (raté, c'est une sédition).
- **Décider** : une loi par saison. Au trône d'une seule personne, on décrète ; ailleurs on propose, et le vote dit combien de voix il manquait et qui a pesé contre. L'impôt, la dépense, les corvées, la garde, la main du juge et les faveurs se règlent.
- **Les suites** : la colère monte d'un degré par an par l'échelle de l'histoire. On cède, on achète les meneurs, ou l'on envoie la garde (qui échoue si elle est faible). Une promesse trahie, une répression, des faveurs découvertes usent la légitimité.
- **Perdre la charge** : fin de mandat remise au vote, révocation, révolte, coup, faveurs découvertes, départ.
- Les lois de trône entrent dans l'histoire au pas de l'année (`loisDEtat`, `ecrireLePouvoir`).
- En jeu : `services/gouverner.ts`, une phrase fermée, et la carte « Ce que tu gouvernes » du volet Réputation. Pas de migration.

**Le banc d'histoire.** Il ne bouge pas : le choix calculé des souverains PNJ existait déjà (V4-268), et la conception demande un seul mécanisme. Rien de ce ticket ne s'exécute dans une histoire sans personnage au pouvoir.

**Choix maison.** Un mandat dure deux ans ; une charge s'achète deux ans de ce qu'elle rapporte ; une chance sur huit au sort ; un seul essai par an ; trois appuis et trois promesses au plus ; une demande qui coûterait au groupe qui la fait n'est pas proposée ; sa loi l'emporte sur celle que le MJ avait écrite, tant qu'il règne.

**Limites.** Pas de chemin par le mariage ou la parenté vers un trône, ni par une bande qui prend une ville. Nommer quelqu'un, signer un pacte et déclarer la guerre ne se font pas encore. L'assiette de l'impôt ne se change pas. Donner à boire n'est jamais jugé illicite. Les autres villes de l'État ne voient une loi qu'à la fin de l'année, et la frise garde le nom de la maison régnante. Le tableau complet est V4-300. Pas encore joué dans une vraie partie.

# ☐ V4-344 — Les savoirs voyagent et se perdent : porteurs, ruines, magie courante (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Comment un savoir passe, se perd et revient au fil de l'histoire, et ce que la magie courante change (`specs/societes.md` §8.4 à §8.7), dans la couche `reponses`.

**Lignes directrices** (Fable, 30 décembre). Un porteur par commit :
1. Un savoir secret (`state`, `guild_secret`) ne passe plus par le voisinage.
2. Les huit autres porteurs, chacun branché sur le fait qui existe (exil, captifs, union, pacte, école, conquête, temple, livre) ; événement `knowledge_passed`.
3. La perte : « il ne sert plus » après vingt ans ; le départ de ceux qui le tenaient ; en `vivants`, le doublement de l'usure dans une ville dépeuplée vaut 1.
4. La ruine garde un savoir ; `knowledge_recovered`.
5. La magie courante : le rappel d'un mort devant la succession et la loi, la vérité contrainte devant qui juge ; le message au loin attend V4-287.
6. **La mesure** : le nombre moyen de savoirs par ville, par siècle, sur dix graines ; et combien de fois un savoir chasse un souvenir des huit places.

À ne pas faire : laisser un savoir entrer là où ce qu'il exige manque ; relever `TRACES_MAX` sans la mesure et sans l'accord de l'auteur.

**Critères d'acceptation**
- [ ] À graine fixe, un secret de guilde ne passe à une voisine que par un porteur, cause au journal.
- [ ] Le nombre moyen de savoirs par ville ne croît pas sur les trois derniers siècles (dix graines) ; le chiffre est écrit.
- [ ] Le pas de `reponses` ne monte pas de plus de 5 %.

**Dépend de.** V4-343 ; V4-279 pour le porteur « pacte ».

**Ce qui a été fait** (à remplir à la clôture).

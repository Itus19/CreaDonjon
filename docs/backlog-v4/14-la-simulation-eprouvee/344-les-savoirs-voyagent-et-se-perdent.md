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
- [x] À graine fixe, un secret de guilde ne passe à une voisine que par un porteur, cause au journal.
- [x] Le nombre moyen de savoirs par ville ne croît pas sur les trois derniers siècles (dix graines) ; le chiffre est écrit.
- [ ] Le pas de `reponses` ne monte pas de plus de 5 %.

**Dépend de.** V4-343 ; V4-279 pour le porteur « pacte ».

**Ce qui a été fait.**

*Premier lot (porteurs, pertes, ruines ; points 1 à 4 et 6).* Le noyau (`worldgen/savoirs.ts`) dit ce que chaque porteur emporte (`portePar`) : le voisinage, ce que tout le monde sait et, à demi-chance, ce qu'un métier sait ; l'exil, tout ; des captifs, un métier ou un secret de guilde ; une union, un secret de guilde ; un pacte et une conquête, un savoir d'État ; une école, tout ce qui n'est pas gardé ; un temple, ce que tient le clergé. Qui tient un savoir dans une ville de l'histoire se lit dans `sim/detenteurs.ts` (forme de la ville, qui possède ses secteurs, quartier d'un peuple venu d'ailleurs), une fois par année et par ville. Les porteurs sont branchés sur ce qui existe : l'exode et la diaspora (exil), la persécution (les savoirs de ce peuple partent avec lui, `knowledge_lost` « ceux qui le tenaient sont partis »), la prise d'une ville là où la loi admet les captifs de guerre, les pactes d'union, de commerce et de tutelle entre capitales, les mœurs du conquérant, l'école (une ville à deux étapes) et le temple (une ville de la même foi, d'un point tiré de la carte). Chaque passage écrit `knowledge_passed` avec sa cause. Un savoir dont ce qu'il exige manque depuis vingt ans se perd (`knowledge_lost` « il ne sert plus ») ; le doublement de l'usure dans une ville dépeuplée vaut 1 au réglage vivant ; la ruine d'une ville garde le plus vif de ses savoirs, et une ville refondée qui peut le tenir le retrouve (`knowledge_recovered`). Tout est sous le réglage `savoirs` vivant : au réglage simple, l'histoire est identique à l'octet (dix graines d'Anteau, mille ans).

*La mesure* (Anteau, dix graines, mille ans, savoirs et travail vivants) : savoirs par ville, moyenne par siècle, 0,10 · 0,19 · 0,30 · 0,49 · 0,67 · 0,82 · 0,86 · 0,87 · 0,61 · 0,74 ; les trois derniers siècles ne croissent pas. Un savoir chasse un souvenir des huit places de 6 à 27 fois par histoire (14 en moyenne). Entre 330 et 960 passages par histoire, presque tous par l'école ; une à quatre pertes.

*Le coût* : le pas de `reponses` passe de 210 à 260 ms sur mille ans d'Anteau au réglage vivant (+25 %, soit 50 ms ; le pas entier ne bouge pas au-delà du bruit, 4,5 s). Le troisième critère ne passe donc pas encore : chaque ville ne relit l'école, le temple et l'usage qu'une fois en vingt ans, qui tient un savoir ne se lit qu'après le tirage, et le reste tient à ce que les villes savent davantage. Au réglage simple, rien ne change.

*Pas faits dans ce lot* : le livre comme porteur (il attend V4-345, qui fabrique le livre) ; le départ d'une guilde ou d'un clergé (seul le départ d'un peuple persécuté est branché) ; la magie courante (point 5), au lot suivant.

# ☑ V4-344 — Les savoirs voyagent et se perdent : porteurs, ruines, magie courante (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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

*Pas faits dans ce lot* : le livre comme porteur (il attend V4-345, qui fabrique le livre) ; le départ d'une guilde ou d'un clergé (seul le départ d'un peuple persécuté est branché).

*Second lot (la magie courante, point 5).* Une ville a une magie courante quand ses mages sont connus (`MAGIE_CONNUE`, la place « connue » ou « partout ») et que la loi ne l'a pas bannie (`magieCourante`, `magieCouranteDeLaVille` dans `worldgen/savoirs.ts`). Au réglage `savoirs` vivant :
- **Rappeler un mort** : à la mort d'un souverain, sa capitale tente de le rappeler, une fois par règne, si y rappeler un mort est au plus « mal vu » ; le rappel réussit (et le mort l'accepte) quatre fois sur dix là où la magie est connue, six fois sur dix là où elle est partout. Le règne continue de trois à dix ans, la succession attend ; le journal écrit `ruler_raised` (sur la frise : « … rappelé d'entre les morts »). Mesuré sur trois graines d'Anteau, mille ans : 4, 72 et 43 rappels pour 837, 630 et 347 fins de règne. Sur la page, là où le rappel n'est pas mis au ban, la loi dit que tuer quelqu'un qu'on rappelle se juge comme des coups (`meurtreDuRappele`, dit dans la phrase de la garde).
- **La vérité contrainte** : le privilège de l'argent devant le juge tombe (qui vit richement n'y achète plus son jugement ; celui de la naissance ne tient pas au témoignage et reste) ; la torture pour savoir est jugée plus durement (+0,2 de réprobation), sur la page comme dans la simulation (les scandales).
- La page le sait par un drapeau `knowledge` du résumé, écrit seulement au réglage vivant : les mondes au réglage simple et les histoires d'avant ne changent pas. Identique à l'octet au réglage simple (dix graines).
- *Pas faits* : l'héritage qui attend sept jours (il n'existe pas encore d'héritage en jeu pour l'attendre) ; le message au loin attend V4-287, comme prévu.

*Le coût, repris avec V4-233* (31 décembre, même machine, meilleur de cinq passages) : le pas de `reponses` sans les savoirs vivants 212 → 162 ms, avec eux 306 → 227 ms, histoires identiques. Avec les savoirs, il coûte donc aujourd'hui 7 % de plus que le pas d'avant l'allègement sans eux, mais encore 40 % (65 ms sur mille ans) de plus que le pas d'aujourd'hui sans eux : ce qui reste est le travail lui-même, des villes qui savent davantage et des écoles qui envoient au loin.

*Troisième lot* (31 décembre), toujours au réglage `savoirs` vivant ; l'histoire au réglage simple reste identique à l'octet :
- **Le message au loin** : deux capitales dont les mages sont connus et que la loi n'a pas bannis se parlent dans la journée (huit heures, `HEURES_DU_MESSAGE`), sans route ni saison ; le reste du pays l'apprend par ses routes, depuis sa capitale (`heuresDesNouvelles`). Aucune lecture de plus : les pages des villes étaient déjà lues.
- **Une guilde ou un ordre de temple qu'on chasse** (le prince le dissout, le vainqueur n'en veut pas) emporte ses savoirs chez la voisine la plus accueillante, si elle peut les tenir ; la ville les perd (`knowledge_lost` « ceux qui le tenaient sont partis », sa cause au journal). Une institution qui s'éteint de misère ou d'oubli laisse son savoir sur place. Mesuré sur quatre graines d'Anteau, mille ans : 6 à 13 savoirs partis ainsi par histoire, contre 0 ou 1 avant ; savoirs par ville au présent, 0,39 · 0,61 · 0,49 · 0,90 avant, 0,37 · 0,59 · 0,48 · 0,86 après.
- *Écarté* : l'héritage qui attend sept jours. Ce que possède un personnage se compte en jeu par saison (V4-294) : une semaine n'y change aucun compte.
- *Le livre* reste un porteur du jeu seul (V4-345).

*Coût accepté par l'auteur (1er janvier 2027)* : le troisième critère (le pas de `reponses` à 5 % près) n'est pas tenu, 65 ms de plus sur mille ans au réglage vivant ; l'auteur accepte ce coût et clôt le ticket.

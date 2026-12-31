# ☑ V4-357 — Le danger, l'écologie et le temps du donjon (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Peupler les niveaux, placer les trésors et faire passer le temps (`specs/histoire-du-monde.md` §32.4, §32.6, §32.7).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. Le danger par niveau : `mesuree` (le budget de rencontre, la règle d'aujourd'hui) et `monde` (l'indice du lieu, lu en rang) ; les signes à l'entrée de chaque niveau.
2. Le fond, par genre ; un à trois groupes par niveau, leurs cinq rapports lus dans une table, leur besoin.
3. Les trésors placés d'après l'histoire, bornés par tranche ; vérifier si le ruleset porte des tables de trésor, sinon une borne en données.
4. Le repeuplement recalculé au retour ; le niveau scellé ; les traces d'une autre compagnie d'après l'issue de sa quête (V4-354).
5. La créature fuie : l'écart « alertée », l'embuscade, le départ avec ce qu'elle gardait.

À ne pas faire : écrire un chiffre de règle ; inventer un artefact hors de V4-51.

**Critères d'acceptation**
- [x] En `mesuree`, aucune rencontre ne dépasse le niveau du personnage, comme aujourd'hui.
- [x] En `monde`, chaque niveau dangereux a son signe.
- [x] Un niveau vidé puis revu donne le même repeuplement à la même date.

**Dépend de.** V4-356 ; V4-240 (fait).

**Ce qui a été fait** (31 décembre). Noyau pur, aucune migration. Tout est dans `src/core/worldgen/history/donjons/`.
- **Le danger** (`danger.ts`) : au réglage `mesuree`, le budget des règles au niveau du personnage, faible au premier niveau, modéré ensuite, élevé au fond ; un lieu d'un seul niveau garde la difficulté tirée d'hier. Au réglage `monde`, un rang de guilde par niveau, qui ne regarde pas qui entre, et un signe à l'entrée (`ALERTES`) partout où quelque chose vit. Les créatures viennent du ruleset ; qui mène un groupe est à la mesure du rang, quand le ruleset l'a.
- **Qui vit là** (`ecologie.ts`) : l'occupant du §19 au premier niveau, ce que garde le fond au dernier, un à trois groupes, une table fermée de leurs quinze rapports, et le besoin de ceux qui pensent, déduit de leurs voisins.
- **Les trésors** (`tresors.ts`) : tant de journées de travail pour tant de gens, au gage des règles, à la place que l'histoire leur donne. **Le ruleset ne porte pas de table de trésor** (vérifié, SRD 5.2.1) : le total d'un lieu est borné à cinq primes de guilde du rang le plus dangereux.
- **Le temps** (`retour.ts`) : un niveau vidé se repeuple après une saison (`vif`) ou une année (`lent`), d'après les menaces et les bandes d'alentour, jamais derrière une porte fermée. Une compagnie rivale (V4-354) laisse des portes forcées jusqu'à son rang, et ses morts au niveau d'après. Ce qui a fui attend au passage le plus étroit, ou s'en va avec ce qu'il gardait.
- **L'assemblage** (`vie.ts`) : `niveauVivant` rend le niveau du jour ; `piecesDuNiveau(niveau, vivant)` n'en dit que ce qui se voit.
- Deux réglages du monde, `letalite` et `repeuplement` ; l'écart `alerted` ; le niveau du personnage à sa première entrée, gardé pour que les trésors et les créatures ne changent plus ensuite.

**Mesuré** (Anteau, trois histoires de 1 000 ans, réglages `profonds`, `nombreux`, `monde`, 950 niveaux) : un niveau vivant se déduit en 0,1 ms en médiane, 2,5 ms au pire. Total des trésors d'un lieu profond, en médiane : 1 074 po pour une ville morte, 4 000 pour un tombeau, 27 000 pour un antre.

**À savoir.**
- **Rien n'est encore branché en jeu** : c'est V4-359, qui appelle `niveauVivant` à l'entrée.
- La trace d'une compagnie revenue se lit pendant les soixante jours où la scène garde son affiche ; une compagnie perdue, jusqu'à ce qu'on la retrouve.
- « La faune du biome » ne se compte pas : sans menace ni bande alentour, un niveau vidé reste vide environ une fois sur deux.
- Ce que portait une compagnie perdue vaut la prime de son rang, et s'ajoute à la borne du lieu.
- Les rangs par genre, les parts, les durées et les bornes sont des choix maison, à régler en partie réelle.

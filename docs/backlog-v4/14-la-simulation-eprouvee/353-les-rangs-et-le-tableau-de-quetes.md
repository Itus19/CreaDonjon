# ☑ V4-353 — Les rangs et le tableau de quêtes (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner un rang aux quêtes et aux gens, et tirer le tableau du monde (`specs/societes.md` §11.5, §11.6).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `RANGS` en données (sept clés, trois jeux de libellés dans `messages/`), points, seuils, épreuves.
2. `rangDeLaQuete(fait)` d'après le facteur de puissance ou le DD ; les étapes d'une menace donnent E, D, C, B.
3. `rangDe(personnage)` **déduit** des faits au journal de la partie ; `rangDuPnj` tiré à graine fixe ; `rangDeLaCompagnie` (le deuxième plus haut).
4. `tableauDe(maison)` : vue calculée, douze genres, chacun bâti sur une quête existante (`construireQueteProposee`), avec son commanditaire et sa bourse (V4-351).
5. Deux vérifications d'étape nouvelles : `band_broken`, `convoy_arrived`. **S'arrêter et demander** si le bloc de quête doit changer de version.
6. Caution, échec, abandon, mise à l'épreuve, plaque brisée ; ce que chaque rang ouvre, selon le statut.

À ne pas faire : garder un rang ; un générateur de quêtes hors du monde ; laisser un modèle fixer un rang ou une somme.

**Critères d'acceptation**
- [x] Chaque affiche d'un tableau cite le fait dont elle sort ; un monde sans menace ni route a un tableau presque vide.
- [x] Le rang du personnage se recalcule du journal ; annuler un tour le fait redescendre.
- [x] Une quête de rang C n'est pas donnée à une compagnie de rang E.

**Dépend de.** V4-352, V4-351.

**Ce qui a été fait** (31 décembre, sans migration).
- **Les rangs** (`rules/rangs.ts`) : sept clés, trois jeux de libellés dans `messages/`, points, seuils, épreuves, pyramide des PNJ, droits par rang et par statut. Rien n'est gardé.
- **Le registre** (`rules/registreDeGuilde.ts`) : le rang se relit dans le journal. L'inscription, une affiche prise et son issue sont les seuls faits écrits. La relève d'un personnage mort n'hérite pas de sa plaque.
- **Le tableau** (`rules/tableauDeQuetes.ts`, lu par `services/tableauDeGuilde.ts`) : douze genres, chacun avec son fait, sa bourse, son délai. Une affiche liée à une menace ou à une intrigue la suit jusqu'au bout.
- **Dans la partie** : « je m'inscris à la guilde » (une semaine de vie modeste), « je lis le tableau de la guilde », « je décroche l'affiche du convoi ». Le comptoir avertit ou refuse. La caution sort à l'acceptation, revient avec la prime, se perd à l'échec et à l'abandon. Une plaque gagnée se dit aussitôt.
- **À un panneau de village**, personne ne tient de registre : ni plaque, ni caution, ni points, ni refus.
- **Où la guilde a une maison**, la prime de la ville passe par son tableau, au rang de la menace.

*Mesuré* sur la carte d'Anteau (guilde « partout », 1 500 ans, 116 maisons) : de 0 à 4 affiches par maison, sans compter les menaces, les intrigues et les gens, qui naissent en partie. Surtout des bandes, des lieux à reconnaître et des bêtes.

*Écarts, dits ici.*
- **Une troisième vérification d'étape**, `guard_held` (rester en ville jusqu'à la fin de la fête) : aucune ne disait « le délai est passé et l'on était là ». Le bloc de quête ne change pas de version.
- La prime d'une ville est une pièce d'argent par tête, à la mesure de sa richesse : son trésor n'est pas dans son présent (choix maison).
- L'inscription ne demande que l'argent et le nom, ni garant ni épreuve de rang E.
- Un convoi se constate à l'arrivée dans sa ville : y aller sans lui suffit. Aucun accord de ravitaillement ne courait dans l'essai sur Anteau, donc aucune escorte : elles seront rares.
- L'affiche `rescue`, la personne qui observe l'épreuve du rang C et le rang d'une compagnie attendent V4-354 ; pour l'heure, le personnage est seul.
- L'application des droits (portes, crédit, lit à la salle), le choix du jeu de libellés, l'onglet et les lieux dans le plan attendent V4-355.
- Pas encore joué dans une partie réelle.

# ☑ V4-334 — Le travail en jeu : gagner sa vie selon la ville, être reçu par une guilde, recevoir un secours (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que le personnage voit et peut faire du régime de travail, avec les mêmes règles pour les PNJ (`specs/societes.md` §5.10, §5.11).

**Lignes directrices** (Fable, 30 décembre).
1. `travail` de `condition.ts` se lit sur le lien du secteur de la personne ; qui perd son revenu passe par `secoursDe` avant les pentes.
2. Le bloc « Ville » dit en une phrase comment on travaille ici et les portes du secours ; l'offre de travail dit le lien et le prix avant qu'on accepte.
3. Les gages de V4-97 fois le facteur de la ville.
4. Être reçu·e par une guilde : un ouvrage montré (jet posé par le moteur), un droit d'entrée ; exercer sans droit est le délit de la politique `licensed`.
5. `putting_out` : de l'ouvrage à la pièce chez un marchand.
6. Les communes : rien sans en être ; on en devient par l'union, l'adoption ou l'accueil.
7. Les portes du secours ouvertes au personnage aux mêmes conditions.
8. La monture et la bête de compagnie comme biens (vol, héritage, saisie).

L'écran est délégué à Sonnet après esquisses. Aucun montant ne vient d'un modèle.

**Critères d'acceptation**
- [x] Dans les quatre villes du §5.12, le personnage peut gagner sa vie comme la spec le décrit (un test de bout en bout par ville).
- [x] Un PNJ qui perd son travail passe par la même fonction de secours que le personnage.

**Dépend de.** V4-332 ; V4-97, V4-221.

**Ce qui a été fait** (31 décembre 2026).

Rien ne change au réglage `simple` de « Le travail » (dix graines comparées, identiques). Aucune migration.

- **La page de la ville** porte le régime de chaque secteur (`history_present.labour`, écrit par `sim/travailDuPresent.ts`), lu par `worldgen/travailEnVille.ts` : ce que le MJ écrit l'emporte. Le bloc « Ville » a deux lignes, « Travail » et « Secours », et son éditeur deux champs par secteur (à qui, comment).
- **Les règles** (`rules/metier.ts` ; état dans le champ facultatif `metiers` de la scène, défait par « Annuler ce tour ») : l'emploi à gages, à son compte, à la pièce, pour la commune, ou sans en avoir le droit ; la guilde (un ouvrage DD 15 et un droit), le permis (le droit seul), l'accueil par la commune ; le secours.
- **En jeu** (`services/metier.ts`) : « Je cherche du travail » dit ce qui s'offre, le lien et le prix, avant qu'on accepte ; chaque minuit paie ; travailler sans droit expose au délit de contrebande, déjà jugé par la loi du lieu.
- **Les PNJ** (`condition.ts`) : leur place est stable, précaire ou perdue selon le lien de leur secteur ; qui n'a plus de revenu passe par `secoursDe`, la fonction du personnage, et le manque pèse moins sur ses choix. La plume du MJ le lit.
- **L'écran** : la carte « Ton travail » du volet « Ta réputation », avec `CarteAGestes`. Pas d'esquisse : la forme existait.
- **Essais** : un de bout en bout par ville du §5.12 (`services/metier.test.ts`), la page et la condition (`travailEnVille.test.ts`).

**Choix maison.** Cinq journées par ouvrage à la pièce ; dix journées de métier pour le droit d'entrée ; trente jours avant de remontrer un ouvrage, trente nuits avant l'accueil ; cinq absences et la place est prise ; une semaine de secours à la fois, à qui a moins d'une semaine de vie modeste ; un dixième par jour, fois le zèle de la garde, d'être vu sans droit. Tous sont à régler au jeu.

**Limites.** La monture et la bête sont des lignes d'inventaire, qui se vendent et s'héritent déjà ; leur saisie pour dette vient avec V4-335. La commune n'exige pas encore qu'on mette au pot ce qu'on gagne dehors. À Kharsel, sortir du sel sans la régie reste l'affaire du marché noir (V4-88). Pas encore joué dans une vraie partie.

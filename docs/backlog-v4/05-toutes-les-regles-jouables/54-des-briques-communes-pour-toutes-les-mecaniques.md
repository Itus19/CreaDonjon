# ☐ V4-54 — Relire toutes les mécaniques et les ramener à des briques communes · `L` · sans modèle IA · Modèle conseillé : Opus (analyse et tickets, sans code livré)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Pour que toutes les règles soient jouables, le moteur doit savoir exprimer chaque effet. L'auteur demande (9 décembre, fil « Compléter les règles personnelles 2024 ») de relire tous les effets et toutes les mécaniques, ceux du SRD comme ceux du Manuel ajoutés par V4-53, pour lister ce qui manque à l'application. Il veut surtout **standardiser au maximum** : pas un élément de code par aptitude, mais un petit nombre de briques communes que les règles combinent. Une fois le ticket fait, on a le catalogue de ces briques, on sait combien de règles chacune débloque, et les tickets de moteur sont écrits dans l'ordre du plus utile.

**À faire.**
- **Lire d'abord** `specs/editeur-de-fiche.md` §1 et §2 (lignes directrices de Fable) : le vocabulaire commun proposé est celui des déclencheurs et des activations, étendu. Ce ticket le confirme ou l'infirme par les comptes.
- **Partir de l'existant** : le vocabulaire de briques de `docs/etude-regles-jouables.md` (« Le vocabulaire de briques », « Les briques manquantes, classées »), `specs/regles-blocs.md` §3 et §5, et les briques que le moteur sait déjà jouer (`src/core`, `data/srd/playable-2024.json`, `spell-effects-2024.json`, `triggers-2024.json`). Le relevé `docs/couverture-srd.md` donne la couverture actuelle.
- **Un échantillon de chaque famille, pas tout le corpus** (relecture du 9 décembre). Le corpus compte environ 1 700 fiches au SRD et 300 personnelles, et V4-55 à V4-60 découpent déjà chacun **toute** leur famille : le faire ici aussi le ferait deux fois. Ce ticket découpe un échantillon par famille, comme l'étude l'a fait sur 39 règles (de l'ordre de trente fiches par famille, choisies pour leur variété : sorts, dons et aptitudes, sous-classes, espèces, objets magiques, monstres, états), SRD et contenu personnel. Il en tire le catalogue et les comptes ; chaque ticket de famille le complète ensuite avec son découpage entier.
- **Découper chaque règle de l'échantillon en briques**, selon la méthode de l'étude. Quelques familles attendues, pour donner l'idée sans les figer :
  - une réserve qui se recharge (au repos court, au repos long, à l'Initiative) ;
  - un déclencheur : touché, a subi des dégâts, début ou fin de tour, jet de sauvegarde raté, créature réduite à 0 PV ;
  - une aura ou une émanation centrée sur une créature ;
  - un dégât en plus sur un coup, une fois par tour ;
  - relancer un dé, ou traiter un résultat bas comme un minimum ;
  - un état infligé, avec un jet de sauvegarde pour en sortir ;
  - des PV temporaires ;
  - une formule de CA ;
  - une attaque supplémentaire ;
  - un déplacement forcé ou une téléportation ;
  - une créature invoquée dont le profil suit le niveau du sort ;
  - une liste de sorts toujours préparés ;
  - un choix qui change au repos ;
  - une forme qui se transforme.
  Chaque nouvelle brique doit servir à plusieurs règles. Suivre la règle des trois (`CLAUDE.md`) : on ne crée une brique qu'au troisième cas concret, sinon la règle reste un choix contraint ou une table.
- **Les phases d'un tour** : noter pour chaque brique si elle demande une action, une action bonus, une réaction ou rien. Croiser avec l'état des phases relevé par V4-30.
- **Ce qui va dans Git, et ce qui n'y va pas** :
  - Dans Git, un document `docs/briques-de-regles.md` : chaque brique, sa forme, l'état du moteur (existe, partielle, manque), le nombre de règles qui l'utilisent, et des exemples tirés du SRD seulement. C'est **le seul catalogue** : `docs/etude-regles-jouables.md` reste l'étude d'origine, et le relevé de V4-30 y renvoie.
  - Hors de Git : le découpage règle par règle du contenu personnel vit dans `data/personnel/decoupage-briques.md`, comme `etude-regles-maison.md` aujourd'hui.
- **Les tickets de moteur** : un ticket par brique manquante, ou par petit groupe de briques voisines, dans ce thème, aux numéros libres suivants. Les classer par nombre de règles débloquées. Chaque ticket dit quelles règles il rend jouables. Tests d'abord dans `src/core`.
- Soumettre l'ordre à l'auteur avec le résumé : combien de briques en tout, combien existent, combien manquent, et ce que les cinq premières débloquent.

**Sous-tâches Haiku** : compter les règles par brique ; vérifier que `docs/briques-de-regles.md` ne cite aucune règle hors SRD.

**Critères d'acceptation**
- [ ] Chaque règle de l'échantillon est découpée en briques. Une règle qu'aucune brique n'exprime est listée avec la raison. L'échantillon couvre toutes les familles.
- [ ] `docs/briques-de-regles.md` existe, sans contenu hors SRD, avec les comptes par brique.
- [ ] Le nombre de briques reste petit devant le nombre de règles. Le document donne le rapport.
- [ ] Les tickets de moteur sont écrits et classés. L'auteur a validé l'ordre.

**Dépend de.** V4-53 pour la part personnelle de l'échantillon ; la part SRD peut commencer tout de suite. Partage du travail avec V4-30 : là-bas le relevé par classe, les phases d'un tour et les actions communes ; ici les briques, et les tickets de moteur. Alimente V4-61 (le vocabulaire unique dans le noyau), qui passe avant V4-55.

**Ce qui a été fait** (à remplir à la clôture).

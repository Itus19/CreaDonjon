# ☑ V4-116 — Le monde répond aux sorts : objets, illusions, voyage lointain · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Treizième du classement de V4-54, environ 70 règles, hors combat pour la plupart. Trois briques qui demandent au modèle du monde de répondre : un effet sur un objet (ouvrir une serrure, réparer, verrouiller, contenir : Déblocage, Réparation, Sac sans fond), une illusion posée dans la scène qu'on perce par un test (Image silencieuse, Illusion mineure), et un voyage vers un lieu lointain (Téléportation, Changement de plan, Mot de retour). Le cap (`docs/CAP.md`, la liberté d'abord) les rend utiles au solo ; elles sont dernières parce que chacune touche un système du monde, pas parce qu'elles comptent peu.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **G1, l'effet sur un objet du monde** : ouvrir, verrouiller, réparer, briser, contenir, sur un objet de la scène ou de l'inventaire (`inventory`, les serrures et portes de la scène). Les objets qui contiennent (Sac sans fond) gardent leur poids propre dans l'encombrement (`encumbrance.ts`).
- **G2, l'illusion à percer** : un objet de scène marqué « illusion », qui bloque la vue ou trompe, avec un DD ; un test d'Investigation (action Étudier, V4-90) la perce ; toucher la traverse. Ce que voit le joueur ne dit pas que c'est une illusion avant qu'il la perce (règle 5).
- **G3, le voyage lointain** : déplacer le groupe vers un lieu connu (selon la familiarité, avec la table d'erreur de Téléportation, G4 de V4-114) ou vers un autre plan, par le système de voyage (ADR 0139), sans le temps de route.
- Exemples à faire passer en test : Déblocage, Image silencieuse, Téléportation, Sac sans fond.

**Sous-tâches Haiku** : lister les sorts du SRD d'illusion, d'objet et de voyage.

**Critères d'acceptation**
- [x] Déblocage ouvre une porte verrouillée de la scène.
- [x] Une Image silencieuse trompe un PNJ jusqu'à ce qu'il réussisse son test ; le joueur ne la voit pas marquée comme illusion.
- [x] Téléportation déplace le groupe vers un lieu connu, avec le risque d'erreur de la table.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61, V4-114 (table tirée). S'accorde avec V4-90 (Étudier) et le voyage (ADR 0139).

**Ce qui a été fait** (17 décembre 2026, sans migration, sans écran neuf).
- **Noyau** : `objetDuMonde.ts` (G1 : ouvrir une fermeture à la fois, Verrou magique qui résiste à toute ouverture sans magie et que Déblocage réprime 10 minutes, réparer, briser ; le nom de l'objet est celui du DD fin, `nomDeLaChose`), `illusion.ts` (G2 : trompe jusqu'à une Étude réussie contre le DD des sorts, toucher une image la perce, ce que perçoit une créature ne dit « illusion » qu'une fois percée, les PNJ méfiants examinent une fois), `voyageLointain.ts` (G3 : la table Résultat de téléportation du SRD 5.2.1, incidents à 3d10 de force relancés, déviation 2d12 × 1,5 km au d8, familiarité d'après les visites). « Contenir » est une cible de modificateur `contain.lb` lue par l'encombrement (`poidsPorteAvecContenants`).
- **Vocabulaire commun** : effets `object_effect`, `create_illusion`, `travel_far` dans le `zEffect` ; genre de sort `world`.
- **SRD saisi** : Déblocage, Verrou magique, Réparation, Illusion mineure, Image silencieuse, Image majeure, Téléportation, Changement de plan, Mot de retour (`spell-effects-2024.json`) ; Sac sans fond (`objets-2024.json`).
- **Solo** (`mondeRepondAuxSortsSolo.ts`) : au lancer, la porte nommée s'ouvre ou se verrouille dans la scène (`scene.objetsDuMonde`), l'illusion est posée (`scene.illusions`), Téléportation mène à la ville de la carte nommée (la scène change de lieu, la route en cours est abandonnée), Mot de retour désigne puis rejoint son sanctuaire. À chaque tour : les illusions expirent (durée, concentration), le personnage examine ou touche une illusion, les PNJ méfiants l'examinent. Le DD fin d'une serrure lit la scène (déverrouillée : DD 5 ; sous Verrou magique : aucun jet, le tour est refusé avant tout dé, « Sous Verrou magique, cela ne s'ouvre pas sans magie »). Le Sac sans fond garde son poids propre dans l'encombrement.
- **Complété avant fusion (choix de l'auteur, « Compléter d'abord »)** : l'issue « impossible » du Verrou magique ci-dessus (`fineDc.ts` serveur, refus `magic_lock`) ; ranger un objet dans le Sac sans fond par la phrase en solo (« je range la corde dans le sac sans fond », « je sors la corde du sac » : `contenants.ts` au noyau, `sacSansFondSolo.ts`) ; au-delà de 500 lb le sac et son contenu sont perdus, un sac sans fond rangé dans un autre détruit les deux (SRD 5.2.1). Le volume (64 pieds cubes) n'est pas compté.
- **Après fusion** : import des sorts et des objets magiques (`--only=Spells,Magic-Items`), relevé de couverture régénéré, Project status republié.
- **Limites → V4-196** : la table (esquisses), l'onglet Sac (ranger d'un geste, esquisses), les autres plans, la familiarité « objet lié » et « cercle permanent », les illusions des PNJ lanceurs, les briques du corpus restantes.

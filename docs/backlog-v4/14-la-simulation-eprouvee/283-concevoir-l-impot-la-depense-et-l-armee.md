# ☐ V4-283 — Concevoir l'impôt, la dépense et l'armée : ce que le pouvoir prend, ce qu'il en fait, qui porte les armes · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Relecture du 30 décembre, voulue par l'auteur. Le moteur tient un trésor, une recette, une dette et des édits qui rapportent (§28, `sim/monnaie.ts`), et une « armée de métier » comme trace de crise. Il ne dit pas **sur qui** pèse l'impôt, **à quoi** sert l'argent, ni **qui** se bat. Une fois le ticket fait, une spec le pose.

**À concevoir.**
- **Ce qu'on prélève** : sur les têtes, la terre, les récoltes (dîme), les portes et les péages, les ventes, les métiers ; en pièces, en nature, en jours de corvée ; perçu par des agents du prince, affermé à des fermiers d'impôt, levé par les maisons ou les communes. **Sur quel groupe** cela pèse, et qui en est exempt : c'est l'effet par groupe de V4-276.
- **Ce qu'on en fait** : la guerre et les murs, les greniers et les secours, les routes et les ponts, le faste et les temples, la garde, le grain distribué (V4-281), le service de la dette. Chaque poste a un effet lu par une couche qui existe ; un pouvoir se juge aussi à ce qu'il rend.
- **Consentir à l'impôt** : qui a besoin d'argent négocie avec qui le paie (lien avec le régime, V4-276) ; une rente (mine, tribut, péage sur un col) dispense de négocier.
- **Qui porte les armes** : tous les hommes libres, tous les adultes, une caste, des obligés d'un serment, des soldats payés, des mercenaires (nos compagnies, V4-216), des esclaves-soldats, des créatures ou des morts. **Qui commande**, et à qui l'armée obéit quand le prince et elle ne veulent plus la même chose. Ce que devient un soldat sans guerre.
- **Ce que cela change** : la force d'un État à la guerre (lue par `guerres`), sa stabilité, le droit de voix (qui se bat vote), les griefs, les coups de force.

**À lire.** Tilly (*Contrainte et capital*) ; Levi (*Of Rule and Revenue*) ; Scheidel ; pour l'armée, Finer (*The Man on Horseback*) et Andreski. Le multiplicateur de la dépense publique et la courbe de Laffer sont des débats modernes : aucun effet de ce genre n'entre sans source. **Jeux** : Victoria 3, Europa Universalis IV, Crusader Kings 3 (levées et hommes d'armes), Songs of Syx.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal, jamais d'un tirage seul. Chaque effet porte sa source vérifiée ou la mention « choix maison » ; les références ci-dessus sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; la conception chiffre ce qu'elle ajoute à l'instantané. Les contenus durs suivent les réglages de la partie. Adultes seulement pour tout ce qui touche à l'intime (V4-49).

**À rendre.** Une section de spec, le catalogue fermé avec ses causes, ses effets et ses fins, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (ils prennent les numéros libres à ce moment-là et attendent le banc V4-262).

**Le soin** (ajout du 30 décembre). Une dépense parmi les autres, mais que le personnage rencontre : qui soigne (la famille, une guérisseuse, le temple, une école, la magie), à quel prix, pour qui (payant, charité, réservé aux nôtres), et ce que le pouvoir fait d'une épidémie (quarantaine, portes closes : traces de V4-36). Les épidémies, l'école de médecine, la maison de secours et les sorts payants (V4-97) existent : on les relie.

**Déjà là, à reprendre et non à refaire** (vérifié dans le backlog et le code le 30 décembre). Le trésor, la recette, la dette et les révoltes fiscales (`sim/monnaie.ts`, V4-232) ; les édits qui rapportent (V4-87) ; le tribut et la tutelle (`sim/guerres.ts`) ; l'armée de métier et l'ordre militaire comme trace et institution (V4-36, V4-39) ; les compagnies de mercenaires (V4-216) ; la part « qui porte les armes » des classes ; les péages et la fouille aux portes (V4-88).

**Ajout du troisième passage (30 décembre).** Les suites de la guerre : occupation d'une ville prise, pillage, prisonniers et rançons, soldats démobilisés sans emploi, réfugiés (les migrations existent déjà : `sim/migrations.ts`).

**Critères d'acceptation**
- [x] Chaque impôt dit sur quel groupe il pèse, et chaque dépense ce qu'elle change.
- [x] Trois façons de lever une armée sont décrites avec leurs effets sur le régime.
- [x] Le trésor, la dette, les édits et les compagnies existants sont repris, pas doublés.
- [x] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-276.

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/societes.md` §7 : le régime fiscal d'un État en trois axes déduits (assiette, forme, percepteur), avec sur quel groupe chaque assiette pèse et qui en est exempt ; huit postes de dépense financés sur le surplus dans l'ordre que veulent les groupes qui ont voix, et ce que chacun change ; un poste coupé est un acquis retiré.
- Les entrées du consentement à l'impôt (la règle est déjà au §2.4) ; huit façons de lever une armée et cinq de la commander, avec leur coût, leur force, à qui elles obéissent et ce qu'elles font au régime ; le coup de force comme issue de la contestation ; le soldat sans guerre.
- Les suites de la guerre (garnison, rançon, réfugiés) ; cinq portes du soin ; ce que le personnage voit et peut faire ; quatre États de bout en bout (Marenque, le Brannois, Brumeval, la marche d'Orsène).
- ADR 0205 (proposée). Le code : V4-340, V4-341, V4-342.
- **Sources.** Relus ce jour par leurs résumés en ligne : Levi, Tilly (les résumés ne détaillent pas le marchandage : la règle reste un choix maison). De mémoire, non relus : Scheidel, Finer, Andreski, les jeux. Laffer et le multiplicateur : écartés. Tous les nombres sont des choix maison.
- **Limites dites.** Rien n'est codé ni mesuré ; en réglage `vivantes` le trésor s'emplira moins vite, à mesurer avant tout réglage. Tenir une charge ou la ferme d'un impôt : V4-298.

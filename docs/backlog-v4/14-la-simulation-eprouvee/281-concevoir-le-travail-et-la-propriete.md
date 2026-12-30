# ☐ V4-281 — Concevoir le travail et la propriété : qui possède, qui travaille pour qui, qui reçoit quoi · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : y a-t-il des esclaves, un patron qui possède l'atelier, une collectivité, des ressources tenues par l'État, un salaire ou un revenu pour tous, des guildes ? Aujourd'hui le moteur a huit formes de servitude avec leur loi (§13.6), les guildes et corps de métiers comme institutions (§27), la régie et le monopole comme édits (§28), la condition matérielle d'une personne (V4-221). Rien ne dit **comment on travaille ici**. Une fois le ticket fait, une spec le pose.

**À concevoir**, par ville et par famille de denrées, déduit des valeurs, de la forme de société et des lois :
- **Qui possède la terre et l'outil** : chacun le sien, un maître ou une maison, le temple, le prince, la commune (communs, terres redistribuées), la guilde, une compagnie à parts.
- **Le lien de travail** : pour soi ; en famille ; servitude (les huit formes) ; corvée ; métayage et fermage ; apprentissage et compagnonnage ; salaire à la journée ou à l'année ; à la tâche à domicile pour un marchand ; coopérative ; service dû au groupe.
- **Qui fixe le prix du travail** : la coutume, la guilde, le prince (salaire plafonné après une peste), le marché.
- **Ce que chacun reçoit sans travailler** : rien ; l'aumône ; la part du temple ; le grain distribué aux citoyens (l'annone romaine : un revenu garanti réservé à qui est des nôtres) ; la caisse de la guilde ; la part de chacun dans une société de partage. Un « revenu pour tous » est donc possible : dire ce qui le rend tenable (rente, tribut, mine, conquête) et ce qui le fait tomber.
- **Qui a le droit d'exercer** : métier libre, métier fermé par la guilde, métier réservé à une caste, une espèce ou un genre, métier interdit ou impur.
- **Ce que D&D ajoute** : la magie qui remplace des bras, des morts ou des constructs qui travaillent, des espèces à longue vie qui tiennent un métier trois siècles.
- **Ce que cela change** : les classes et les groupes (V4-276), la richesse et son partage, la condition d'une personne et ce qu'elle fait quand elle perd son revenu (V4-273), les griefs et leurs formes (grève, fuite, bris d'outils), les prix, ce que le personnage peut faire pour gagner sa vie ici (V4-97 et le travail à la journée).

**À lire.** Polanyi (réciprocité, redistribution, marché : trois façons de faire circuler les biens) ; Ostrom (les communs tiennent, à des conditions précises) ; Finley et Patterson (sociétés à esclaves) ; Epstein et Ogilvie (ce que les guildes faisaient vraiment : débat ouvert) ; Scheidel (ce qui réduit l'inégalité) ; pour le salaire plancher et le revenu garanti, les études modernes (Card et Krueger ; essais de revenu de base) valent comme garde-fou contre un effet posé sans preuve, pas comme modèle d'un monde ancien. **Jeux** : Victoria 3 (qui possède les bâtiments, lois économiques), Songs of Syx, Dwarf Fortress, Frostpunk.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal, jamais d'un tirage seul. Chaque effet porte sa source vérifiée ou la mention « choix maison » ; les références ci-dessus sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; la conception chiffre ce qu'elle ajoute à l'instantané. Les contenus durs suivent les réglages de la partie. Adultes seulement pour tout ce qui touche à l'intime (V4-49).

**À rendre.** Une section de spec, le catalogue fermé avec ses causes, ses effets et ses fins, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (ils prennent les numéros libres à ce moment-là et attendent le banc V4-262).

**Le crédit entre les gens** (ajout du 30 décembre). Prêter et emprunter : à la famille, au marchand, à l'usurier, au temple, à la guilde ; le gage, la caution, l'intérêt, ce qu'en disent la loi et la foi (usure interdite, tolérée, réservée à une minorité), et ce qui arrive à qui ne rend pas (saisie, servitude pour dettes, fuite). La dette d'État (V4-48), la servitude pour dettes (V4-219), le crédit des guildes (V4-39) et « ce que tu dois » à un PNJ (V3.2-11) existent : on les relie.

**Déjà là, à reprendre et non à refaire** (vérifié dans le backlog et le code le 30 décembre). Les métiers d'une ville et ce que sa terre donne (bloc `settlement`, `trades` ; V4-40, `worldgen/milieu.ts`) ; les huit formes de servitude et leur loi (V4-219) ; guilde marchande et corps de métiers, avec leurs effets (V4-39) ; monopole, régie, concession, taxe (V4-87) ; la condition matérielle d'une personne, de l'aisance à la misère (V4-221) ; le train de vie, les gages et le travail payé du personnage (V4-97) ; les commerces du vice et leurs statuts (V4-217). Aucun de ces tickets ne dit qui possède l'outil ni sur quel lien on travaille : c'est le seul ajout.

**Ajout du troisième passage (30 décembre).** Les bêtes : bétail, montures, bêtes de trait et de compagnie comme richesse, comme outil de travail et comme bien qu'on vole ou qu'on hérite.

**Critères d'acceptation**
- [ ] Le catalogue des régimes de propriété et des liens de travail est fermé, et se déduit par ville sans tirage seul.
- [ ] Une ville à esclaves, une ville de guildes, une commune qui partage et une ville de régie d'État sont décrites de bout en bout, avec ce que le personnage peut y faire pour vivre.
- [ ] Ce qui existe (servitude, guildes, édits, condition) est repris, pas doublé.
- [ ] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-269, V4-276. À lire avec V4-273.

**Ce qui a été fait** (à remplir à la clôture).

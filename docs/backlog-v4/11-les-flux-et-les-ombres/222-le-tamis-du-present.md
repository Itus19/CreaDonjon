# ☑ V4-222 — Le tamis du présent : les histoires qui émergent viennent au-devant du personnage · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La simulation produit beaucoup de faits (journal de l'histoire après le présent, semaines des villes, intrigues, bandes, pénuries, flux) ; le personnage n'en croise qu'une poignée, par hasard ou par rumeur. Le tamis de l'histoire (V3.2-193) choisit ce qui entre dans la frise ; rien ne choisit ce qui vient au-devant du personnage. Une fois le ticket fait, les histoires qui émergent près de lui se présentent naturellement, sans scénario écrit d'avance : c'est la méthode du « tri d'histoires » (story sifting) des simulations à la Dwarf Fortress.

**À faire.**
- **Les fils** : une fonction pure qui relève, dans les faits proches (lieu, liens, personnes connues), des fils en cours : une suite de faits liés par leurs causes (une bande qui grossit sur la route qu'on doit prendre, un marchand ruiné par un monopole, une famille dont le fils a été vendu).
- **Le choix** : une note par fil (proximité, lien avec le personnage et ce qu'il a fait, nouveauté, gravité, variété par rapport aux derniers fils montrés) ; quelques fils au plus par jour de jeu.
- **Comment ils arrivent**, toujours par les moyens qui existent : une rumeur (V3.2-35, V4-46), une personne qui demande de l'aide et devient une offre de quête (V4-24), un événement de la scène, un détail que le moteur donne à raconter (V4-21). Jamais un fait inventé : le tamis ne fait que choisir.
- **La liberté d'abord** (`docs/CAP.md`) : le personnage peut ignorer un fil ; le fil continue sans lui, et ses suites peuvent le rattraper plus tard.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/vie-du-monde.md` §17.

*Le noyau.* `filsProches(faits, lieu, date)` puis `choisirLesFils(fils, contexte, mémoire)`, pures. Elles lisent des faits déjà chargés par le tour (journal d'après le présent, événements `week` gardés, intrigues, bandes, passages) : **aucun chargement nouveau** (`docs/QUOTAS.md`). Dépend de `chaineDesCauses` (V4-223).

*La note, le débit, les formes.* §17.2 à §17.4. La note plancher : 3, à régler. Les poids vivent dans une table du noyau, pas dans le code des formes.

*Ce que rend le tamis.* Pour chaque fil choisi : son identifiant, sa forme, les identifiants des faits dont il est fait, et le fait à dire. Les formes le transmettent aux moyens existants : une rumeur (V3.2-35), une offre de quête (V4-24), un événement de la scène, un fait à raconter (V4-21). Le tamis n'écrit aucune phrase : les faits partent à l'IA comme faits établis (règle 8).

*La visibilité d'abord.* Le tamis ne lit que ce que le personnage peut apprendre : un fait caché n'arrive que par un indice ou une rumeur, jamais comme un fait établi (règles 5 et 11). Le filtrage se fait avant la note, pas après.

*La mémoire.* Les vingt derniers fils montrés (identifiant, forme, jour), dans l'état JSON de la scène : du Zod, pas de SQL.

*Pièges.* Ne pas noter par un tirage : la note est un calcul, le hasard ne sert qu'à départager deux notes égales (graine du monde, jour). Ne pas pousser un fil que le personnage a ignoré trois fois : la pénalité de répétition s'en charge, le tester. Un jour sans fil au-dessus du plancher ne montre rien.

*Tests en plus.* Une suite d'un fait qui pèse du personnage passe avant un fil sans lien, à gravité égale. Chaque fil rendu renvoie à des faits existants. Un fait caché non découvert ne sort jamais sous une forme « événement de la scène ».

*Budget.* Sous 2 ms par tour.

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un fil qui touche une personne connue du personnage passe avant un fil lointain de même gravité (test).
- [x] Le tamis ne crée aucun fait : chaque fil montré renvoie à des faits du journal (test).
- [x] Deux jours de suite ne montrent pas deux fois le même fil sous la même forme (test).

**Dépend de.** V4-24, V4-21, V4-223 (la chaîne des causes). Lit V4-214 à V4-221 quand ils existent.

**Ce qui a été fait** (28 décembre 2026).

- **Le noyau** : `src/core/rules/tamisDuPresent.ts`. `filsProches` regroupe les faits qui partagent une cause ou un sujet ; `noteDuFil` suit la formule du §17.2, les poids vivent dans `POIDS_DU_TAMIS` ; `choisirLesFils` rend au plus un fil par scène et trois par jour, avec sa forme, les identifiants de ses faits et le fait à dire.
- **D'où viennent les faits** : du passage de la semaine dans une ville (`faireVivreLesIntrigues`), qui les lisait déjà. Événements de la ville, rumeurs des autres villes et de l'histoire, nouvelles et proches d'une menace, intrigues dont quelqu'un souffre. Avant, événements et rumeurs partaient tous au même tour, une fois ; ils attendent maintenant dans la scène (`scene.fils`), vingt-quatre au plus, vingt-huit jours au plus.
- **Les liens** : une intrigue de suite porte la chaîne de ses torts (`chaineDesTorts`) et l'événement qui les a causés ; une rumeur de l'histoire porte l'événement dont elle parle ; une quête acceptée contre une menace ou une intrigue rattache ses suites au personnage.
- **Le tour** (`quetesDuTour.ts`) : quand personne n'a rien confié, le tamis choisit. Une rumeur, un événement ou un détail devient un fait du tour ; une demande passe par l'offre de quête de V4-24. Cela vaut à tous les crans, « sans récit » compris.
- **Un écart assumé avec le comportement d'avant** : une personne qui a besoin d'aide ne venait d'elle-même qu'aux destinées héroïque et élu·e, au premier tour où elle était là. Le tamis en décide, à toutes les destinées sauf anonyme, au débit du §17.3. Qui se méfie du personnage ne vient pas.
- **Deux ajouts à la note** : jamais deux jours de suite sous la même forme, quelle que soit la note (la pénalité seule laissait revenir un fil très lié au personnage) ; deux points de moins par passage resté sans suite, ce qui éteint un fil ignoré trois fois jusqu'à ce qu'un fait nouveau le relance.
- **Ce qui reste hors du tamis** : ce que le personnage voit de ses yeux dans l'heure (`vivreLesHeures`), ce qui a changé dans une ville au retour, sa réputation qui le précède, les prix, et les étapes d'une intrigue qui le met en cause (`specs/intrigues.md` §19.1).
- **`chaineDesCauses`** (V4-223) n'est pas appelée : la lire demanderait de décompresser l'instantané de l'histoire à chaque passage, un chargement que les lignes directrices excluent. Une rumeur de l'histoire porte sa cause directe. V4-214 à V4-221 donneront leurs faits par le même format, `FaitProche`.
- **Mesure** : bien sous 2 ms par tour avec vingt-quatre faits (test). Aucune migration.

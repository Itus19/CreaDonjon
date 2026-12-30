# ☐ V4-269 — Concevoir les coutumes visibles, au plus près de Dwarf Fortress · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : que des sociétés se singularisent d'elles-mêmes, par exemple qu'un pays aux mœurs libres sur la nudité devienne un pays naturiste ; s'inspirer de Dwarf Fortress au plus près, en gardant ce que nous avons en plus : l'intime, la nudité, la sexualité. Aujourd'hui tout le vocabulaire est fermé et court : six axes de mœurs, quatre de l'intime, et la pudeur n'est qu'un mot à trois crans sans rien de visible.

**Ce que fait Dwarf Fortress** (à revérifier à la source en ouvrant le ticket : le wiki du jeu, pages « Personality trait », « Ethic », « Entity token » ; le relevé ci-dessous vient de la mémoire de Fable, le wiki n'ayant pas répondu le 30 décembre).
- **Des valeurs**, une trentaine par civilisation, de −50 à +50 : loi, loyauté, famille, amitié, pouvoir, vérité, ruse, éloquence, équité, bienséance, tradition, art, coopération, indépendance, stoïcisme, introspection, maîtrise de soi, tranquillité, harmonie, réjouissance, bel ouvrage, prouesse martiale, habileté, labeur, sacrifice, compétition, persévérance, loisir, commerce, romance, nature, paix, savoir. Chaque civilisation tire les siennes dans une fourchette propre à son espèce.
- **Des éthiques** : pour une vingtaine d'actes (tuer un des siens, un neutre, un ennemi, un animal ; torturer pour l'exemple, pour savoir, par plaisir ; trahir, manquer à un serment, mentir, saccager, entrer sans droit, voler, frapper, asservir, manger un être pensant, faire un trophée d'un corps), **un jugement gradué** : acceptable, affaire privée, justifié sous condition, mal avisé, mis au ban, effroyable, puni (réprimande, peine lourde, exil, mort), impensable.
- **Chaque personne** reçoit les valeurs de sa civilisation avec un écart personnel ; deux personnes aux valeurs opposées se disputent, et une valeur forte crée un besoin.
- **Les écarts d'éthique entre civilisations** nourrissent la diplomatie et les guerres.
- **Des formes culturelles générées** par civilisation : formes de poésie, de musique, de danse, instruments ; des religions dont les dieux portent des « sphères ».

**À faire.**
- ADR et section de spec. Le modèle visé a trois étages, comme le leur :
  1. **Des valeurs** : passer de 6 + 4 axes à une trentaine, en gardant les nôtres à leur rang (l'ordre des données gardées ne change jamais) et en ajoutant celles de Dwarf Fortress qui manquent. Dire lesquelles la simulation fait dériver chaque année et lesquelles se déduisent (règle 16).
  2. **Des coutumes à jugement gradué**, à la place de mots à trois crans : pour chaque pratique, la société dit acceptable, affaire privée, mal vue, mise au ban, punie, impensable. Les pratiques reprennent les actes de Dwarf Fortress qui nous servent (la loi de V4-47 en couvre déjà sept) et ajoutent **ce que nous avons en plus** : le corps et le vêtement (nudité aux bains, nudité en public, se couvrir la tête, tatouages), l'intime (les usages de V4-49, repris tels quels), la table (viandes interdites, ivresse, jeûne), les morts (enterrer, brûler, exposer, garder chez soi), l'hospitalité (le toit dû à l'étranger, le prix du sang), la parole (jurer, mentir à un étranger).
  3. **Des formes culturelles tirées** par peuple, à graine fixe : fêtes de l'année, un style de vêtement d'après le climat et la pudeur, une ou deux formes de chant ou de danse, des rites de passage. Des faits, que le récit montre.
- **Les combinaisons nommées** : une liste de portraits de société, chacun défini par quelques seuils (nudité publique acceptable, plaisir célébré, piété basse : « naturiste » ; ivresse impensable, jeûne, piété haute : « ascète »…). Le nom est déduit, jamais stocké.
- **Ce qu'on en voit en jeu**, coutume par coutume : ce que portent les présents, les lieux qui existent (bains, lieux de fête), la loi (un délit de plus ou de moins), la gêne ou la peine de l'étranger qui manque à l'usage (le personnage compris), ce que « demander les coutumes » apprend, et la phrase donnée au récit. Les formes sont celles de `specs/grammaire-des-mecaniques.md`.
- **Les garde-fous** : adultes seulement, comme en V4-49 ; le réglage des contenus matures de la partie coupe la mise en scène, jamais les faits ; rien de sexuel n'est mis en scène autour d'une personne mineure, quelle que soit la coutume.
- **Le poids** : une trentaine de valeurs par ville alourdit l'instantané et la couche des mœurs (371 ms aujourd'hui). Dire le budget, et ce qui se range par peuple plutôt que par ville.
- **Le gel** (V4-261) : dire si c'est une extension de la couche `moeurs` (permise) ou une couche nouvelle (elle attend).
- Soumettre à l'auteur la liste des valeurs, des pratiques et des portraits nommés, avec un exemple simple et un exemple complexe.

**Critères d'acceptation**
- [ ] ADR proposé, spec écrite, « Lignes directrices » dans V4-270 et V4-271.
- [ ] Les trois listes validées par l'auteur.
- [ ] L'exemple de l'auteur est déroulé de bout en bout : d'où vient le pays naturiste, ce qu'on y voit, ce qui arrive à l'étranger habillé, et à qui en sort.

**Dépend de.** Rien pour la conception ; V4-272 se conçoit avec lui.

**Ce qui a été fait** (à remplir à la clôture).

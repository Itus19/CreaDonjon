# ☐ V4-274 — Les personnes rencontrées vivent entre deux visites (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-273 : une personne rencontrée change avec les saisons, sa condition matérielle la pousse selon ses valeurs, et le personnage le constate en revenant.

**À faire.** Noyau pur, tests d'abord, à graine fixe ; annuler un tour défait ce qu'il a fait naître.

**Lignes directrices** (Fable, 30 décembre ; `specs/vie-du-monde.md` §20, ADR 0211).
1. `filDe(personne, depuis, jusqu'à, ville, journal)` : **rejoué**, jamais gardé, sur le modèle de `dependancePnj.ts`. Départ : `conditionDe` d'aujourd'hui. Un pas par saison, dans l'ordre du §20.4, trois tirages au plus, un changement par saison.
2. Qui a un fil (§20.2) et les deux plafonds, en constantes nommées.
3. La chaîne à six crans ; le toit par `toitDe` (V4-350) ; à défaut de V4-350, les quatre toits que la condition sait déjà dire.
4. Quatre pentes ajoutées **à la fin** de `PENTES` (`seek_work`, `sell_goods`, `borrow`, `beg`), leurs seuils, ce qui les fait réussir ; la psyché et les lignes rouges par le code existant.
5. Les dix événements de vie, chacun avec sa cause ; la place vacante reprise.
6. Les huit gestes du personnage, lus au journal.
7. Les faits **dits** épinglés au journal de la partie ; les états de présence dans `life_agenda` (source `event`). **S'arrêter et montrer la migration entière** si le journal ne peut pas porter un fait de vie.
8. Le réglage de monde `vies` (`figees` par défaut : rien ne change).
9. Qui tient à qui (§20.7), pour les personnes de renom seulement.

À ne pas faire : garder un fil ; changer un agrégat de ville depuis un fil ; une pente intime pour une personne mineure ou d'âge inconnu ; un appel de modèle.

**Critères d'acceptation**
- [ ] Même partie, même graine : mêmes vies.
- [ ] Une personne ruinée par un vol du personnage perd son toit en deux saisons au plus, et sa conduite suit ses valeurs (deux psychés, deux issues ; test).
- [ ] Une personne aidée par le personnage remonte, et s'en souvient.
- [ ] Le banc de partie entière (V4-262) montre des faits de vie en cent jours, dans le coût chiffré par V4-273.

**Dépend de.** V4-273.

**Ce qui a été fait** (à remplir à la clôture).

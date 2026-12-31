# ☑ V4-299 — Le volet « Mes charges » et les écrans de gestion : biens, commerce, personnes, compagnie · `L` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Un volet liste ce que le personnage tient ; chaque fonction ouvre son écran, qui n'existe que si on la tient. On y lit les comptes de la saison, on y prend les décisions, on y délègue.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Le rail de jeu et ses volets (option B du 26 novembre), l'écran de l'atelier (V4-212), les puces « Engager / Congédier » et le liseré « à gages » (V4-97), l'écran de réputation. À réutiliser depuis le catalogue (`docs/CHARTE-UI.md` §9).

**Travail.**
- **Esquisses d'abord** : trois propositions par écran, un exemple simple et un exemple chargé ; le fil prend celle qu'il recommande, l'auteur corrige après (autonomie du 27 décembre).
- Les écrans : propriétaire (biens, loyers, locataires), commerce (production, prix, stocks, comptes), personnes (qui, gages, humeur, talent), compagnie (membres, contrats, parts), corps (guilde, temple, école).
- Sur chacun : le compte de la saison, les décisions possibles, « confier à… » et la consigne (V4-297).
- Rien n'apparaît tant qu'aucune fonction n'est tenue. Une mécanique prend l'une des sept formes de la grammaire (ADR 0179).
- La planche du catalogue suit chaque élément nouveau.

**Critères d'acceptation.**
- [x] Un personnage sans fonction ne voit rien de neuf.
- [x] Chaque chiffre affiché se retrouve dans le compte du moteur ; l'écran ne calcule rien.
- [x] Aucun émoji ; textes épicènes dans `messages/`.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.15 (esquisse A du volet « Mes charges »). ADR 0213.

**Dépend de.** V4-294 à 297.

**Ce qui a été fait** (31 décembre).
- **L'entrée « Mes charges » du rail**, sous « Ta réputation », n'existe que si le personnage tient au moins une fonction. La page n'en reçoit qu'un oui ou rien.
- **Une carte par fonction** (esquisse A) : nom, genre, ville, qui s'en occupe, solde attendu, « à voir » ; celles qui attendent d'abord. Un clic ouvre l'écran de la fonction.
- **Un seul écran pour les sept genres** : ce qui attend, le compte de la saison, les décisions, qui s'en occupe. Les gestes et les phrases sont ceux des systèmes déjà là (V4-294 à 298, 385) : rien n'est refait.
- **Le compte** est celui de la saison en cours, si rien n'arrive : le même calcul que celui de minuit, dans une ville où aucun incident ne se tire (`villeSansRisque`). Un test le compare à ce que la bourse reçoit vraiment une saison calme ; un autre vérifie qu'il ne change pas avec la graine, donc qu'il n'annonce rien. Confiée, la part de qui s'en occupe est déduite.
- **Une compagnie, un temple, une école, un corps de métier se règlent** : contrats et partage, entrée et cotisations. Le moteur avait ces leviers sans phrase pour les bouger.
- « Ta réputation » ne garde que ce qui s'offre : à vendre, embaucher, les charges à briguer.

**Choix maison.** La saison en cours plutôt que la dernière : la dernière n'est pas gardée (règle 16), et la recalculer avec les décisions d'aujourd'hui mentirait. « Ton commerce » reste aussi dans l'Atelier, où l'on fabrique ce qu'on y vend. La loyauté de qui s'en occupe ne se lit pas : le compte la suppose ordinaire.

**Limites.** Loin de la ville, ni compte ni décision. Une compagnie, un corps ou une maisonnée ne s'obtiennent encore que de la main du MJ. Une charge publique donnée dans un monde simple montre son compte, sans décision. Le compte d'un troupeau est un ordre de grandeur : les naissances se tirent. Pas encore joué dans une vraie partie.

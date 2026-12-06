# ☑ V3.2-116 — La récompense d'une quête se négocie · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Retour de l'auteur (28 novembre) : seule l'XP d'une quête est automatique. L'or et les objets se négocient avec le donneur, s'affichent sur une annonce, ou viennent de sa reconnaissance.

- À l'offre, le moteur tire **une fois** ce que le donneur peut payer, selon l'enjeu et sa richesse (la ville en agrégat, sa fiche allégée). C'est un secret du MJ : la carte de l'offre ne le montre pas, la narration le reçoit dans `secrets-du-mj`.
- **Une annonce** (guilde, mairie, panneau du village) montre la somme : la quête naît avec sa récompense en `grant`, visible.
- **Négocier** : « je veux 50 po », « c'est trop peu » lancent un jet de Persuasion ou d'Intimidation (le moteur choisit et lance, ADR 0113). La réussite dévoile une part du budget, plus grande pour une réussite large ; la somme convenue s'inscrit sur la quête (`grant`) et sur la carte. Un échec garde l'offre de départ, ou rien si le donneur se vexe (son attitude).
- **Sans accord**, à la réussite, un donneur très reconnaissant (bande d'amitié haute) donne un cadeau tiré du même budget ; les autres remercient.
- L'IA ne chiffre jamais une somme (règle 8) : elle raconte l'offre et la négociation, le moteur fixe les nombres.

**Critères d'acceptation**
- [x] Tests du noyau : budget tiré à graine fixe, part dévoilée selon la marge du jet, cadeau selon l'attitude.
- [x] Une négociation annulée (« Annuler ce tour ») rend l'offre d'avant.

**Fait (ADR 0128, § V3.2-116).** Budget tiré à l'offre (graine : la partie et le titre), gardé sur la carte du journal (`budget_po`), jamais montré ; la narration le reçoit dans `secrets-du-mj`. Annonce : champ `notice_quest` de la narration, quête sans donneur, somme affichée. Négociation : lexique fermé (`negociationDansLaPhrase`), DD 12, 15 ou 18 selon l'enjeu, une par quête ; moitié, trois quarts ou tout le budget à 0, 5 ou 10 de marge ; un échec de 5 ou plus vexe un donneur qui n'est pas amical. Cadeau : un quart à la moitié du budget, pour un donneur à la bande d'amitié forte ou extrême.

**Dépend de.** V3.2-94 et 95.

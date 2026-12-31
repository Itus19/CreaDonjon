# ☐ V4-413 — Les prérequis d'un objet passent aux compétences · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Dans les règles sans classes, « Force 15 » et « réservé aux magiciens » n'ont plus de sens. Une fois le ticket fait, les prérequis se lisent sur les compétences du personnage.

**À faire.**
- Le bonus de facture demande le groupe d'armes à 3, 6 ou 9 ; arme lourde : Puissance 6 ; armures : Port d'armure 2, 5, 8 ; activer une propriété à charges : Arcanes ou l'élément à la moitié du poids, sinon un jet.
- L'harmonisation dès 6 points, réglée au début de partie (réglage `harmonisation`, inscrit au registre de V4-417, ou à `REGLAGES_DU_MONDE` si le registre n'existe pas encore) : le nombre d'objets liés (`none` illimité, `fixed` de 1 à 6, `grows` : trois, quatre à Volonté 8, cinq à Volonté 14) et le temps pour se lier (`instant`, `short_rest`, `long_rest`). Défauts : `fixed` 3 et repos court sous D&D 2024, `grows` et repos court sous les règles sans classes. La partie du réglage qui ne dépend pas de la Volonté (`none`, `fixed`, le temps) vaut aussi sous D&D 2024 et peut se coder sans attendre les règles sans classes. Le défaut « vouée » lit la Ferveur.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sans le niveau demandé, le bonus de facture ne joue pas et la fiche dit pourquoi (test).
- [ ] À `grows`, le quatrième objet harmonisé est refusé à Volonté 7, accepté à Volonté 8 (test).
- [ ] À `none`, aucun lien n'est demandé ; à `fixed` 2, le troisième est refusé (test).
- [ ] À `long_rest`, un repos court ne lie pas l'objet (test).
- [ ] Baisser la limite en cours de partie demande quels liens garder, sans rien perdre d'autre (test).

**Dépend de.** V4-401 ; la feuille sans classe des règles sans classes (tickets à écrire).

**Ce qui a été fait** (à remplir à la clôture).

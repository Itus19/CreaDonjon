# ☐ V4-295 — Tenir un atelier ou une échoppe : produire, vendre, tenir ses comptes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le personnage peut faire de son atelier un commerce : produire, fixer ses prix, vendre à la clientèle du lieu, et lire ses comptes par saison. Un commerce PNJ tourne pareil, et peut lui faire concurrence.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). La fabrication existe (V4-89) et a son écran (V4-212, l'atelier : ce qu'on peut fabriquer, l'ouvrage en cours) ; l'abondance et les prix des denrées suivent la ville, et le personnage vit déjà du commerce d'une ville à l'autre (V4-84 à 88) ; les étals des PNJ sont tirés à la demande. Il manque : une production qui continue sans le personnage, une clientèle, des comptes.

**Travail.**
- La production par saison d'après les mains présentes et leur talent (V4-296), les matières achetées au prix du lieu, l'outillage.
- La vente : la demande vient de l'abondance et de la richesse de la ville, pas d'un tirage libre ; un concurrent la partage.
- Les règles du corps de métier s'il y en a un (V4-281 : guilde, monopole, prix imposés) et la patente ou l'impôt (V4-283).
- Une route coupée arrête l'atelier faute de matière (V4-289).

**Critères d'acceptation.**
- [ ] Une saison d'atelier rend un compte : produit, vendu, payé, resté.
- [ ] Baisser son prix prend de la clientèle au commerce voisin, qui réagit (test à graine fixe).
- [ ] L'écran V4-212 est réutilisé, pas doublé.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.2 (`keeper`), §12.9 (le commerce d'en face). ADR 0213.

**Dépend de.** V4-293, V4-281 (conception), V4-296.

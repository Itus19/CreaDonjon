# ☑ V4-295 — Tenir un atelier ou une échoppe : produire, vendre, tenir ses comptes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le personnage peut faire de son atelier un commerce : produire, fixer ses prix, vendre à la clientèle du lieu, et lire ses comptes par saison. Un commerce PNJ tourne pareil, et peut lui faire concurrence.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). La fabrication existe (V4-89) et a son écran (V4-212, l'atelier : ce qu'on peut fabriquer, l'ouvrage en cours) ; l'abondance et les prix des denrées suivent la ville, et le personnage vit déjà du commerce d'une ville à l'autre (V4-84 à 88) ; les étals des PNJ sont tirés à la demande. Il manque : une production qui continue sans le personnage, une clientèle, des comptes.

**Travail.**
- La production par saison d'après les mains présentes et leur talent (V4-296), les matières achetées au prix du lieu, l'outillage.
- La vente : la demande vient de l'abondance et de la richesse de la ville, pas d'un tirage libre ; un concurrent la partage.
- Les règles du corps de métier s'il y en a un (V4-281 : guilde, monopole, prix imposés) et la patente ou l'impôt (V4-283).
- Une route coupée arrête l'atelier faute de matière (V4-289).

**Critères d'acceptation.**
- [x] Une saison d'atelier rend un compte : produit, vendu, payé, resté.
- [x] Baisser son prix prend de la clientèle au commerce voisin, qui réagit (test à graine fixe).
- [x] L'écran V4-212 est réutilisé, pas doublé.

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.2 (`keeper`), §12.9 (le commerce d'en face). ADR 0213.

**Dépend de.** V4-293, V4-281 (conception), V4-296.

**Ce qui a été fait** (31 décembre).
- `src/core/fonctions/tenir.ts` : neuf métiers (forge, menuiserie, tissage, brasserie, boulangerie, bijouterie, apothicairerie, épicerie, taverne), chacun avec sa matière et ce qu'il vend. Une saison dit ce qui est produit, vendu, payé, resté en réserve, et ce qui s'est gâté (le pain).
- La production vient des mains : les gens employés (V4-296), leur talent, le rythme, l'outillage ; le personnage compte pour une demi-main la saison où il est là, plus sûre s'il maîtrise l'outil. Avec un commerce, l'équipe et l'atelier rendent **un seul compte**.
- La clientèle vient de la ville : sa taille, sa richesse, et ce que la denrée y abonde. Les commerces se la partagent selon leurs mains et leur prix.
- Le commerce d'en face a un nom, un prix et un caractère. À la saison, il prend le prix qui lui rapporte le plus, les autres ne bougeant pas. Un an presque sans clientèle, il ferme ; un an plus tard, quelqu'un reprend.
- La matière se paie au prix du lieu. Une route tenue ou un embargo (V4-289), quand la ville en manque, arrête l'atelier : on vend la réserve, et la phrase dit pourquoi.
- Un corps de métier fermé (V4-281) fixe le prix pour tout le monde et prend sa cotisation ; il faut y être reçu. L'impôt sur les ventes ou les métiers (V4-283) se prend sur ce qui rentre.
- En jeu : `services/commerceDuPersonnage.ts`, une phrase fermée, et **« Ton commerce » dans l'onglet Atelier** de V4-212 : le même écran, une partie de plus. On ouvre (son métier d'abord, puis les plus rentables ici), on règle prix et réserves, on s'outille, on ferme. À la relève, le commerce suit les murs.

**Mesuré** (40 rues, 8 saisons chacune, prix d'usage, une personne qui maîtrise son outil). Seul : environ 130 po nets par saison partout. Avec trois personnes : 46 po de perte dans un bourg de 1 000 âmes, 152 po à 4 000, 244 po à 20 000. Six personnes perdent de l'argent sous 4 000 âmes. Baisser ses prix ne paie que si l'on a trop de bras. Une saison prend moins de 0,05 ms.

**Choix maison.** Un prix d'un dixième plus bas attire un tiers de monde en plus ; la clientèle varie d'un septième d'une saison à l'autre ; trente journées de métier pour s'installer, soixante pour de meilleurs outils (deux fois au plus) ; fermer vend la réserve à moitié prix et n'efface pas une dette.

**Limites.** Un commerce par ville. Le voisin est quelqu'un d'ici, sans page dans le wiki. Une rivalité qui dure ne devient pas encore une intrigue (§12.9, thème 12). Pas encore joué dans une vraie partie.

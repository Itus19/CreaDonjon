import { NextResponse, type NextRequest } from "next/server";
import { EN_TETE_CHEMIN } from "@/lib/wikiPath";
import { origineDuCote, type Cote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { construireAvecCookies } from "@/lib/supabase/cote";
import { measuredFetch } from "@/lib/supabase/measuredFetch";

/**
 * `NextResponse.next()` en recopiant le chemin dans un en-tete de requete
 * (V2.1-20 lot 2.1) : c'est ce qui permet a un `layout.tsx` de savoir quelle
 * fiche est rendue sous lui, ce que Next n'expose pas autrement. Voir
 * `lib/wikiPath.ts` pour la raison complete.
 *
 * Les en-tetes sont clones ICI, au moment de construire la reponse, jamais une
 * fois pour toutes en haut de `updateSession` : entre les deux, Supabase peut
 * avoir repose des cookies sur `request`, et un clone pris trop tot les
 * perdrait en route.
 */
function suivantAvecChemin(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.set(EN_TETE_CHEMIN, request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

/**
 * Un lien de partage se resout par son JETON, jamais par une session (V0-07) —
 * `resolveShareLink` n'a jamais regarde qui lit. La session n'y sert donc a
 * rien, et `auth.getUser()` y coute un aller-retour complet.
 *
 * Chiffre avant d'y toucher (V2.1-20 lot 4), depuis le meme client, requetes
 * entrelacees : 229 ms sans cookie de session contre 295 ms avec. +66 ms, une
 * vague entiere, et les deux distributions ne se recouvrent pas.
 *
 * Qui paie : personne parmi les lectrices, qui sont anonymes et n'ont aucun
 * cookie a presenter — sans cookie, `getUser()` ne part meme pas sur le
 * reseau. Seul l'AUTEUR, connecte quand il verifie son propre lien, payait ces
 * 66 ms a chaque clic. C'est exactement la situation dans laquelle il a
 * signale « un long moment entre le clic et l'arrivee ».
 *
 * CE QU'ON PERD, et c'est un arbitrage assume, pas un oubli : `getUser()` fait
 * DEUX choses ici. La garde `/login` (inutile sur une route publique) et le
 * rafraichissement du cookie de session — celui-la, on y renonce. Une session
 * ne se rafraichit plus tant qu'on reste sur un lien de partage ; passer plus
 * d'une heure a lire son propre wiki sans toucher au reste de l'application
 * deconnecte ailleurs. Il n'existe pas de troisieme voie : `getSession()` ne
 * valide ni ne rafraichit, et un rafraichissement en arriere-plan ne pourrait
 * pas reposer ses cookies sur la reponse.
 */
function estUnLienDePartage(path: string): boolean {
  return path.startsWith("/partage/");
}

/**
 * V3.2-280 — une route `/api/*` sans session répond 401 en JSON, jamais une
 * redirection vers `/login`. Constaté à l'essai du 7 décembre (V4-8) :
 * « Fiche non rechargée », du HTML reçu au lieu de JSON. `fetch` suit la
 * redirection sans rien dire, reçoit la page de connexion (ou l'accueil, si
 * la session est revenue entre-temps) avec un statut 200, et l'écran tente
 * de la lire comme du JSON. Le commentaire de `isPublicPage` le disait déjà :
 * rediriger un appel d'API vers du HTML est incorrect pour toute méthode.
 *
 * Les pages, elles, gardent la redirection : c'est une personne qui navigue.
 */
export function estUneRouteApi(path: string): boolean {
  return path === "/api" || path.startsWith("/api/");
}

/**
 * V5-72 — vers une autre page du même côté. Sur un poste, l'adresse se refait
 * depuis l'origine déjà contrôlée : celle que Next reconstitue peut porter
 * l'hôte où le serveur écoute, et ferait passer de la machine à la table.
 */
function versLaPage(request: NextRequest, cote: Cote, chemin: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = chemin;
  return NextResponse.redirect(modePoste() ? new URL(`${url.pathname}${url.search}`, origineDuCote(cote)) : url);
}

export async function updateSession(request: NextRequest, cote: Cote) {
  // Sortie AVANT la construction du client, et c'est ce qui rend l'economie
  // reelle : construire le client ne coute rien, c'est `getUser()` qui part sur
  // le reseau, et il n'y a aucune raison d'arriver jusqu'a lui ici.
  //
  // Le middleware continue de s'executer sur `/partage/*` — il DOIT, c'est lui
  // qui pose l'en-tete de chemin dont le layout tire la fiche courante depuis
  // le lot 2.1. Retirer cette route du `matcher` casserait le fond de page en
  // silence ; `lib/wikiPath.test.ts` tombe si quelqu'un le fait.
  if (estUnLienDePartage(request.nextUrl.pathname)) {
    return suivantAvecChemin(request);
  }

  let supabaseResponse = suivantAvecChemin(request);

  const supabase = construireAvecCookies(
    cote,
    {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = suivantAvecChemin(request);
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
    // Mesure du cablage (V3.1-62), developpement seulement : `undefined` sinon.
    measuredFetch("middleware"),
  );

  // Touching auth.getUser() here is what actually refreshes the session
  // cookie on every request; without it, tokens silently expire mid-session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  // /partage/* est le point d'entree public du lien de partage (V0-07,
  // resolu par un jeton, jamais par une session) : jamais derriere le
  // mur d'authentification, meme sans utilisateur connecte. /rejoindre/*
  // (V2-M4) est le meme genre de point d'entree pour un lien d'invitation —
  // bug trouve en verifiant en direct (retour utilisateur) : un ami SANS
  // compte encore reclame etait renvoye vers /login, qu'il ne peut pas
  // utiliser puisqu'il n'a justement pas encore de compte. Le flux entier
  // (V2-M4 a M7d) n'a donc jamais ete atteignable par un vrai visiteur
  // deconnecte avant cette correction.
  // Une page /partage/* embarque des <img src="/api/assets/..."> et
  // src="/api/entities/[id]/portrait" — des requetes SEPAREES que le
  // navigateur emet lui-meme, sans jamais repasser par /partage/*. Trouve
  // en testant ce lien pour de vrai avec un client sans session (retour
  // utilisateur) : la page HTML se chargeait, mais chaque image redirigeait
  // vers /login (texte/JSON, jamais une image) puisque /api/* n'etait pas
  // sur cette liste — la garde RLS (assets_select, migration
  // 20260902110001) etait donc correcte mais jamais atteinte, ce middleware
  // bloquant tout avant. GET seul suffirait en theorie (POST/DELETE sur
  // /api/entities/*/portrait exigent deja leur propre verification
  // d'authentification, cote route) mais /api/* renvoie du JSON, jamais une
  // page /login — rediriger un appel API vers du HTML est deja incorrect
  // pour n'importe quelle methode, pas seulement GET.
  const isPublicPage =
    path === "/login" ||
    path === "/signup" ||
    path.startsWith("/auth/") ||
    // Redondant depuis le lot 4 — `/partage/*` sort plus haut, avant meme que
    // ce test ne soit atteint. Gardee volontairement : elle dit ce que cette
    // route EST, et si le court-circuit disparaissait un jour, son retrait
    // silencieux derriere lui renverrait les visiteurs vers /login.
    path.startsWith("/partage/") ||
    path.startsWith("/rejoindre/") ||
    // /reinitialiser/* (V3.1-10) : meme genre de point d'entree que
    // /rejoindre/* — resolu par un jeton a usage unique, atteint par une
    // personne qui vient justement de PERDRE l'acces a son compte, jamais
    // derriere le mur d'authentification.
    path.startsWith("/reinitialiser/") ||
    // V4-4 (ADR 0187) : un poste s'y présente par l'en-tête `Authorization`, sans cookie ; la route vérifie elle-même.
    path === "/api/moteur/signature" ||
    path.startsWith("/api/assets/") ||
    // V3.1-84 (ADR 0061) : le logo de l'application, que l'écran-titre montre
    // AVANT toute connexion. Lisible par tous par conception (RLS `anon`).
    path === "/api/app-identity/logo" ||
    // V3.1-86 : l'icône de l'onglet, dessinée d'après une clé de l'adresse
    // (aucune lecture en base) ; l'onglet de l'écran-titre la demande sans session.
    path === "/api/app-identity/icone" ||
    /^\/api\/entities\/[^/]+\/portrait$/.test(path) ||
    // Troisieme occurrence du meme defaut, trouvee en mesurant le fond de page
    // (V2.1-20 lot 2) : `/api/blocks/[id]/image` (V2-G12, V2-L1) sert les
    // images de BLOC — celles du corps des fiches, et l'image de fond du wiki.
    // Elle n'etait pas sur cette liste, donc pour un visiteur ANONYME chaque
    // image d'une page /partage repondait 307 vers /login. Le fond de page ne
    // s'affichait jamais, les images de bloc non plus ; seul l'auteur, qui est
    // connecte quand il verifie son propre lien, voyait la page complete.
    //
    // La route sait deja se defendre toute seule, exactement comme le portrait
    // ci-dessus : sans session, elle passe par `getPublicBlockImageSignedUrl`,
    // qui reapplique `filterBlocks` avec `{ kind: "anonymous" }` avant de
    // resoudre le moindre asset (publicShare.ts). Un bloc `gm` reste donc
    // invisible ici — la garde n'a jamais ete le middleware, elle est dans la
    // route, et le middleware l'empechait simplement d'etre atteinte.
    /^\/api\/blocks\/[^/]+\/image$/.test(path);

  if (!user && !isPublicPage) {
    if (estUneRouteApi(path)) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    return versLaPage(request, cote, "/login");
  }

  if (user && (path === "/login" || path === "/signup")) {
    return versLaPage(request, cote, "/");
  }

  return supabaseResponse;
}

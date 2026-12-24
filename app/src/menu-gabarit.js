/* Gabarit du menu du jour – Le Bistrot de Sainté (bloc 6, mise en page B « Deux colonnes » retenue le 09/12/2026).
 * A4 portrait, fond crème, damier vert haut et bas, logo + « Formule du jour » + date, trait vert ;
 * colonne gauche : Entrées, Plats, Desserts (+ fromages du jour, faisselle, ligne d'incitation) ;
 * colonne droite : bloc vert « NOS FORMULES », « La carte », puis l'encadré doré « Suggestions boissons du bistrot » (v2.5) ;
 * pied « CUISINE ET BIÈRE DU COIN · FAIT MAISON ».
 * Dessin sur un canvas (aucune bibliothèque externe), ajustement pour tenir sur une page, PDF d'une page.
 * Unités : 794 × 1123 (A4 en px CSS) ; tout est calculé dans ces unités puis mis à l'échelle.
 * Image story 1080 × 1920 (v2.6.4, bloc 7 B5 bis) : mise en page propre « Story B · Crème » (noms des plats seulement,
 * formules en gros, zones libres pour l'interface d'Instagram), voir composerStory. */
(function (racine) {
  'use strict';
  var L = 794, H = 1123;
  var VERT = '#105E35', DESC = '#3E4F44', OR = '#A2762A', CREME = '#FCF8E4', CREME_LIGNE = 'rgba(252,248,228,0.35)', OR_LIGNE = 'rgba(162,118,46,0.4)';
  var POLICE = 'PoppinsMenu';
  var policesPretes = null, logo = null;

  /** Charge Poppins (fichiers du site) sous un nom propre au menu, et le logo du site. */
  function chargerPolices(base) {
    if (policesPretes) return policesPretes;
    base = base || '/assets/fonts/';
    var img = new Image();
    var pLogo = new Promise(function (ok) {
      img.onload = function () { logo = img; ok(true); };
      img.onerror = function () { ok(false); };
      img.src = '/assets/logo-horizontal-vert.svg';
    });
    if (!window.FontFace || !document.fonts) { policesPretes = pLogo.then(function () { return false; }); return policesPretes; }
    var defs = [['poppins-regular.woff', '400'], ['poppins-medium.woff', '500'], ['poppins-bold.woff', '700']];
    policesPretes = Promise.all(defs.map(function (d) {
      var f = new FontFace(POLICE, 'url(' + base + d[0] + ')', { weight: d[1], style: 'normal' });
      return f.load().then(function (x) { document.fonts.add(x); return true; }, function () { return false; });
    }).concat([pLogo])).then(function (r) { return r.slice(0, 3).every(Boolean); });
    return policesPretes;
  }

  function euros(v) {
    var n = Number(String(v).replace(',', '.'));
    if (String(v || '').trim() === '' || !isFinite(n)) return String(v || '');
    if (Math.round(n) === n) return n + '€';
    return n.toFixed(2).replace('.', ',').replace(/0$/, '') + '€';
  }
  function jourLong(ymd) {
    var p = ymd.split('-').map(Number);
    var t = new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return t.charAt(0).toUpperCase() + t.slice(1);   // « Mercredi 9 décembre 2026 » : mois en minuscules
  }
  /** « Sélection de 3 fromages du jour » (le titre suit le nombre réglé). */
  function titreFromages(nb) { return nb > 1 ? 'Sélection de ' + nb + ' fromages du jour' : 'Fromage du jour'; }

  /* ---------- Mise en page : liste d'opérations de dessin, en unités du modèle ---------- */
  function police(ctx, style, poids, taille, espace) {
    ctx.font = style + ' ' + poids + ' ' + taille + 'px ' + POLICE + ', Poppins, Arial, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = ((espace || 0) * taille) + 'px';
  }

  function couper(ctx, texte, largeur) {
    var mots = String(texte || '').split(/\s+/).filter(Boolean), lignes = [], l = '';
    mots.forEach(function (m) {
      var essai = l ? l + ' ' + m : m;
      if (ctx.measureText(essai).width <= largeur || !l) l = essai; else { lignes.push(l); l = m; }
    });
    if (l) lignes.push(l);
    return lignes;
  }

  /**
   * Calcule la mise en page. e = espacement (1 = celui de la maquette B), f = taille du texte (1 = celle de la maquette).
   * Renvoie { ops, hauteur } ; hauteur = bas de la plus haute des deux colonnes.
   */
  function composer(ctx, menu, e, f) {
    var ops = [];
    // t = texte (y = milieu de la ligne), r = rectangle plein (rayon facultatif), img = logo
    function texte(t, x, ym, st, w, z, c, a, ls) { ops.push({ k: 't', t: t, x: x, y: ym, s: st, w: w, z: z, c: c, a: a || 'left', ls: ls || 0 }); }
    function rect(x, y, w, h, c, rad) { ops.push({ k: 'r', x: x, y: y, w: w, h: h, c: c, rad: rad || 0 }); }
    function mesure(t, st, w, z, ls) { police(ctx, st, w, z, ls); return ctx.measureText(t).width; }
    /** Paragraphe coupé à la largeur ; renvoie la hauteur occupée. */
    function para(t, x, y, larg, st, w, z, lh, c) {
      police(ctx, st, w, z);
      var lignes = couper(ctx, t, larg);
      lignes.forEach(function (l, i) { texte(l, x, y + i * z * lh + z * lh / 2, st, w, z, c); });
      return lignes.length * z * lh;
    }

    // ----- En-tête (taille fixe) -----
    var M = 56, yH = 24 + 26;
    ops.push({ k: 'img', x: M, y: yH, w: 260, h: 24 });
    var zT = 42;
    texte('Formule du jour', M, yH + 32 + zT * 1.05 / 2, 'normal', 700, zT, VERT);
    var basTitre = yH + 32 + zT * 1.05;
    if (menu.date) texte(jourLong(menu.date), L - M, basTitre - 13, 'normal', 500, 15, OR, 'right');
    var yTrait = basTitre + 10;
    rect(M, yTrait, L - 2 * M, 2, VERT);
    var haut = yTrait + 2 + 24;

    // ----- Colonnes -----
    var gap = 34, utile = L - 2 * M - gap;
    var lgG = utile * 1.45 / 2.45, xG = M, xD = M + lgG + gap, lgD = utile - lgG;

    // Colonne gauche
    var y = haut;
    function titreRubrique(t, x, larg) {
      var z = 22 * f;
      texte(t, x, y + z * 1.2 / 2, 'normal', 700, z, VERT, 'left', 0.06);
      y += z * 1.2 + 4;
      rect(x, y, larg, 3, VERT);
      y += 3 + 10 * e;
    }
    function choix(it, premier, extra) {
      var zN = 19 * f, zD = 15 * f, xT = xG + 34, larg = lgG - 34;
      if (!premier) texte('ou', xG, y + zN * 1.25 / 2 + 1, 'normal', 700, 12 * f, OR);
      // Nom (coupé si besoin) + étiquette VÉGÉ après le dernier mot
      // Largeur de l'étiquette d'abord : la mesure change la police du contexte (v2.5.1 : le nom d'un plat végé ne revenait plus à la ligne)
      var etiq = it.v ? mesure('VÉGÉ', 'normal', 700, 9 * f, 0.08) + 14 * f + 6 : 0;
      police(ctx, 'normal', 700, zN);
      var lignes = couper(ctx, it.n, larg - etiq);
      lignes.forEach(function (l, i) {
        var ym = y + i * zN * 1.25 + zN * 1.25 / 2;
        texte(l, xT, ym, 'normal', 700, zN, VERT);
        if (it.v && i === lignes.length - 1) {
          var xP = xT + mesure(l, 'normal', 700, zN) + 6, wP = etiq - 6, hP = 9 * f * 1.25 + 2 + 3;
          ops.push({ k: 'pill', x: xP, y: ym - hP / 2 - 1, w: wP, h: hP, c: VERT });
          texte('VÉGÉ', xP + wP / 2, ym - 1, 'normal', 700, 9 * f, VERT, 'center', 0.08);
        }
      });
      y += lignes.length * zN * 1.25;
      if (it.d) y += para(it.d, xT, y, larg, 'italic', 400, zD, 1.35, DESC);
      if (extra) { y += 4; texte(extra, xT, y + 13 * f * 1.3 / 2, 'normal', 700, 13 * f, OR); y += 13 * f * 1.3; }
      y += 16 * e;
    }
    function rubrique(titre, items) {
      if (!items.length) return;
      titreRubrique(titre, xG, lgG);
      items.forEach(function (it, i) { choix(it, i === 0, it.extra); });
      y += (26 - 16) * e;
    }
    var fro = menu.fro || {};
    var desserts = (menu.s || []).slice();
    if (fro.nb > 0) desserts.push({ n: titreFromages(fro.nb), d: (menu.fr || []).filter(Boolean).join(', ') });
    if (fro.fa && fro.fa.n) desserts.push({ n: fro.fa.n, d: fro.fa.d });
    if (fro.inc && desserts.length) desserts[desserts.length - 1] = Object.assign({}, desserts[desserts.length - 1], { extra: fro.inc });
    rubrique('Entrées', menu.e || []);
    rubrique('Plats', menu.p || []);
    rubrique('Desserts', desserts);
    var basG = y;

    // Colonne droite : NOS FORMULES
    y = haut;
    var P = menu.prix || {}, formules = [];
    if (P.complete) formules.push([['Entrée + plat + dessert'], P.complete]);
    if (P.deux) formules.push([['Entrée + plat', 'ou plat + dessert'], P.deux]);
    if (P.plat) formules.push([['Plat du jour'], P.plat]);
    if (formules.length) {
      var y0 = y, lignesBox = [];
      y += 16;
      var zF = 12 * f;
      lignesBox.push(function () { texte('NOS FORMULES', xD + 18, y0 + 16 + zF * 1.3 / 2, 'normal', 700, zF, CREME, 'left', 0.18); });
      y += zF * 1.3 + 4;
      formules.forEach(function (fo, i) {
        var zL = 13 * f, zP = 22 * f, hL = fo[0].length * zL * 1.3, h = Math.max(hL, zP * 1.2) + 14 * e;
        var yy = y;
        lignesBox.push(function () {
          fo[0].forEach(function (l, j) { texte(l, xD + 18, yy + 7 * e + (h - 14 * e - hL) / 2 + j * zL * 1.3 + zL * 1.3 / 2, 'normal', 400, zL, CREME); });
          texte(euros(fo[1]), xD + lgD - 18, yy + h / 2, 'normal', 700, zP, CREME, 'right');
          if (i < formules.length - 1) rect(xD + 18, yy + h - 1, lgD - 36, 1, CREME_LIGNE);
        });
        y += h;
      });
      y += 10;
      rect(xD, y0, lgD, y - y0, VERT, 8);
      lignesBox.forEach(function (fn) { fn(); });
      y += 22 * e;
    }
    // La carte
    var carte = (menu.carte || []).filter(function (c) { return c && c.n; });
    if (carte.length) {
      titreRubrique('La carte', xD, lgD);
      carte.forEach(function (c, i) {
        var zN = 15 * f, prix = c.p ? (/€/.test(c.p) ? c.p : euros(c.p)) : '';
        var lp = prix ? mesure(prix, 'normal', 700, zN) + 8 : 0;
        y += para(c.n, xD, y, lgD - lp, 'normal', 700, zN, 1.25, VERT);
        if (prix) texte(prix, xD + lgD, y - zN * 1.25 / 2, 'normal', 700, zN, VERT, 'right');
        if (c.d) y += para(c.d, xD, y, lgD, 'italic', 400, 12.5 * f, 1.35, DESC);
        y += 12 * e;
      });
    }
    // Encadré « Suggestions boissons du bistrot » (v2.5) : cadre doré fin sous La carte (maquette B, planche Colonnes du 11/12/2026)
    var bo = menu.boissons;
    if (bo && bo.l && bo.l.length) {
      y += carte.length ? 10 * e : 0;
      var yB = y, pad = 16, xI = xD + pad, lgI = lgD - 2 * pad;
      y += 14 * e;
      var zTi = 11.5 * f;
      police(ctx, 'normal', 700, zTi, 0.16);
      couper(ctx, bo.t, lgI).forEach(function (l) { texte(l, xI, y + zTi * 1.3 / 2, 'normal', 700, zTi, OR, 'left', 0.16); y += zTi * 1.3; });
      y += 10 * e;
      bo.l.forEach(function (b) {
        var zN = 15 * f, zP = 13 * f, prix = String(b.p || '').trim();
        var court = prix && prix.indexOf('/') < 0 && mesure(prix, 'normal', 700, zN) <= lgI * 0.4;
        var lp = court ? mesure(prix, 'normal', 700, zN) + 8 : 0;
        y += para(b.n, xI, y, lgI - lp, 'normal', 700, zN, 1.25, VERT);
        if (court) texte(prix, xI + lgI, y - zN * 1.25 / 2, 'normal', 700, zN, VERT, 'right');
        if (b.d) y += para(b.d, xI, y, lgI, 'italic', 400, 12.5 * f, 1.35, DESC);
        if (prix && !court) {
          // Prix long : sur sa propre ligne sous le détail ; « libellé · montant » (montant en gras), parties séparées par « / »
          y += 3;
          var parts = prix.split(/\s*\/\s*/).filter(Boolean);
          var morceaux = parts.map(function (pt) {
            var i = pt.lastIndexOf(' · ');
            return i > 0 ? [pt.slice(0, i + 3), pt.slice(i + 3)] : (/\d/.test(pt) ? ['', pt] : [pt, '']);
          });
          var larg = function (m) { return mesure(m[0], 'normal', 400, zP) + mesure(m[1], 'normal', 700, zP); };
          var ecrire = function (m, x, yy, aDroite) {
            var w = larg(m), x0 = aDroite ? x - w : x;
            if (m[0]) texte(m[0], x0, yy, 'normal', 400, zP, VERT);
            if (m[1]) texte(m[1], x0 + mesure(m[0], 'normal', 400, zP), yy, 'normal', 700, zP, VERT);
          };
          var hP = zP * 1.3;
          if (morceaux.length === 2 && larg(morceaux[0]) + larg(morceaux[1]) + 8 <= lgI) {
            ecrire(morceaux[0], xI, y + hP / 2, false); ecrire(morceaux[1], xI + lgI, y + hP / 2, true); y += hP;
          } else morceaux.forEach(function (m) { ecrire(m, xI, y + hP / 2, false); y += hP; });
        }
        y += 10 * e;
      });
      if (bo.nt) {
        rect(xI, y, lgI, 1, OR_LIGNE);
        y += 1 + 7 * e;
        y += para(bo.nt, xI, y, lgI, 'italic', 400, 11.5 * f, 1.3, OR);
      } else y -= 10 * e;
      y += 12 * e;
      ops.push({ k: 'cadre', x: xD, y: yB, w: lgD, h: y - yB, c: OR, rad: 8 });
    }
    var basD = y;

    // Pied de page
    texte('CUISINE ET BIÈRE DU COIN · FAIT MAISON', L / 2, H - 24 - 10 - 13 * 1.3 / 2, 'normal', 700, 13, VERT, 'center', 0.16);
    return { ops: ops, hauteur: Math.max(basG, basD) };
  }

  /**
   * Cherche la mise en page qui tient sur la page : d'abord les espaces (resserrés ou aérés), puis la taille du texte,
   * jusqu'à 85 % (minimum lisible). Si le menu ne tient pas avec l'encadré boissons, on le retire avant de renoncer (v2.5) :
   * sansBoissons = true. Renvoie { ops, e, f, tient, sansBoissons }.
   */
  function ajuster(ctx, menu) {
    var r = ajuster1(ctx, menu);
    if (r.tient || !menu.boissons) return r;
    var r2 = ajuster1(ctx, Object.assign({}, menu, { boissons: null }));
    if (r2.tient) r2.sansBoissons = true;
    return r2.tient ? r2 : r;
  }
  function ajuster1(ctx, menu) {
    var bas = H - 24 - 10 - 13 * 1.3 - 24, e, f, r;
    // 1. Espaces seuls, taille normale (au plus un peu plus aéré que la maquette)
    for (e = 1.6; e >= 0.5; e -= 0.05) { r = composer(ctx, menu, e, 1); if (r.hauteur <= bas) return { ops: r.ops, e: e, f: 1, tient: true }; }
    // 2. Espaces serrés, puis texte plus petit
    for (f = 0.97; f >= 0.85; f -= 0.03) { r = composer(ctx, menu, 0.5, f); if (r.hauteur <= bas) return { ops: r.ops, e: 0.5, f: f, tient: true }; }
    r = composer(ctx, menu, 0.5, 0.85);
    return { ops: r.ops, e: 0.5, f: 0.85, tient: false, depassement: Math.round(r.hauteur - bas) };
  }

  /** Damier : 2 rangées de carrés de 12 unités (24 unités de haut). */
  function damier(ctx, y, k, largeur) {
    var c = 12 * k, n = Math.ceil(largeur / c);
    ctx.fillStyle = VERT;
    for (var r = 0; r < 2; r++) for (var i = 0; i < n; i++) if ((i + r) % 2 === 0) ctx.fillRect(i * c, y + r * c, c, c);
  }

  function rectArrondi(ctx, x, y, w, h, rad) {
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y); ctx.closePath();
  }

  /** Dessine le menu sur un canvas de largeur donnée (A4 : hauteur proportionnelle ; story : page centrée). */
  function dessiner(canvas, menu, largeur, hauteurCanvas) {
    var k = largeur / L;
    var hPage = H * k;
    canvas.width = Math.round(largeur);
    canvas.height = Math.round(hauteurCanvas || hPage);
    var ctx = canvas.getContext('2d');
    var dy = ((hauteurCanvas || hPage) - hPage) / 2;
    ctx.fillStyle = CREME; ctx.fillRect(0, 0, canvas.width, canvas.height);
    var mise = ajuster(ctx, menu);
    damier(ctx, 0, k, canvas.width); damier(ctx, canvas.height - 24 * k, k, canvas.width);
    ctx.textBaseline = 'middle';
    mise.ops.forEach(function (o) {
      if (o.k === 'r') {
        ctx.fillStyle = o.c;
        if (o.rad) { rectArrondi(ctx, o.x * k, dy + o.y * k, o.w * k, o.h * k, o.rad * k); ctx.fill(); }
        else ctx.fillRect(o.x * k, dy + o.y * k, o.w * k, o.h * k);
      } else if (o.k === 'cadre') {
        ctx.strokeStyle = o.c; ctx.lineWidth = 1.5 * k;
        rectArrondi(ctx, (o.x + 0.75) * k, dy + (o.y + 0.75) * k, (o.w - 1.5) * k, (o.h - 1.5) * k, o.rad * k); ctx.stroke();
      } else if (o.k === 'pill') {
        ctx.strokeStyle = o.c; ctx.lineWidth = 1.5 * k;
        rectArrondi(ctx, o.x * k, dy + o.y * k, o.w * k, o.h * k, Math.min(10, o.h / 2) * k); ctx.stroke();
      } else if (o.k === 'img') {
        if (logo) ctx.drawImage(logo, o.x * k, dy + o.y * k, o.w * k, o.h * k);
      } else {
        police(ctx, o.s, o.w, o.z * k, o.ls);
        ctx.fillStyle = o.c; ctx.textAlign = o.a;
        ctx.fillText(o.t, o.x * k, dy + o.y * k);
      }
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    return mise;
  }


  /* ---------- Image story 1080 × 1920 : maquette « Story B · Crème » (bloc 7, B5 bis, validée le 23/12/2026),
     style v2.6.7 (24/12) : rubriques en pastilles vertes, plats en 500 vert foncé ≈ 52 px, titre ≈ 92 px ---------- */
  var SW = 1080, SH = 1920, S_DAM = 36, S_LIBRE_HAUT = 220, S_LIBRE_BAS = 200, S_MARGE = 70, S_NOM_MIN = 36, S_NOM_MAX = 52, S_NOM_GRAND = 52, S_AIR_MAX = 3, S_FONCE = '#0B3F24';

  /** « mercredi 9 décembre » (en toutes lettres, sans l'année, comme la maquette). */
  function jourStory(ymd) {
    var p = ymd.split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }
  function minusculeInitiale(t) { t = String(t || ''); return t.charAt(0).toLowerCase() + t.slice(1); }

  /** Desserts de la story : desserts du jour, puis une seule ligne « Fromages du jour ou faisselle » (selon les réglages). */
  function dessertsStory(menu) {
    var fro = menu.fro || {}, l = (menu.s || []).map(function (x) { return { n: x.n, v: x.v }; });
    var fr = fro.nb > 0 ? (fro.nb > 1 ? 'Fromages du jour' : 'Fromage du jour') : '';
    var fa = fro.fa && fro.fa.n ? String(fro.fa.n) : '';
    if (fr || fa) l.push({ n: fr && fa ? fr + ' ou ' + minusculeInitiale(fa) : (fr || fa) });
    return l;
  }

  /**
   * Mise en page de la story. z = taille des noms (52 → 36 depuis la v2.6.7 ; 44 → 36 avant), e = espaces (1 = maquette, jusqu'à 0,3),
   * ouEnLigne = « ou » sur la ligne du nom au lieu d'une ligne à part (dernier recours, menus très chargés),
   * maxL = lignes maximum par nom. Les zones libres du haut (220) et du bas (200) ne changent jamais.
   * Menus courts (v2.6.6) : g ≥ 1 agrandit les espaces du bloc des plats (entre les rubriques, sous les titres, autour des « ou »,
   * et sous le bloc) pour qu'il remplisse la hauteur entre la date et le bandeau ; decal = espace ajouté au-dessus du bloc
   * quand g est au plafond (le bloc est alors centré).
   * Renvoie { ops, tient, lignesMax, lignesTot, bas, limite, ressort } ; ressort = hauteur gagnée par unité de g.
   */
  function composerStory(ctx, menu, z, e, ouEnLigne, maxL, g, decal) {
    var ops = [];
    g = g || 1; decal = decal || 0;
    function texte(t, x, ym, st, w, zz, c, a, ls) { ops.push({ k: 't', t: t, x: x, y: ym, s: st, w: w, z: zz, c: c, a: a || 'left', ls: ls || 0 }); }
    function mesure(t, st, w, zz, ls) { police(ctx, st, w, zz, ls); return ctx.measureText(t).width; }
    var larg = SW - 2 * S_MARGE, cx = SW / 2;

    // ----- Haut : damier, zone libre, logo, « Formule du jour », date -----
    var y = S_DAM + S_LIBRE_HAUT;
    var ratio = logo && logo.naturalWidth && logo.naturalHeight ? logo.naturalWidth / logo.naturalHeight : 10.5;
    var wLogo = Math.min(600, 40 * ratio);
    ops.push({ k: 'img', x: cx - wLogo / 2, y: y, w: wLogo, h: 40 });
    y += 40 + 18 * e;
    texte('Formule du jour', cx, y + 92 * 1.05 / 2, 'normal', 700, 92, VERT, 'center');
    y += 92 * 1.05;
    if (menu.date) { var hD = 36 * (1.2 + 0.3 * e); texte(jourStory(menu.date), cx, y + hD / 2, 'normal', 500, 36, OR, 'center'); y += hD; }

    // ----- Bas (calculé depuis le bas) : zone libre, « Carte complète sur bistrotdesainte.fr », bandeau des formules -----
    var yBas = SH - S_DAM - S_LIBRE_BAS;
    var hC = 30 * (1.2 + 0.3 * e), yC = yBas - hC / 2;
    var w1 = mesure('Carte complète sur ', 'normal', 400, 30), w2 = mesure('bistrotdesainte.fr', 'normal', 700, 30), x0 = cx - (w1 + w2) / 2;
    texte('Carte complète sur ', x0, yC, 'normal', 400, 30, VERT);
    texte('bistrotdesainte.fr', x0 + w1, yC, 'normal', 700, 30, VERT);
    var limite = yBas - hC;
    var P = menu.prix || {}, fo = [];
    if (P.complete) fo.push([euros(P.complete), 'entrée · plat · dessert']);
    if (P.deux) fo.push([euros(P.deux), '2 plats']);
    if (P.plat) fo.push([euros(P.plat), 'plat du jour']);
    if (fo.length) {
      var pad = 22 * (0.6 + 0.4 * e), hB = pad + 60 + 22 * 1.5 + pad, yB = limite - 22 * e - hB, lc = larg / fo.length;
      ops.push({ k: 'r', x: S_MARGE, y: yB, w: larg, h: hB, c: VERT, rad: 18 });
      fo.forEach(function (f, i) {
        var xc = S_MARGE + lc * i + lc / 2;
        if (i) ops.push({ k: 'r', x: S_MARGE + lc * i - 1, y: yB + pad, w: 2, h: 60 + 33, c: CREME });
        texte(f[0], xc, yB + pad + 30, 'normal', 700, 60, CREME, 'center');
        texte(f[1], xc, yB + pad + 60 + 16.5, 'normal', 400, 22, CREME, 'center');
      });
      limite = yB;
    }

    // ----- Entrées / Plats / Desserts : noms seulement -----
    var lignesMax = 0, lignesTot = 0, ressort = 20 * e, zP = 20 * z / S_NOM_MAX, wOu = mesure('ou', 'italic', 400, 22) + 14;
    y += decal;
    function rubrique(titre, items) {
      if (!items.length) return;
      y += 20 * e * g; ressort += 32 * e;
      // v2.6.7 : rubrique dans une pastille verte arrondie, texte crème gras espacé (≈ 40 px)
      var hT = 40 + 18 * (0.45 + 0.55 * e), wT = mesure(titre, 'normal', 700, 40, 0.15), yT = y + hT / 2, wPt = wT + 2 * 36;
      ops.push({ k: 'r', x: cx - wPt / 2, y: y, w: wPt, h: hT, c: VERT, rad: hT / 2 });
      texte(titre, cx + 40 * 0.15 / 2, yT, 'normal', 700, 40, CREME, 'center', 0.15);
      y += hT + 12 * e * g;
      items.forEach(function (it, i) {
        var ou = i > 0;
        if (ou && !ouEnLigne) { var hO = 22 * (1.0 + 0.2 * e); y += 3 * e * g; texte('ou', cx, y + hO / 2, 'italic', 400, 22, OR, 'center'); y += hO + 3 * e * g; ressort += 6 * e; }
        var wPill = it.v ? mesure('VÉGÉ', 'normal', 700, zP, 0.08) + 28 * z / S_NOM_MAX + 6 : 0, gPill = it.v ? 14 : 0;
        var dispo = larg - (ouEnLigne && ou ? wOu : 0);
        police(ctx, 'normal', 500, z);
        // La dernière ligne doit aussi loger la pastille VÉGÉ
        var lignes = couper(ctx, it.n, dispo);
        if (it.v && ctx.measureText(lignes[lignes.length - 1]).width + gPill + wPill > dispo) {
          var tmp = couper(ctx, it.n, dispo - gPill - wPill);
          lignes = tmp.length > lignes.length ? lignes.concat(['']) : tmp;
        }
        lignesMax = Math.max(lignesMax, lignes.length); lignesTot += lignes.length;
        var hL = z * (1.05 + 0.05 * e);
        lignes.forEach(function (l, j) {
          var ym = y + j * hL + hL / 2, wl = l ? mesure(l, 'normal', 500, z) : 0;
          var avecPill = it.v && j === lignes.length - 1, avecOu = ouEnLigne && ou && j === 0;
          var tot = (avecOu ? wOu : 0) + wl + (avecPill ? (wl ? gPill : 0) + wPill : 0), xg = cx - tot / 2;
          if (avecOu) { texte('ou', xg, ym, 'italic', 400, 22, OR); xg += wOu; }
          if (l) { texte(l, xg, ym, 'normal', 500, z, S_FONCE); xg += wl + (avecPill ? gPill : 0); }
          if (avecPill) {
            var hPill = zP * 1.5 + 4 + 6;
            ops.push({ k: 'pill', x: xg, y: ym - hPill / 2 - 8 * z / S_NOM_MAX, w: wPill, h: hPill, c: VERT, lw: 3 });
            texte('VÉGÉ', xg + wPill / 2, ym - 8 * z / S_NOM_MAX, 'normal', 700, zP, VERT, 'center', 0.08);
          }
        });
        y += lignes.length * hL;
      });
    }
    rubrique('ENTRÉES', menu.e || []);
    rubrique('PLATS', menu.p || []);
    rubrique('DESSERTS', dessertsStory(menu));
    y += 20 * e * (g - 1);   // sous le bloc des plats : rien à g = 1 (comme la maquette)
    return { ops: ops, tient: y <= limite + 0.5 && lignesMax <= maxL, lignesMax: lignesMax, lignesTot: lignesTot, bas: y, limite: limite, ressort: ressort };
  }

  /**
   * Ajustement (B5 bis, point 7) : un nom sur 2 lignes au plus, puis noms de 44 à 36 px ; puis espaces réduits
   * (jamais les zones libres) ; puis, dernier recours pour les menus très chargés, « ou » sur la ligne du nom, puis 3 lignes par nom.
   * Renvoie { ops, z, e, ouEnLigne, tient }.
   */
  function ajusterStory(ctx, menu) {
    var z, e, r;
    r = composerStory(ctx, menu, S_NOM_MAX, 1, false, 2);
    if (r.tient) return aererStory(ctx, menu, r);
    for (z = S_NOM_MAX - 1; z >= S_NOM_MIN; z--) { r = composerStory(ctx, menu, z, 1, false, 2); if (r.tient) return { ops: r.ops, z: z, e: 1, ouEnLigne: false, tient: true }; }
    for (e = 0.95; e >= 0.299; e -= 0.05) { r = composerStory(ctx, menu, S_NOM_MIN, e, false, 2); if (r.tient) return { ops: r.ops, z: S_NOM_MIN, e: e, ouEnLigne: false, tient: true }; }
    for (e = 1; e >= 0.299; e -= 0.05) { r = composerStory(ctx, menu, S_NOM_MIN, e, true, 2); if (r.tient) return { ops: r.ops, z: S_NOM_MIN, e: e, ouEnLigne: true, tient: true }; }
    r = composerStory(ctx, menu, S_NOM_MIN, 0.3, true, 3);
    return { ops: r.ops, z: S_NOM_MIN, e: 0.3, ouEnLigne: true, tient: r.tient, depassement: Math.max(0, Math.round(r.bas - r.limite)) };
  }

  /**
   * Menus courts (v2.6.6, demande de Benjamin du 23/12) : noms agrandis jusqu'à 52 px s'il y a la place (sans couper un nom
   * de plus), puis espaces du bloc des plats agrandis pour remplir la hauteur jusqu'au bandeau (au plus 3 fois ceux de la maquette ;
   * au-delà, le bloc est centré). Les zones libres et le haut de l'image ne bougent pas.
   */
  function aererStory(ctx, menu, r44) {
    var z = S_NOM_MAX, r = r44;
    for (var zz = S_NOM_GRAND; zz > S_NOM_MAX; zz--) {
      var t = composerStory(ctx, menu, zz, 1, false, 2);
      if (t.tient && t.lignesTot === r44.lignesTot) { z = zz; r = t; break; }
    }
    var reste = Math.max(0, r.limite - r.bas), g = Math.min(S_AIR_MAX, 1 + reste / r.ressort);
    var decal = Math.max(0, reste - (g - 1) * r.ressort) / 2;
    var f = composerStory(ctx, menu, z, 1, false, 2, g, decal);
    return { ops: f.ops, z: z, e: 1, g: Math.round(g * 100) / 100, ouEnLigne: false, tient: f.tient, vide: Math.round(f.limite - f.bas + 20 * (g - 1)) };
  }

  function damierStory(ctx, y) {
    var c = S_DAM / 2, n = Math.ceil(SW / c);
    ctx.fillStyle = VERT;
    for (var r = 0; r < 2; r++) for (var i = 0; i < n; i++) if ((i + r) % 2 === 1) ctx.fillRect(i * c, y + r * c, c, c);
  }

  /** Dessine la story sur un canvas 1080 × 1920. Renvoie la mise en page retenue. */
  function dessinerStory(canvas, menu) {
    canvas.width = SW; canvas.height = SH;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = CREME; ctx.fillRect(0, 0, SW, SH);
    var mise = ajusterStory(ctx, menu);
    damierStory(ctx, 0); damierStory(ctx, SH - S_DAM);
    ctx.textBaseline = 'middle';
    mise.ops.forEach(function (o) {
      if (o.k === 'r') {
        ctx.fillStyle = o.c;
        if (o.rad) { rectArrondi(ctx, o.x, o.y, o.w, o.h, o.rad); ctx.fill(); } else ctx.fillRect(o.x, o.y, o.w, o.h);
      } else if (o.k === 'pill') {
        ctx.strokeStyle = o.c; ctx.lineWidth = o.lw || 3;
        rectArrondi(ctx, o.x + 1.5, o.y + 1.5, o.w - 3, o.h - 3, Math.min(20, (o.h - 3) / 2)); ctx.stroke();
      } else if (o.k === 'img') {
        if (logo) ctx.drawImage(logo, o.x, o.y, o.w, o.h);
      } else {
        police(ctx, o.s, o.w, o.z, o.ls);
        ctx.fillStyle = o.c; ctx.textAlign = o.a;
        ctx.fillText(o.t, o.x, o.y);
      }
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    return mise;
  }

  /* ---------- PDF d'une page, avec l'image JPEG du menu (aucune bibliothèque) ---------- */
  function pdfDepuisJpeg(jpeg, wPx, hPx) {
    var enc = new TextEncoder();
    var morceaux = [], pos = 0, offsets = [];
    function ajoute(x) { var b = typeof x === 'string' ? enc.encode(x) : x; morceaux.push(b); pos += b.length; }
    var Lpt = 595.28, Hpt = 841.89;
    ajoute('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    offsets[1] = pos; ajoute('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = pos; ajoute('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    offsets[3] = pos; ajoute('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + Lpt + ' ' + Hpt + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    offsets[4] = pos; ajoute('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + wPx + ' /Height ' + hPx + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    ajoute(jpeg); ajoute('\nendstream\nendobj\n');
    var contenu = 'q ' + Lpt + ' 0 0 ' + Hpt + ' 0 0 cm /Im0 Do Q';
    offsets[5] = pos; ajoute('5 0 obj\n<< /Length ' + contenu.length + ' >>\nstream\n' + contenu + '\nendstream\nendobj\n');
    var xref = pos;
    var t = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i = 1; i <= 5; i++) t += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    ajoute(t + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(pos), o = 0;
    morceaux.forEach(function (m) { out.set(m, o); o += m.length; });
    return out;
  }

  function canvasVersJpeg(canvas, qualite) {
    return new Promise(function (ok, ko) {
      canvas.toBlob(function (b) {
        if (!b) return ko(new Error('Image impossible à créer.'));
        b.arrayBuffer().then(function (a) { ok(new Uint8Array(a)); }, ko);
      }, 'image/jpeg', qualite || 0.9);
    });
  }

  function base64(octets) {
    var s = '', pas = 0x8000;
    for (var i = 0; i < octets.length; i += pas) s += String.fromCharCode.apply(null, octets.subarray(i, i + pas));
    return btoa(s);
  }

  /** PDF A4 du menu (environ 200 points par pouce). Renvoie { octets, base64, tient, depassement }. */
  function versPdf(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas');
      var mise = dessiner(c, menu, 1654);
      return canvasVersJpeg(c, 0.9).then(function (jpeg) {
        var pdf = pdfDepuisJpeg(jpeg, c.width, c.height);
        return { octets: pdf, base64: base64(pdf), tient: mise.tient, depassement: mise.depassement || 0, sansBoissons: !!mise.sansBoissons };
      });
    });
  }

  /** Image de la story 1080 × 1920 (maquette « Story B · Crème », B5 bis). Refusée si le menu ne tient vraiment pas (message clair). */
  function versStory(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas');
      var mise = dessinerStory(c, menu);
      if (!mise.tient) { var err = new Error('Trop de plats ou noms trop longs pour la story : raccourcissez quelques noms (les détails vont dans la description), puis republiez.'); err.story = true; throw err; }
      return canvasVersJpeg(c, 0.92).then(function (jpeg) { return { octets: jpeg, base64: base64(jpeg), largeur: SW, hauteur: SH, z: mise.z, e: mise.e, ouEnLigne: mise.ouEnLigne }; });
    });
  }

  /** Mise en page de la story sans fabriquer l'image (banc d'essai, aperçu). */
  function miseStory(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas'); c.width = 10; c.height = 10;
      return ajusterStory(c.getContext('2d'), menu);
    });
  }

  /** Vérifie seulement si le menu tient sur la page (sans créer de fichier). */
  function tient(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas'); c.width = 10; c.height = 10;
      return ajuster(c.getContext('2d'), menu);
    });
  }

  racine.BDSMenu = { chargerPolices: chargerPolices, dessiner: dessiner, dessinerStory: dessinerStory, miseStory: miseStory, versPdf: versPdf, versStory: versStory, tient: tient, euros: euros, jourLong: jourLong, titreFromages: titreFromages };
})(window);

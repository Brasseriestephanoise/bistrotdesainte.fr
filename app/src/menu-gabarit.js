/* Gabarit du menu du jour – Le Bistrot de Sainté (bloc 6).
 * Reprend le modèle Canva « formule du jour Bistrot » (A4 portrait, fond crème, vert sapin, damier haut et bas,
 * rubriques en capitales, nom du plat en gras vert, description en italique, « ou » entre les choix, « La carte » à droite).
 * Dessin sur un canvas (aucune bibliothèque externe), ajustement pour tenir sur une page, PDF d'une page et image verticale 1080 × 1920.
 * Unités : le modèle Canva fait 794 × 1123 points ; tout est calculé dans ces unités puis mis à l'échelle. */
(function (racine) {
  'use strict';
  var L = 794, H = 1123;
  var VERT = '#105E35', ENCRE = '#1f2a22', OR = '#9a7a2e', CREME = '#FCF8E4';
  var POLICE = 'PoppinsMenu';
  var policesPretes = null;

  /** Charge Poppins (fichiers du site) sous un nom propre au menu. */
  function chargerPolices(base) {
    if (policesPretes) return policesPretes;
    base = base || '/assets/fonts/';
    if (!window.FontFace || !document.fonts) { policesPretes = Promise.resolve(false); return policesPretes; }
    var defs = [['poppins-regular.woff', '400'], ['poppins-medium.woff', '500'], ['poppins-bold.woff', '700']];
    policesPretes = Promise.all(defs.map(function (d) {
      var f = new FontFace(POLICE, 'url(' + base + d[0] + ')', { weight: d[1], style: 'normal' });
      return f.load().then(function (x) { document.fonts.add(x); return true; }, function () { return false; });
    })).then(function (r) { return r.every(Boolean); });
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
    return new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  /* ---------- Mise en page : liste d'opérations de dessin, en unités du modèle ---------- */
  function police(ctx, style, poids, taille) { ctx.font = style + ' ' + poids + ' ' + taille + 'px ' + POLICE + ', Poppins, Arial, sans-serif'; }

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
   * Calcule la mise en page. e = espacement (1 = celui du modèle), f = taille du texte (1 = celle du modèle).
   * Renvoie { ops, hauteur } ; hauteur = bas du dernier élément.
   */
  function composer(ctx, menu, e, f) {
    var ops = [], y = 46;
    function texte(t, x, yy, style, poids, taille, couleur, align) { ops.push({ t: t, x: x, y: yy, s: style, w: poids, z: taille * f, c: couleur, a: align || 'left' }); }
    function largeurDe(t, style, poids, taille) { police(ctx, style, poids, taille * f); return ctx.measureText(t).width; }
    var lh = function (taille) { return taille * f * 1.28; };

    // Titre et date
    texte('formule du jour', L / 2, y, 'normal', 700, 21, VERT, 'center'); y += lh(21) * 0.9;
    if (menu.date) { texte(jourLong(menu.date), L / 2, y, 'normal', 500, 11.5, OR, 'center'); y += lh(11.5); }
    y += 10 * e;
    // Prix de la formule, sur deux colonnes
    var P = menu.prix || {};
    var colA = ['entrée + plat + dessert : ' + euros(P.complete), 'plat du jour : ' + euros(P.plat)];
    var colB = ['entrée + plat OU plat + dessert : ' + euros(P.deux), 'supp. fromage : ' + euros(P.fromage)];
    for (var i = 0; i < 2; i++) {
      texte(colA[i], 80, y, 'normal', 700, 10.5, VERT); texte(colB[i], 432, y, 'normal', 700, 10.5, VERT);
      y += lh(10.5) + 3 * e;
    }
    y += 22 * e;

    var largeurDesc = L - 88 - 60;
    function rubrique(titre, items, avecVeggie) {
      if (!items || !items.length) return;
      texte(titre, 70, y, 'normal', 700, 19, VERT); y += lh(19) + 6 * e;
      items.forEach(function (it, k) {
        if (k > 0) { texte('ou', 46, y + 1, 'normal', 700, 10.5, VERT); y += 0; }
        var nom = it.n || '';
        texte(nom, 88, y, 'normal', 700, 15, VERT);
        if (avecVeggie && it.v) texte('végétarien', 88 + largeurDe(nom, 'normal', 700, 15) + 10, y + 2, 'italic', 500, 10.5, OR);
        y += lh(15) * 0.92;
        if (it.d) {
          police(ctx, 'italic', 400, 11 * f);
          couper(ctx, it.d, largeurDesc).forEach(function (l) { texte(l, 88, y, 'italic', 400, 11, ENCRE); y += lh(11) * 0.92; });
        }
        y += 12 * e;
      });
      y += 12 * e;
    }
    rubrique('ENTRÉES', menu.e, false);
    rubrique('PLATS', menu.p, true);
    rubrique('DESSERTS', menu.s, false);
    if (menu.fromage) {
      texte('ET / OU', 40, y + 1, 'normal', 700, 10, VERT);
      texte('fromage', 88, y, 'normal', 700, 15, VERT); y += lh(15) * 0.92;
      if (menu.fromage !== true) { texte(String(menu.fromage), 88, y, 'italic', 400, 11, ENCRE); y += lh(11) * 0.92; }
      y += 20 * e;
    }
    var carte = (menu.carte || []).filter(function (c) { return c && c.n; });
    if (carte.length) {
      y += 14 * e;
      texte('LA CARTE', 560, y, 'normal', 700, 19, VERT, 'center'); y += lh(19) + 8 * e;
      carte.forEach(function (c) {
        if (c.p) texte(euros(c.p), 205, y + 1, 'normal', 700, 11, VERT, 'right');
        texte(c.n, 232, y, 'normal', 700, 13.5, VERT); y += lh(13.5) * 0.9;
        if (c.d) {
          police(ctx, 'italic', 400, 10.5 * f);
          couper(ctx, c.d, L - 232 - 50).forEach(function (l) { texte(l, 232, y, 'italic', 400, 10.5, ENCRE); y += lh(10.5) * 0.9; });
        }
        y += 9 * e;
      });
    }
    return { ops: ops, hauteur: y };
  }

  /**
   * Cherche la mise en page qui tient sur la page : d'abord les espaces (resserrés ou aérés), puis la taille du texte,
   * jusqu'à 85 % (minimum lisible). Renvoie { ops, e, f, tient }.
   */
  function ajuster(ctx, menu) {
    var bas = H - 22 - 26, essais = [], e, f, r;
    // 1. Espaces seuls, taille normale
    for (e = 2.4; e >= 0.5; e -= 0.05) { r = composer(ctx, menu, e, 1); if (r.hauteur <= bas) return { ops: r.ops, e: e, f: 1, tient: true }; }
    // 2. Espaces serrés, puis texte plus petit
    for (f = 0.97; f >= 0.85; f -= 0.03) { r = composer(ctx, menu, 0.5, f); essais.push(r); if (r.hauteur <= bas) return { ops: r.ops, e: 0.5, f: f, tient: true }; }
    r = composer(ctx, menu, 0.5, 0.85);
    return { ops: r.ops, e: 0.5, f: 0.85, tient: false, depassement: Math.round(r.hauteur - bas) };
  }

  function damier(ctx, y, k, largeur) {
    var c = 11 * k, n = Math.ceil(largeur / c);
    ctx.fillStyle = VERT;
    for (var r = 0; r < 2; r++) for (var i = 0; i < n; i++) if ((i + r) % 2 === 0) ctx.fillRect(i * c, y + r * c, c, c);
  }

  /** Dessine le menu sur un canvas de largeur donnée (A4 : hauteur proportionnelle). */
  function dessiner(canvas, menu, largeur, hauteurCanvas) {
    var k = largeur / L;
    var hPage = H * k;
    canvas.width = Math.round(largeur);
    canvas.height = Math.round(hauteurCanvas || hPage);
    var ctx = canvas.getContext('2d');
    var dy = ((hauteurCanvas || hPage) - hPage) / 2;
    ctx.fillStyle = CREME; ctx.fillRect(0, 0, canvas.width, canvas.height);
    var mise = ajuster(ctx, menu);
    damier(ctx, 0, k, canvas.width); damier(ctx, canvas.height - 22 * k, k, canvas.width);
    ctx.textBaseline = 'top';
    mise.ops.forEach(function (o) {
      police(ctx, o.s, o.w, o.z * k);
      ctx.fillStyle = o.c; ctx.textAlign = o.a;
      ctx.fillText(o.t, o.x * k, dy + o.y * k);
    });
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
        return { octets: pdf, base64: base64(pdf), tient: mise.tient, depassement: mise.depassement || 0 };
      });
    });
  }

  /** Image verticale 1080 × 1920 (pour la future story Instagram ; pas de publication ici). */
  function versStory(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas');
      dessiner(c, menu, 1080, 1920);
      return canvasVersJpeg(c, 0.92).then(function (jpeg) { return { octets: jpeg, base64: base64(jpeg), largeur: 1080, hauteur: 1920 }; });
    });
  }

  /** Vérifie seulement si le menu tient sur la page (sans créer de fichier). */
  function tient(menu) {
    return chargerPolices().then(function () {
      var c = document.createElement('canvas'); c.width = 10; c.height = 10;
      return ajuster(c.getContext('2d'), menu);
    });
  }

  racine.BDSMenu = { chargerPolices: chargerPolices, dessiner: dessiner, versPdf: versPdf, versStory: versStory, tient: tient, euros: euros, jourLong: jourLong };
})(window);

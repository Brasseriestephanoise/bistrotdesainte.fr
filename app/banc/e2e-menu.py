import json, subprocess, time, os, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node','serveur.js'], stdout=subprocess.PIPE, text=True, env=dict(os.environ, LAT='300', FROID='300', MENU='oui'))
while 'prêt' not in srv.stdout.readline(): pass
jet = json.load(open('jetons.json'))
LT = {'matches':[{'offset':0,'length':7,'message':'Faute de frappe possible.','replacements':[{'value':'Velouté'}]}]}
res = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for nom, vp in [('ordi', {'width':1180,'height':820}), ('mobile', {'width':390,'height':844})]:
        c = b.new_context(viewport=vp, accept_downloads=True); pg = c.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("try{localStorage.setItem('bdr:test:appareil','%s')}catch(e){}" % jet['J'])
        pg.route('https://api.languagetool.org/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(LT)))
        pg.goto('http://127.0.0.1:8090/'); pg.wait_for_selector('.carte')
        pg.wait_for_selector('.menu-midi .mm-fro', timeout=15000); res[nom+' écran du jour : fromages'] = pg.inner_text('.mm-fro'); res[nom+' écran du jour : végé'] = pg.locator('.menu-midi .vege').count()
        pg.screenshot(path='jour-'+nom+'.png')
        t0 = time.time(); pg.click('.hb:text-is("Menu du jour")'); pg.wait_for_selector('#menu-statut:has-text("Publié")'); res[nom+' date en-tête'] = pg.inner_text('.nav .date'); res[nom+' ouverture menu (s)'] = round(time.time()-t0, 2)
        pg.screenshot(path='menu-'+nom+'.png', full_page=True)
        res[nom+' champs fromages'] = pg.locator('input[placeholder^="Fromage "]').count(); res[nom+' cases végé'] = pg.locator('label:has-text("Végé") input').count()
        pg.fill('input[placeholder^="Fromage 3"]', 'Chèvre frais du Pilat')
        dj = pg.locator('input[placeholder^="Description du jour"]'); res[nom+' champ description du jour'] = dj.count(); res[nom+' pré-rempli'] = dj.input_value()
        dj.fill('betterave rôtie, chèvre frais, noix')
        # Modifier : faute volontaire puis correction
        pg.fill('input[placeholder="Nom du plat"] >> nth=0', 'Veloute de potimarron')
        pg.click('text=Vérifier l\'orthographe'); pg.wait_for_selector('.avert:has-text("Faute de frappe")')
        pg.click('.avert .puce:text-is("Velouté")'); v = pg.input_value('input[placeholder="Nom du plat"] >> nth=0'); res[nom+' correction'] = v
        # Aperçu
        pg.click('button:text-is("Aperçu")'); pg.wait_for_selector('.modale .aide:has-text("tient"), .modale .aide:has-text("réduit")', timeout=15000)
        pg.screenshot(path='apercu-'+nom+'.png')
        with pg.expect_download() as dl: pg.click('text=Télécharger le PDF')
        dl.value.save_as('menu-'+nom+'.pdf'); pg.click('.modale >> text=Fermer')
        # Republier
        t0 = time.time(); pg.click('button:text-is("Republier")'); pg.wait_for_selector('.modale >> text=Aucun mail n\'est envoyé aux clients')
        conf = pg.inner_text('.modale'); pg.click('.modale .btn.principal')
        pg.wait_for_selector('.voile.attente .btn:text-is("OK")', timeout=30000); res[nom+' republication (s)'] = round(time.time()-t0, 2)
        res[nom+' fenêtre fin'] = pg.inner_text('.voile.attente .boite'); pg.click('.voile.attente .btn:text-is("OK")')
        pg.wait_for_selector('#menu-statut:has-text("Publié")', timeout=20000)
        res[nom+' confirmation sans adresse'] = '@' not in conf
        # Historique
        pg.click('text=← Réservations'); pg.wait_for_selector('.menu-midi'); pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_selector('.menu-midi'); pg.wait_for_timeout(1500)
        loc = pg.locator('.menu-midi .mm-l:has-text("À la carte")'); res[nom+' écran du jour : à la carte'] = loc.inner_text() if loc.count() else 'absent'
        if nom == 'ordi': pg.screenshot(path='/tmp/jour-carte.png')
        pg.click('.hb:text-is("Menu du jour")'); pg.wait_for_selector('#menu-statut')
        pg.click('text=Historique'); pg.wait_for_selector('.modale .ligne'); res[nom+' historique'] = pg.locator('.modale .ligne').count(); pg.click('.modale >> text=Fermer')
        res[nom+' erreurs'] = errs
        c.close()
    # Patron : onglet La carte
    c = b.new_context(viewport={'width':1180,'height':820}); pg = c.new_page()
    pg.add_init_script("try{localStorage.setItem('bdr:test:appareil','%s');localStorage.setItem('bdr:test:session',JSON.stringify({s:'%s',email:'proprietaire@exemple.fr',nom:'Compte BBV',expire:Date.now()+3600e3}))}catch(e){}" % (jet['J'], jet['S']))
    pg.goto('http://127.0.0.1:8090/#/patron/carte'); pg.wait_for_selector('text=La carte (plats à l\'année)')
    pg.fill('input[placeholder="Nouveau plat"]', 'Croque du Bistrot'); pg.fill('input[placeholder^="Prix"] >> nth=-1', '12'); pg.click('button:text-is("Ajouter")')
    pg.wait_for_selector('text=Plat enregistré'); pg.wait_for_timeout(1200)
    res['carte ajout'] = pg.evaluate("[...document.querySelectorAll('input')].some(i => i.value === 'Croque du Bistrot')")
    pg.screenshot(path='patron-carte.png', full_page=True)
    # Patron : onglet Boissons du midi (v2.5)
    pg.goto('http://127.0.0.1:8090/#/patron/boissons'); pg.wait_for_selector('text=Boissons du midi (encadré du PDF)')
    res['boissons lignes'] = pg.evaluate("[...document.querySelectorAll('input')].filter(i => i.placeholder !== 'Ordre' && i.type !== 'number').map(i => i.value).filter(Boolean)")
    pg.screenshot(path='patron-boissons.png', full_page=True)
    # v2.5.1 : un nom long coché « Végé » revient à la ligne (il débordait sur la colonne de droite)
    res['végé long : lignes'] = pg.evaluate('''() => window.BDSMenu.chargerPolices().then(() => { const c = document.createElement('canvas');
      const mise = window.BDSMenu.dessiner(c, { date: '2026-12-11', prix: {}, e: [{ n: 'TEST VEGE canard laquérôtie à la tomate et au poivron', v: 1 }], p: [], s: [], fro: {}, carte: [] }, 794);
      return mise.ops.filter(o => o.k === 't' && /canard|poivron/.test(o.t)).length; })''')
    # Ajustement : l'encadré est retiré avant de refuser la publication
    res['ajustement'] = pg.evaluate('''() => window.BDSMenu.chargerPolices().then(async () => {
      const bo = { t: 'SUGGESTIONS BOISSONS DU BISTROT', nt: 'Retrouvez la carte des boissons sous votre menu.', l: [{ n: 'Vins à la verse', d: 'Viognier (blanc) ou Côtes du Forez de Stéphanie Guillot (rouge)', p: 'pichet 25 cl · 6,50€ / 50 cl · 12€' }, { n: 'Badoit ou Montarcher 1 L', p: '5€' }, { n: '14 bières pression brassées près d\\'ici', d: 'La Brasserie Stéphanoise et La Part des Autres. Demandez la bière du moment !' }] };
      const out = [];
      for (let n = 0; n < 40; n++) {
        const carte = Array.from({ length: n }, (_, i) => ({ n: 'Plat de la carte ' + i, d: 'une description assez longue pour prendre deux lignes dans la colonne de droite du menu', p: '13' }));
        const m = { date: '2026-12-11', prix: { complete: 20, deux: 17, plat: 14 }, e: [{ n: 'Entrée' }], p: [{ n: 'Plat' }], s: [{ n: 'Dessert' }], fro: {}, carte, boissons: bo };
        const r = await window.BDSMenu.tient(m); out.push((r.tient ? 'T' : 'N') + (r.sansBoissons ? 'x' : ''));
      }
      return out.join(' ');
    })''')
    # Page Le midi (essai)
    for nom, vp in [('ordi', {'width':1180,'height':820}), ('mobile', {'width':390,'height':844})]:
        pg.set_viewport_size(vp); t0 = time.time()
        pg.goto('http://127.0.0.1:8090/app/test/le-midi-essai.html'); pg.wait_for_selector('.bds-mj', timeout=10000); res['le midi '+nom+' (s)'] = round(time.time()-t0, 2)
        res['le midi date '+nom] = pg.inner_text('.bds-mj .date')
        res['le midi damiers'] = pg.locator('#menu-du-jour .damier').count()
        res['le midi : carte absente'] = pg.locator('.bds-mj >> text=Croque du Bistrot').count() == 0 and pg.locator('.bds-mj >> text=20').count() == 0; res['le midi : « ou » absents'] = pg.locator('.bds-mj >> text=/^ou$/').count() == 0; res['le midi : lignes'] = pg.locator('.bds-mj .row').count()
        pg.locator('#menu-du-jour').screenshot(path='lemidi-'+nom+'.png')
    b.close()
srv.kill()
print(json.dumps(res, ensure_ascii=False, indent=1))

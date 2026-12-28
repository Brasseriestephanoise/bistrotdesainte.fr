# Essai dans Chrome du bloc 7 (v2.6) en simulation : rappel, publication du menu avec l'image, story, onglet Instagram.
import json, subprocess, time, os
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node','serveur.js'], stdout=subprocess.PIPE, text=True, env=dict(os.environ, LAT='300', FROID='300', MENU='oui', STORY='oui'))
while 'prêt' not in srv.stdout.readline(): pass
jet = json.load(open('jetons.json'))
res = {}
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for nom, vp in [('ordi', {'width':1180,'height':820}), ('mobile', {'width':390,'height':844})]:
        c = b.new_context(viewport=vp); pg = c.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("try{localStorage.setItem('bdr:test:appareil','%s')}catch(e){}" % jet['J'])
        pg.goto('http://127.0.0.1:8090/'); pg.wait_for_selector('.carte')
        if nom == 'ordi':
            pg.wait_for_selector('text=pas encore la story', timeout=10000); res['rappel écran du jour'] = pg.locator('text=pas encore la story').count()
            pg.click('.hb:text-is("Menu du jour")'); pg.wait_for_selector('#menu-statut:has-text("Publié")')
            res['sans image'] = pg.locator('text=n\'a pas été rangée').count()
            t0 = time.time(); pg.click('.btn.principal:text-is("Republier")'); pg.click('.voile .btn.principal:text-is("Republier")')
            # attente image par image (rAF) : Chrome sans écran n'encode le JPEG du PDF que pendant les temps morts entre deux images
            pg.wait_for_function("!!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('en story'))", timeout=30000); res['republication avec image (s)'] = round(time.time()-t0, 2)
            pg.wait_for_selector('.voile.attente .btn:text-is("OK")', timeout=30000); res['fenêtre fin menu'] = pg.inner_text('.voile.attente .boite')
            pg.screenshot(path='attente-menu-fin-ordi.png'); pg.click('.voile.attente .btn:text-is("OK")')
            res['bouton'] = pg.inner_text('button:has-text("en story")')
            pg.click('button:has-text("en story")'); pg.wait_for_selector('.voile img[alt="Image de la story"]')
            im = pg.evaluate("(() => { const i = document.querySelector('.voile img[alt=\"Image de la story\"]'); return [i.naturalWidth, i.naturalHeight]; })()")
            res['image de confirmation'] = im
            res['texte confirmation'] = pg.inner_text('.voile .info')
            pg.screenshot(path='story-confirmation-'+nom+'.png')
            t0 = time.time(); pg.click('.voile .btn.principal:text-is("Publier la story")')
            pg.wait_for_selector('.voile.attente .btn:text-is("OK")', timeout=30000); res['story (s)'] = round(time.time()-t0, 2)
            res['fenêtre fin story'] = pg.inner_text('.voile.attente .boite'); pg.screenshot(path='attente-story-fin-ordi.png'); pg.click('.voile.attente .btn:text-is("OK")')
            pg.wait_for_selector('.panneau:has-text("STORY") >> text=SIMULATION à', timeout=20000)
            res['états'] = pg.locator('.panneau:has-text("STORY") .aide').all_inner_texts()[:2]
            res['bouton après'] = pg.locator('button:has-text("en story")').count()
            pg.click('.hb:text-is("← Réservations")'); pg.wait_for_selector('.carte'); time.sleep(1.5)
            res['rappel après la story'] = pg.locator('text=pas encore la story').count()
        else:
            pg.click('.hb:text-is("Menu du jour")'); pg.wait_for_selector('text=SIMULATION à', timeout=15000)
        pg.screenshot(path='story-menu-'+nom+'.png', full_page=True)
        # Onglet patron Instagram
        pg.add_init_script("try{localStorage.setItem('bdr:test:session',JSON.stringify({s:'%s',email:'proprietaire@exemple.fr',nom:'Compte BBV',expire:Date.now()+3600e3}))}catch(e){}" % jet['S'])
        pg.goto('http://127.0.0.1:8090/#/patron/instagram'); pg.reload(); pg.wait_for_selector('text=Dernières stories')
        res[nom+' instagram : clé'] = pg.inner_text('.ligne:has-text("Clé Meta") .aide')
        res[nom+' instagram : historique'] = pg.locator('.ligne:has-text("SIMULATION")').count()
        res[nom+' champ clé'] = pg.get_attribute('input[placeholder^="Coller ici"]', 'type')
        pg.fill('input[placeholder^="Coller ici"]', 'pas-une-cle'); pg.click('button:has-text("Enregistrer la clé")'); time.sleep(1.2)
        res[nom+' clé refusée, champ vidé'] = pg.input_value('input[placeholder^="Coller ici"]') == ''
        pg.screenshot(path='patron-instagram-'+nom+'.png', full_page=True)
        res[nom+' débordement'] = pg.evaluate('document.documentElement.scrollWidth > window.innerWidth')
        res[nom+' erreurs'] = errs
        c.close()
    b.close()
finally:
    srv.kill()
print(json.dumps(res, ensure_ascii=False, indent=1))

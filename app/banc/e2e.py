import json, subprocess, time, os
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node','serveur.js'], stdout=subprocess.PIPE, text=True, env=dict(os.environ, LAT='300', FROID='300'))
while 'prêt' not in srv.stdout.readline(): pass
jet = json.load(open('jetons.json'))
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width':1180,'height':820}); pg = c.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('bdr:test:appareil','%s');localStorage.setItem('bdr:test:session',JSON.stringify({s:'%s',email:'proprietaire@exemple.fr',nom:'Compte BBV',expire:Date.now()+3600e3}))}catch(e){}" % (jet['J'], jet['S']))
    pg.goto('http://127.0.0.1:8090/'); pg.wait_for_selector('.carte')
    # Nouvelle réservation en doublon (même nom) → avertissement puis enregistrement
    pg.click('text=+ Réservation'); pg.fill('.modale input[placeholder="Nom du client"]','Dupont'); pg.fill('.modale input[type=tel]','0699887766')
    pg.click('.modale .puce:text-is("4")'); pg.click('.modale .puce:text-is("12:30")'); pg.fill('.modale input[placeholder^="Ex. arachides"]','gluten')
    pg.click('.modale >> text=Réserver'); pg.wait_for_timeout(300); pg.screenshot(path='dbl.png')
    av = pg.inner_text('.modale'); pg.click('text=Enregistrer quand même')
    pg.wait_for_selector('.carte.attente'); pg.wait_for_function("!document.querySelector('.badge.att')", timeout=10000)
    print('doublon détecté:', 'Doublon possible' in av, '| allergie affichée:', pg.locator('.badge.al').count())
    for o in ['appareils','patrons','reglages','sauvegardes','donnees']:
        pg.goto('http://127.0.0.1:8090/#/patron/'+o); pg.wait_for_timeout(900)
        if o=='sauvegardes':
            pg.click('text=Sauvegarder maintenant'); pg.wait_for_timeout(900)
        if o=='donnees':
            pg.fill('input[placeholder^="Téléphone complet"]','06 10 22 33 44'); pg.click('text=Chercher'); pg.wait_for_timeout(900)
        pg.screenshot(path='patron-'+o+'.png', full_page=True)
    pg.goto('http://127.0.0.1:8090/#/patron/sauvegardes'); pg.wait_for_timeout(800)
    pg.click('.ligne .act >> nth=0'); pg.wait_for_timeout(300)
    dis = pg.locator('.modale .btn.principal').is_disabled(); pg.fill('.modale input','restaurer'); en = pg.locator('.modale .btn.principal').is_enabled()
    pg.screenshot(path='restaurer.png'); pg.click('.modale >> text=Retour')
    print('restaurer verrouillé avant mot-clé:', dis, 'puis ouvert:', en, '| erreurs:', errs)
    b.close()
srv.kill()

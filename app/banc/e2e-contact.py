import subprocess, time, os
from playwright.sync_api import sync_playwright
def serveur(contact):
    srv = subprocess.Popen(['node','serveur.js'], stdout=subprocess.PIPE, text=True, env=dict(os.environ, LAT='2500', FROID='2500', CONTACT=contact))
    while 'prêt' not in srv.stdout.readline(): pass
    return srv
URL='http://127.0.0.1:8090/contact-essai.html'
with sync_playwright() as p:
    b = p.chromium.launch()
    # A) formulaire fermé côté serveur : le repli reste
    srv = serveur('non'); c = b.new_context(viewport={'width':390,'height':844}); pg = c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(4000)
    print('A fermé  : formulaire affiché =', pg.locator('form.bds-f').count(), '| repli visible =', pg.locator('.repli').is_visible())
    c.close(); srv.kill(); time.sleep(0.5)
    # B) ouvert : présélection, envoi, accusé après confirmation
    srv = serveur('oui'); c = b.new_context(viewport={'width':390,'height':844}); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    t0=time.time(); pg.goto(URL + '?sujet=privatisation#nous-ecrire'); pg.wait_for_selector('form.bds-f', timeout=15000); t_form=time.time()-t0
    print('B ouvert : formulaire après %.1f s (1re visite) | repli caché =' % t_form, not pg.locator('.repli').is_visible(), '| sujet présélectionné =', pg.input_value('#bds-sujet'))
    pg.fill('#bds-nom','Léa Martin'); pg.fill('#bds-email','lea@exemple.fr'); pg.fill('#bds-msg','Bonjour, nous voudrions privatiser l\'étage pour 40 personnes le 12 février.')
    print('   sans téléphone : bouton bloqué =', pg.locator('button.bds-b').is_disabled())
    pg.fill('#bds-tel','06 12'); pg.locator('#bds-tel').blur(); print('   téléphone trop court : message =', pg.inner_text('#bds-aide-tel'), '| bloqué =', pg.locator('button.bds-b').is_disabled())
    pg.screenshot(path='contact-tel.png')
    pg.fill('#bds-tel','06 12 34 56 78'); print('   téléphone bon : bouton actif =', pg.locator('button.bds-b').is_enabled(), '| message =', repr(pg.inner_text('#bds-aide-tel')))
    pg.wait_for_timeout(3000)
    pg.click('button.bds-b'); pg.wait_for_timeout(300)
    print('   pendant l\'envoi : bouton =', pg.inner_text('button.bds-b'), '| accusé déjà affiché =', pg.locator('.bds-ok').count())
    pg.screenshot(path='contact-envoi.png')
    pg.wait_for_selector('.bds-ok', timeout=15000); print('   accusé :', pg.inner_text('.bds-ok').replace('\n',' '))
    pg.screenshot(path='contact-ok.png')
    # 2e visite : formulaire immédiat (mémoire 24 h)
    t0=time.time(); pg.goto(URL); pg.wait_for_selector('form.bds-f'); print('   2e visite : formulaire après %.2f s' % (time.time()-t0))
    pg.select_option('#bds-sujet','recrutement'); print('   candidature : champ PDF visible =', pg.locator('#bds-pj').is_visible())
    pg.screenshot(path='contact-form.png', full_page=True)
    c.close(); srv.kill(); time.sleep(0.5)
    # C) serveur injoignable : repli
    c = b.new_context(viewport={'width':1280,'height':800}); pg = c.new_page(); pg.goto('about:blank')
    print('C injoignable : (pas de serveur d\'API)'); 
    c.close(); b.close()
    print('erreurs JS :', errs)

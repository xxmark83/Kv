"""Landscape touch input smoke test with Chromium device emulation."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('pak',type=Path)
args=parser.parse_args()
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True,device_scale_factor=1)
    page.add_init_script("sessionStorage.setItem('reborn.compat','1')")
    page.goto('http://127.0.0.1:3000');page.click('#new');page.locator('#pick').wait_for()
    page.set_input_files('#file',str(args.pak.resolve()))
    page.wait_for_function("!document.querySelector('#game').hidden && !document.querySelector('dialog').open")
    game=page.frames[1]
    stick=game.locator('#pad').bounding_box();assert stick
    x=stick['x']+stick['width']/2;y=stick['y']+stick['height']/2
    before=game.evaluate('CL.entities[CL.state.viewentity].origin.slice()')
    session=page.context.new_cdp_session(page)
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y-32}]})
    page.wait_for_timeout(600)
    session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    after=game.evaluate('CL.entities[CL.state.viewentity].origin.slice()')
    assert before!=after,(before,after)
    ammo=game.evaluate('CL.state.stats[Def.stat.ammo]')
    fire=game.locator('[data-cmd="+attack"]').bounding_box()
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':fire['x']+8,'y':fire['y']+8}]})
    page.wait_for_timeout(400);session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    game.wait_for_function('CL.state.stats[Def.stat.ammo]<'+str(ammo))
    print({'before':before,'after':after,'ammoBefore':ammo,'ammoAfter':game.evaluate('CL.state.stats[Def.stat.ammo]')})
    browser.close()

"""Landscape touch input smoke test with Chromium device emulation."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True,device_scale_factor=1)
    page.add_init_script("sessionStorage.setItem('reborn.compat','1')")
    import os
    page.goto(os.getenv('QUAKE_URL','http://127.0.0.1:3000'));page.click('#new')
    page.wait_for_function("!document.querySelector('#game').hidden && !document.querySelector('dialog').open",timeout=90000)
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
    fire_x=fire['x']+fire['width']/2
    fire_y=fire['y']+fire['height']/2
    yaw,pitch=game.evaluate('[CL.state.viewangles[1],CL.state.viewangles[0]]')
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':fire_x,'y':fire_y}]})
    session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':fire_x-22,'y':fire_y-18}]})
    game.wait_for_function('CL.state.stats[Def.stat.ammo]<'+str(ammo))
    game.wait_for_function('yaw=>Math.abs(CL.state.viewangles[1]-yaw)>1',arg=yaw)
    game.wait_for_function('pitch=>CL.state.viewangles[0]<pitch-1',arg=pitch)
    session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    game.wait_for_function('CL.state.onground')
    z=game.evaluate('CL.entities[CL.state.viewentity].origin[2]')
    jump=game.locator('[data-cmd="+jump"]').bounding_box()
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':jump['x']+26,'y':jump['y']+26}]})
    game.wait_for_function('z=>CL.entities[CL.state.viewentity].origin[2]>z+6',arg=z)
    peak=game.evaluate('CL.entities[CL.state.viewentity].origin[2]')
    session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    game.wait_for_function('CL.state.onground')
    game.wait_for_function("/^[1-9][0-9]* FPS$/.test(document.querySelector('#frame-rate').textContent)")
    print({'before':before,'after':after,'ammoBefore':ammo,'ammoAfter':game.evaluate('CL.state.stats[Def.stat.ammo]'),
           'jumpStart':z,'jumpSample':peak,'fps':game.locator('#frame-rate').inner_text()})
    browser.close()

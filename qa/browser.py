"""Run against the production preview using the bundled shareware distribution.
Set QUAKE_OFFSCREEN=1 on systems without a browser/GPU shared-image compositor.
"""
import argparse,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--url',default='http://127.0.0.1:3000')
parser.add_argument('--chromium')
args=parser.parse_args()
root=Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=args.chromium,args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-gpu-watchdog'])
    page=browser.new_page(viewport={'width':960,'height':600})
    if os.getenv('QUAKE_OFFSCREEN'):page.add_init_script(path=str(root/'offscreen.js'))
    page.goto(args.url)
    page.wait_for_function("document.querySelector('#backend').textContent!=='Initializing'")
    if os.getenv('QUAKE_OFFSCREEN'):page.evaluate('captureGPUFrame()')
    page.screenshot(path=str(root/'chamber.jpg'),type='jpeg',quality=90)
    page.click('#inspect');assert page.locator('body').get_attribute('class')=='inspection';page.click('#inspect')
    page.click('#options');print(page.locator('#stats').inner_text(),flush=True);page.locator('#skill').select_option(index=1);page.click('#close')
    with page.expect_response(lambda r:r.url.endswith('/shareware/quake106.zip')) as archive:
        page.click('#new')
    assert archive.value.ok
    page.wait_for_function("!document.querySelector('#game').hidden && !document.querySelector('dialog').open",timeout=90000)
    world=page.frames[1]
    assert world.evaluate('CL.state.worldmodel.name')=='maps/e1m1.bsp'
    if os.getenv('QUAKE_OFFSCREEN'):
        world.wait_for_function('window.worldGPU?.frames>1 && !worldGPU.lost')
        world.evaluate('captureGPUFrame()')
    world.wait_for_function('CL.cls.signon===4 && SCR.con_current===0',timeout=90000)
    start=world.evaluate('CL.entities[CL.state.viewentity].origin.slice()')
    canvas = world.locator('#mainwindow')
    canvas.click(position={'x':120,'y':120})
    world.wait_for_function("document.pointerLockElement===VID.mainwindow")
    # Headless Chromium can zero the hardware movement deltas after pointer lock.
    # Feed relative deltas through the real DOM handler after securing real pointer lock.
    start_pitch=world.evaluate('CL.state.viewangles[0]')
    world.evaluate("document.dispatchEvent(new MouseEvent('mousemove',{movementY:-48}))")
    world.wait_for_function('pitch=>CL.state.viewangles[0]<pitch-1',arg=start_pitch)
    up=world.evaluate('CL.state.viewangles[0]')
    world.evaluate("document.dispatchEvent(new MouseEvent('mousemove',{movementY:72}))")
    world.wait_for_function('pitch=>CL.state.viewangles[0]>pitch+1',arg=up)
    page.keyboard.down('w')
    try:
        world.wait_for_function('origin=>Math.hypot(...CL.entities[CL.state.viewentity].origin.slice(0,2).map((v,i)=>v-origin[i]))>2',
                                arg=start, timeout=10000)
    finally:
        page.keyboard.up('w')
    world.evaluate("episodeAction('pause')");page.click('#save')
    page.wait_for_function("document.querySelector('#msg')?.textContent==='Game saved.'")
    save=page.evaluate("localStorage.getItem('Quake.id1/reborn.sav')")
    assert 'e1m1' in save
    page.click('#leave')
    page.reload()
    page.click('#continue')
    page.wait_for_function("!document.querySelector('#game').hidden && !document.querySelector('dialog').open",timeout=90000)
    world=page.frames[1]
    world.wait_for_function('CL.cls.signon===4');page.wait_for_timeout(400)
    # Exercise original QuakeC trigger logic through server collision. This places
    # the test player inside a trigger and does not establish a complete playthrough.
    world.evaluate("""name=>{
      const v=PR.entvars, player=SV.svs.clients[0].edict;
      const trigger=SV.server.edicts.find(e=>e && !e.free && PR.GetString(e.v_int[v.classname])===name);
      if(!trigger)throw Error('Missing fixture '+name);
      for(let i=0;i<3;i++)player.v_float[v.origin+i]=(trigger.v_float[v.absmin+i]+trigger.v_float[v.absmax+i])*.5;
      SV.LinkEdict(player,true);
    }""",'trigger_secret')
    world.wait_for_function('CL.state.stats[Def.stat.secrets]>0')
    world.evaluate("""()=>{
      const v=PR.entvars,p=SV.svs.clients[0].edict;
      const t=SV.server.edicts.find(e=>e && !e.free && PR.GetString(e.v_int[v.classname])==='trigger_changelevel');
      for(let i=0;i<3;i++)p.v_float[v.origin+i]=(t.v_float[v.absmin+i]+t.v_float[v.absmax+i])*.5;
      SV.LinkEdict(p,true);
    }""")
    world.wait_for_function('CL.state.intermission===1')
    print(json.dumps(world.evaluate("({map:CL.state.worldmodel.name,health:CL.state.stats[0],secrets:CL.state.stats[Def.stat.secrets],intermission:CL.state.intermission,gpuWorldFrames:window.worldGPU?.frames??0,simulationFrames:Host.framecount})")))
    browser.close()

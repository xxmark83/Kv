"""Capture live menu in landscape and portrait on a software WebGPU adapter."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('out',type=Path)
parser.add_argument('--url',default='http://127.0.0.1:3031')
parser.add_argument('--gl',action='store_true')
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-gpu-watchdog'])
    page=browser.new_page(viewport={'width':1280,'height':720})
    page.on('pageerror',lambda e: print(e,flush=True))
    page.on('console',lambda m: print(m.type,m.text[:1500],flush=True) if m.type in ('error','warning') else None)
    if args.gl:
        page.add_init_script('sessionStorage.setItem("reborn.compat","1")')
    else:
        page.add_init_script(path=str(Path(__file__).with_name('offscreen.js')))
    page.goto(args.url)
    page.wait_for_function("document.querySelector('#backend').textContent!=='Initializing'",timeout=90000)
    print(page.locator('#backend').inner_text(),page.locator('#live').inner_text(),flush=True)
    for name in ['menu','portrait']:
        if name=='portrait':
            page.set_viewport_size({'width':390,'height':844})
        page.wait_for_timeout(3800)
        if not args.gl:
            page.evaluate('captureGPUFrame()')
        page.screenshot(path=str(args.out/(name+'.jpg')),quality=95)
    page.click('#options')
    for i in [0,1,2,3,4]:
        page.select_option('#profile',index=i)
        assert page.evaluate("JSON.parse(localStorage['reborn.settings']).profile")==i
    print(page.locator('#stats').inner_text())
    browser.close()

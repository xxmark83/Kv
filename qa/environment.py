"""Capture matched E1M1 cameras with and without enhanced art in desktop Chromium."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path, help='Local directory for the original game screenshots')
parser.add_argument('--flat-architecture', action='store_true', help='Disable sculpted geometry in the game settings')
parser.add_argument('--url', default='http://127.0.0.1:3000')
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
# Spawn, a bank above the main pool, and the original intermission camera placements.
cameras = {
    'spawn': ([480, -352, 96], [0, 90, 0]),
    'stairs': ([179, 2972, -126], [8, 180, 0]),
    'stair-detail': ([104, 2973, -86], [19, 173, 0]),
    'fractures': ([470, -319, 104], [12, 72, 0]),
    'water': ([187, 1206, -258], [20, 90, 0]),
    'bridge': ([-112, 704, 56], [20, 45, 0]),
    'courtyard': ([-208, 2736, 192], [20, 225, 0]),
    'service': ([240, 2664, 104], [20, 120, 0]),
    'exit': ([1376, 1936, 64], [20, 135, 0]),
}

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader',
                                       '--use-angle=swiftshader', '--disable-gpu-watchdog'])
    page = browser.new_page(viewport={'width': 960, 'height': 600})
    page.add_init_script(path=str(Path(__file__).with_name('offscreen.js')))
    page.goto(args.url)
    if args.flat_architecture:
        page.click('#options')
        page.locator('#sculptedWorld').uncheck()
        page.click('#close')
    page.click('#new')
    page.wait_for_function("!document.querySelector('#game').hidden && !document.querySelector('dialog').open",
                           timeout=90000)
    world = page.frames[1]
    world.wait_for_function('window.worldGPU?.frames>4 && !worldGPU.lost && CL.cls.signon===4')
    world.wait_for_function("Host.realtime>1.3 && SCR.con_current===0", timeout=60000)
    world.evaluate("episodeAction('pause')")
    page.wait_for_function("document.querySelector('#back')!==null")
    page.evaluate("document.querySelector('dialog').close()")
    counts = world.evaluate("""() => {
      window.spawnView=[R.refdef.vieworg.slice(),R.refdef.viewangles.slice()];
      SCR.con_current=0;
      Key.dest.value=Key.dest.game;
      const render=R.RenderView;
      R.RenderView=()=>{
        R.refdef.vieworg=window.camera[0].slice();
        R.refdef.viewangles=window.camera[1].slice();
        render();
      };
      const draw=gl.drawArrays.bind(gl);
      gl.drawArrays=(...args)=>{
        const p=GL.currentProgram;
        if(p?.identifier==='Turbulent' && gl.getUniform(p.program,p.uTransmit)>.5)window.waterDraws++;
        if(p?.identifier==='Brush' && gl.getUniform(p.program,p.uNativeWorld)>.5){
          window.depthDraws++;
          window.depthVertices+=args[2];
        }
        draw(...args);
      };
      return {...LevelArt.counts,...CL.state.worldmodel.sculptStats};
    }""")
    assert counts['corners'] and counts['conduits'] and counts['fixtures'], counts
    if args.flat_architecture:
        assert 'sculptTriangles' not in counts, counts
    else:
        assert all(counts[k]>0 for k in ('chippedEdges','arches','buttresses','wallPanels','slabs','splitSlabs','rockFaces','wallFractures','reinforcedSplits')), counts
    print(counts, flush=True)
    heights = world.evaluate("""() => [8, 24, 56, 88, 120].map(x => {
      const t=SV.Move([x,2976,-50],Vec.origin,Vec.origin,[x,2976,-205],1,SV.svs.clients[0].edict);
      if(t.startsolid || t.fraction>=1)throw Error('Missing stair tread');
      return Math.round(t.endpos[2]);
    })""")
    flash = world.evaluate('''() => {
      window.camera=window.spawnView;
      const light=CL.AllocDlight(-1);
      light.muzzle=true;
      light.origin=[...R.refdef.vieworg];
      light.radius=196;
      light.die=CL.state.time+.1;
      R.PushDlights();
      const shadedBefore=R.litSurfaces.size;
      LevelArt.update();
      const shaderRadius=LevelArt.lights[3];
      light.radius=0;
      return {shadedBefore,shaderRadius};
    }''')
    assert flash == {'shadedBefore': 0, 'shaderRadius': 196}, flash
    print('Server stair heights', heights, flush=True)
    assert heights == [-96, -112, -128, -144, -160], heights
    for name, camera in cameras.items():
        for enhanced in (False, True):
            stats = world.evaluate("""async ([camera,enhanced,spawn])=>{
              window.camera=spawn?window.spawnView:camera;
              LevelArt.enabled=enhanced;
              R.oldviewleaf=null;
              R.drawviewmodel.value=Number(spawn);
              window.waterDraws=0;window.depthDraws=0;window.depthVertices=0;
              const start=worldGPU.frames;
              SCR.UpdateScreen();
              await captureGPUFrame();
              return {frames:worldGPU.frames-start,waterDraws,depthDraws,depthVertices,world:R.worldDrawStats,glError:gl.getError(),lost:!!worldGPU.lost};
            }""", [camera, enhanced, name == 'spawn'])
            assert stats['frames'] == 1 and not stats['lost'] and not stats['glError'], stats
            assert stats['depthDraws'] == stats['world']['batches'], stats
            if name == 'water':
                assert (stats['waterDraws'] > 0) == enhanced, stats
            label = 'after' if enhanced else 'before'
            page.screenshot(path=str(args.output / f'{name}-{label}.jpg'), quality=94)
        print(name, stats, flush=True)
    browser.close()

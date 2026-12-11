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
    'gate': ([1312, 772, -212], [0, 270, 0]),
    'teleporter': ([1312, 958, -366], [0, 90, 0]),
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
    page.on('console', lambda m: print(m.type, m.text[:1000], flush=True) if m.type in ('warning','error') else None)
    page.on('pageerror', lambda e: print(str(e),flush=True))
    page.add_init_script("localStorage.setItem('reborn.settings',JSON.stringify({profile:4,showFps:false}))")
    page.add_init_script("window.addEventListener('message',e=>{if(e.data.type && e.data.type!=='weather')console.warn(JSON.stringify(e.data).slice(0,200));})")
    page.goto(args.url)
    if args.flat_architecture:
        page.click('#options')
        page.locator('#sculptedWorld').uncheck()
        page.click('#close')
    page.evaluate("document.querySelector('#new').click()")
    page.wait_for_function("document.querySelector('#reason') || (!document.querySelector('#game').hidden && !document.querySelector('dialog').open)",
                           timeout=180000)
    assert not page.locator('#reason').count(),page.locator('#reason').inner_text()
    world = page.frames[1]
    world.wait_for_function('window.worldGPU?.frames>4 && !worldGPU.lost && CL.cls.signon===4',timeout=90000)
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
      return {areas:Storm.zones.map(z=>[z.label,z.faces,z.count]),columns:Storm.columns,gates:Storm.gates,...LevelArt.counts,...CL.state.worldmodel.sculptStats};
    }""")
    assert counts['corners'] and counts['conduits'] and counts['fixtures'], counts
    if args.flat_architecture:
        assert 'sculptTriangles' not in counts, counts
    else:
        assert all(counts[k]>0 for k in ('chippedEdges','arches','buttresses','wallPanels','slabs','splitSlabs','rockFaces','wallFractures','reinforcedSplits')), counts
        assert all(counts[k]>0 for k in ('crests','links','grilles','rivets')), counts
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
    assert counts['columns'] > 0 and len(counts['gates'])==2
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
    # Diagnostic GPU queue fences are deliberately outside the production renderer.
    perf=world.evaluate("""async () => {
      const out=[];
      window.camera=window.spawnView;
      const queue=worldGPU.device.queue;
      const adapter=await navigator.gpu.requestAdapter();
      for(const q of [0,2,4]){
        Storm.quality=q;
        const ms=[];
        for(let i=0;i<15;i++){
          const start=performance.now();
          SCR.UpdateScreen();
          await queue.onSubmittedWorkDone();
          if(i>=3)ms.push(performance.now()-start);
        }
        ms.sort((a,b)=>a-b);
        out.push({q,samples:ms.length,median:(ms[5]+ms[6])/2,p95:ms[11]});
      }
      return {device:adapter.info.description||adapter.info.architecture,size:[worldGPU.canvas.width,worldGPU.canvas.height],out};
    }""")
    print(perf,flush=True)
    fx=world.evaluate("""async () => {
      for(let i=0;i<30;i++)Storm.burst([480,-223,96],true);
      if(Storm.events.length!==20)throw Error('Missing particle limit');
      Storm.events.length=0;
      Storm.burst([480,-223,96],true);
      Storm.events[0].time-=.14;
      SCR.UpdateScreen();
      await captureGPUFrame();
      return gl.getError();
    }""")
    assert fx==0
    page.screenshot(path=str(args.output/'fx-fixture.jpg'),quality=94)
    browser.close()

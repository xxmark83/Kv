"""Serve only the production build. Includes the complete shareware archive."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('--bind',default='127.0.0.1')
parser.add_argument('--port',type=int,default=3000)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'dist'
if not (root/'index.html').is_file(): parser.error('Run npm run build first')
ThreadingHTTPServer((args.bind,args.port),functools.partial(SimpleHTTPRequestHandler,directory=root)).serve_forever()

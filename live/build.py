"""Build the live eye page (the "Live eye solve" artifact) into index.html.

    python3 build.py

page.html is the eye solve page (lid circles, gaze, blinks, generator, RTX view); cu_section.html and cu_part.js are the
close-up of the traced head (live view from the trace, the trace itself, the 3D unfold, crying). The close-up's head,
traces and iris bake are files in data/ (pack_cu.py packs them from the trace build's cu.json, each under 1 MB), which
the page fetches from beside it: serve index.html with its data/ folder (any static server, or a multi-file artifact).
"""
import os
import sys

H = os.path.dirname(os.path.abspath(__file__))
rd = lambda n: open(os.path.join(H, n)).read()
s = rd('page.html')
s = s.replace('<div class="cols">', rd('cu_section.html') + '\n<div class="cols">', 1)
s = s.replace('let last=performance.now(),acc=', rd('cu_part.js') + '\nlet last=performance.now(),acc=', 1)
s = s.replace("  requestAnimationFrame(frame);\n}", "  if(CU&&CU.frame)CU.frame();\n  requestAnimationFrame(frame);\n}", 1)
s = s.replace("window.__eye={", "window.__eye={cu:CU,", 1)   # (null until the data arrives; the loader sets it)
open(os.path.join(H, 'index.html'), 'w').write(s)
print('wrote', os.path.join(H, 'index.html'), round(len(s) / 1e6, 2), 'MB')

import re

shell = open('parts/00_shell.html').read()
parts = ['01_core.js', '02_ui_shell.js', '03_town.js', '04_tavern.js', '05_shops.js',
         '06_maze.js', '07_combat.js', '08_input.js']
js = '\n\n'.join(open('parts/' + p).read() for p in parts)
assert '<!--SCRIPT-->' in shell, 'placeholder missing'
out = shell.replace('<!--SCRIPT-->', js)
open('index.html', 'w').write(out)
open('parts/_concat.js', 'w').write(js)
print('assembled:', len(out), 'bytes,', js.count('\n') + 1, 'script lines,', out.count('\n') + 1, 'total lines')

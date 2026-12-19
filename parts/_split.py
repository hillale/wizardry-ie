import os
os.chdir(os.path.expanduser('~/sites/wizardry-ie'))
os.makedirs('parts', exist_ok=True)
src = open('index.html').read()
s = src.index('<script>') + len('<script>')
e = src.index('</script>')
core = src[s:e]
open('parts/01_core.js', 'w').write(core)
shell = src[:src.index('<script>')] + '<!--SCRIPT-->' + src[src.index('</script>'):]
open('parts/00_shell.html', 'w').write(shell)
print('core lines:', core.count('\n'), 'shell bytes:', len(shell))

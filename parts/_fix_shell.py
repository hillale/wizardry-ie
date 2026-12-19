src = open('parts/00_shell.html').read()
src = src.replace('<!--SCRIPT--></script>', '<script>\n<!--SCRIPT-->\n</script>')
open('parts/00_shell.html', 'w').write(src)
print(repr(src[-120:]))

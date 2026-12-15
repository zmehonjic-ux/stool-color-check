import sys
from PIL import Image
w, h, path, fmt = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4]
im = Image.frombytes('RGB', (w, h), sys.stdin.buffer.read())
if fmt == 'jpg': im.save(path, 'JPEG', quality=88)
else: im.save(path, 'PNG')

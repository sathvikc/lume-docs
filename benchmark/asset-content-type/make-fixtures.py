#!/usr/bin/env python3
"""Create small original valid public asset fixtures, no third-party images."""
from pathlib import Path
import sys
from PIL import Image

root = Path(sys.argv[1])
root.mkdir()
image = Image.new('RGB', (16, 16))
image.putdata([(x*16, y*16, (x+y)*8) for y in range(16) for x in range(16)])
for ext, fmt in [('png','PNG'), ('jpg','JPEG'), ('jpeg','JPEG'), ('gif','GIF'), ('webp','WEBP'), ('avif','AVIF'), ('ico','ICO')]:
    image.save(root / ('asset.' + ext), format=fmt)
# A tiny valid PDF: explicit xref offsets, one blank page and no action/script.
objects = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>', b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>', b'<< /Length 0 >>\nstream\n\nendstream']
data = b'%PDF-1.4\n'; offsets = [0]
for number, obj in enumerate(objects, 1):
    offsets.append(len(data)); data += f'{number} 0 obj\n'.encode() + obj + b'\nendobj\n'
xref = len(data)
data += f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode()
for off in offsets[1:]: data += f'{off:010d} 00000 n \n'.encode()
data += f'trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
(root / 'asset.pdf').write_bytes(data)
(root / 'asset.txt').write_text('Plain text witness, including <script>not executable</script>.\n')

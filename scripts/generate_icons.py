import subprocess
import os
from PIL import Image

svg_path = os.path.abspath('public/icons/icon.svg')
html_path = os.path.abspath('generate_icons.html')
screenshot_path = os.path.abspath('icon_temp.png')

html_content = f"""<!DOCTYPE html>
<html>
<head>
<style>
  html, body {{ margin: 0; padding: 0; background: transparent; overflow: hidden; }}
  img {{ width: 512px; height: 512px; display: block; }}
</style>
</head>
<body>
  <img src="file:///{svg_path.replace(chr(92), '/')}" />
</body>
</html>"""

with open(html_path, 'w', encoding='utf-8') as f:
    f.write(html_content)

edge = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if not os.path.exists(edge):
    edge = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

cmd = [
    edge,
    '--headless=new',
    '--disable-gpu',
    '--default-background-color=00000000',
    '--window-size=512,512',
    f'--screenshot={screenshot_path}',
    f'file:///{html_path.replace(chr(92), "/")}'
]

print('Running browser screenshot...')
subprocess.run(cmd, check=True)

if os.path.exists(screenshot_path):
    print('Rendered 512x512 base screenshot!')
    base_img = Image.open(screenshot_path).convert('RGBA')
    
    # Save 512
    base_img.save('public/icons/icon-512.png')
    base_img.save('public/icons/icon-maskable-512.png')
    
    # Save 192
    img_192 = base_img.resize((192, 192), Image.Resampling.LANCZOS)
    img_192.save('public/icons/icon-192.png')
    img_192.save('public/icons/icon-maskable-192.png')
    
    # Save apple-touch-icon (180x180)
    img_180 = base_img.resize((180, 180), Image.Resampling.LANCZOS)
    img_180.save('public/icons/apple-touch-icon.png')
    
    # Save 32x32
    img_32 = base_img.resize((32, 32), Image.Resampling.LANCZOS)
    img_32.save('public/icons/favicon-32x32.png')
    
    # Save 16x16
    img_16 = base_img.resize((16, 16), Image.Resampling.LANCZOS)
    img_16.save('public/icons/favicon-16x16.png')

    # Save favicon.ico (multi-size)
    img_32.save('public/favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])
    
    print('Successfully generated all icon resolutions and public/favicon.ico!')
    
    if os.path.exists(html_path):
        os.remove(html_path)
    if os.path.exists(screenshot_path):
        os.remove(screenshot_path)
else:
    print('Error: Screenshot failed to generate')

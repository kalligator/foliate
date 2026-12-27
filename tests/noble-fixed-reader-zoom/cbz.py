from PIL import Image,ImageDraw
from io import BytesIO
from pathlib import Path
import zipfile,sys
with zipfile.ZipFile(Path(sys.argv[1]),'w') as z:
 for i in range(4):
  im=Image.new('RGB',(800,1000),'white');d=ImageDraw.Draw(im)
  for y in range(0,1000,50):d.line((0,y,800,y),fill='black',width=2)
  d.text((25,25),f'Original comic page {i+1}',fill='black');b=BytesIO();im.save(b,format='PNG');z.writestr(f'{i+1:02}.png',b.getvalue())

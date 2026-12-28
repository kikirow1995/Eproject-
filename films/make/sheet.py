# python sheet.py out.jpg <width> <columns> <clip> n n n … [<clip> n …]
import os, sys; from PIL import Image, ImageDraw
S=(os.environ['FILMS'] + '/clips'); o,w,c=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); cl=None; T=[]
for a in sys.argv[4:]:
    if a.lstrip('-').isdigit(): im=Image.open(f'{S}/{cl}/{int(a):04d}.jpg').convert('RGB'); im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); ImageDraw.Draw(im).text((4,4),f'{cl} {a}',fill=(255,0,255)); T.append(im)
    else: cl=a
h=max(i.height for i in T); r=-(-len(T)//c); q=Image.new('RGB',(c*(w+6),r*(h+6)),(200,0,200))
for i,im in enumerate(T): q.paste(im,((i%c)*(w+6),(i//c)*(h+6)))
q.save(o,quality=88); print(q.size)

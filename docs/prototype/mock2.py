from mock import photo, F
from PIL import Image, ImageDraw
W,H=360,640; BG=(30,30,30); TXT=(230,230,230); SUB=(150,150,150)
def base(title):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im); d.text((12,10),title,font=F(14,True),fill=(120,170,255)); return im,d
def rows(d,y,items):
    for n,sub in items:
        d.rectangle([8,y,W-8,y+40],fill=(38,38,40)); d.text((20,y+5),n,font=F(13),fill=TXT)
        if sub: d.text((20,y+23),sub,font=F(10),fill=SUB)
        y+=46
    return y
items=[("▸ Archive",""),("▸ Trips",""),("Cairo trip","2 Dec"),("Recipe","1 Dec"),("Ideas","30 Nov")]
imgs=["Beach.jpg","Sunset.jpg","Receipt.png","Nile.jpg","Cat.png","Map.png"]
# off
im1,d1=base("OFF (as today)")
y=rows(d1,40,items+[(n,"2 Dec · PNG") for n in imgs[:4]])
# on
im2,d2=base("ON: Show images as grid")
y=rows(d2,40,items)
gap=6; cw=(W-gap*4)//3; y+=4
for i,n in enumerate(imgs):
    r,c=divmod(i,3); x=gap+c*(cw+gap); yy=y+r*(cw+gap)
    p=photo(cw,cw); im2.paste(p,(x,yy))
# menu
im3,d3=base("Sort button menu")
opts=["File name (A to Z)","File name (Z to A)","Modified time (new to old)","…","File size (largest first)","—","✓ Pinned notes above folders","✓ Show images as grid"]
d3.rounded_rectangle([20,40,W-20,40+len(opts)*34+10],10,fill=(50,50,54))
for i,o in enumerate(opts):
    d3.text((36,52+i*34),o,font=F(13,"Show images" in o),fill=(255,210,120) if "Show images" in o else TXT)
out=Image.new("RGB",(W*3+40,H+20),(15,15,15))
for k,im in enumerate([im3,im1,im2]): out.paste(im,(10+k*(W+10),10))
out.save("images-grid.png")

from mock import photo, F
from PIL import Image, ImageDraw
W,H=360,700; BG=(30,30,30); CARD=(45,45,48); TXT=(230,230,230); SUB=(150,150,150)
def base(t):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im); d.text((12,10),t,font=F(14,True),fill=(120,170,255)); return im,d
def row(d,y,n,sub=""):
    d.rectangle([8,y,W-8,y+40],fill=(38,38,40)); d.text((20,y+5),n,font=F(13),fill=TXT)
    if sub: d.text((20,y+23),sub,font=F(10),fill=SUB)
    return y+46
notes=[("Cairo trip","Day 1 at the Citadel, then…",3),("Recipe","Koshary: rice, lentils…",1),("Ideas","Walk by the Nile, call mom…",0)]
imgs=["Beach.jpg","Sunset.jpg","Receipt.png"]
def tile(im,d,x,y,s,name):
    im.paste(photo(s,s),(x,y)); d.rectangle([x,y+s-18,x+s,y+s],fill=(0,0,0)); d.text((x+5,y+s-16),name,font=F(10),fill=TXT)
# 1 List
a,da=base("1) List (as today)")
y=40
for n in ["▸ Archive","▸ Trips"]: y=row(da,y,n)
for n,b,k in notes: y=row(da,y,n,"2 Dec")
for n in imgs: y=row(da,y,n,"2 Dec · JPG")
# 2 List + image grid
b2,db=base("2) List + image grid")
y=40
for n in ["▸ Archive","▸ Trips"]: y=row(db,y,n)
for n,bb,k in notes: y=row(db,y,n,"2 Dec")
g=6; s=(W-g*4)//3; y+=4
for i,n in enumerate(imgs): tile(b2,db,g+i*(s+g),y,s,n)
# 3 Grid
c,dc=base("3) Grid (all cards)")
g=8; cw=(W-g*3)//2; y=40
for i,n in enumerate(["Archive","Trips"]):
    x=g+i*(cw+g); dc.rounded_rectangle([x,y,x+cw,y+44],8,fill=CARD); dc.text((x+10,y+13),"📁" if False else "▣ "+n,font=F(13,True),fill=TXT)
y+=52
cards=[("note",)+notes[0],("note",)+notes[1],("note",)+notes[2],("img",imgs[0]),("img",imgs[1]),("img",imgs[2])]
for i,cd in enumerate(cards):
    r,col=divmod(i,2); x=g+col*(cw+g); yy=y+r*(cw+56+g)
    if yy+cw+56>H: break
    dc.rounded_rectangle([x,yy,x+cw,yy+cw+56],8,fill=CARD)
    if cd[0]=="img":
        c.paste(photo(cw,cw),(x,yy)); dc.text((x+8,yy+cw+8),cd[1],font=F(12,True),fill=TXT); dc.text((x+8,yy+cw+26),"2 Dec · 1.4 MB",font=F(10),fill=SUB)
    else:
        _,n,bb,k=cd
        if k==0:
            dc.text((x+8,yy+8),"Walk by the\nNile, call mom,\nbuy books for\nthe term…",font=F(11),fill=SUB,spacing=4)
        elif k==1:
            c.paste(photo(cw,cw//2+20),(x,yy))
        else:
            h=(cw-4)//2
            c.paste(photo(cw,h),(x,yy))
            for j in range(min(k-1,2)): c.paste(photo((cw-4)//2,h),(x+j*((cw-4)//2+4),yy+h+4))
        dc.text((x+8,yy+cw+8),"✎ "+n,font=F(12,True),fill=TXT); dc.text((x+8,yy+cw+26),bb[:22],font=F(10),fill=SUB)
out=Image.new("RGB",(W*3+40,H+20),(15,15,15))
for k,im in enumerate([a,b2,c]): out.paste(im,(10+k*(W+10),10))
out.save("view-modes.png")

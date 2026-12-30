from PIL import Image, ImageDraw, ImageFont
import random
F=lambda s,b=False: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"%("-Bold" if b else ""),s)
W,H=360,640; BG=(30,30,30); CARD=(45,45,48); TXT=(230,230,230); SUB=(150,150,150)
random.seed(3)
def photo(w,h,portrait=False):
    im=Image.new("RGB",(w,h),(0,0,0)); d=ImageDraw.Draw(im)
    c=[random.randint(60,200) for _ in range(3)]
    for y in range(h):
        k=y/h; d.line([(0,y),(w,y)],fill=tuple(int(c[i]*(1-k)+(255-c[i])*k*0.6) for i in range(3)))
    d.ellipse([w*0.6,h*0.15,w*0.85,h*0.15+w*0.25],fill=(250,220,120))
    d.polygon([(0,h),(w*0.4,h*0.5),(w*0.7,h*0.8),(w,h*0.55),(w,h)],fill=(40,90,60))
    return im
def frame(title):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
    d.text((12,10),title,font=F(15,True),fill=(120,170,255))
    for i,n in enumerate(["Archive","Trips"]):
        y=40+i*34; d.rectangle([8,y,W-8,y+28],fill=(38,38,40)); d.text((20,y+6),"📁 "+n if False else "▸ "+n,font=F(13),fill=TXT)
    return im,d
names=["Beach day","Cairo trip","Receipt.png","Notes w/o pic","Sunset.jpg","Recipe"]
def cardsets(im,d,cols,mode,showdate):
    gap=8; top=112; cw=(W-gap*(cols+1))//cols
    ih = cw if mode!="contain" else int(cw*1.25)
    for i,n in enumerate(names):
        r,c=divmod(i,cols); x=gap+c*(cw+gap)
        ch= ih+ (40 if showdate else 26)
        y=top+r*(ch+gap)
        if y+ch>H: break
        d.rounded_rectangle([x,y,x+cw,y+ch],8,fill=CARD)
        if n=="Notes w/o pic":
            d.text((x+8,y+8),"Ideas for the\nweekend: walk by\nthe Nile, call\nmom, buy books…",font=F(11),fill=SUB,spacing=4)
        else:
            portrait = i%2==0
            p=photo(300,400 if portrait else 220)
            if mode=="cover":
                pw,ph=p.size; s=max(cw/pw,ih/ph); p=p.resize((int(pw*s)+1,int(ph*s)+1)); L=(p.width-cw)//2;T=(p.height-ih)//2; p=p.crop((L,T,L+cw,T+ih)); im.paste(p,(x,y))
            else:
                d.rectangle([x,y,x+cw,y+ih],fill=(20,20,20)); pw,ph=p.size; s=min(cw/pw,ih/ph); p=p.resize((int(pw*s),int(ph*s))); im.paste(p,(x+(cw-p.width)//2,y+(ih-p.height)//2))
        d.text((x+8,y+ih+5),n[:16],font=F(12,True) if cols<3 else F(10,True),fill=TXT)
        if showdate: d.text((x+8,y+ih+22),"2 Dec · 1.4 MB",font=F(10),fill=SUB)
opts=[("A: 2 columns, square crop",2,"cover",False),("B: 2 columns, whole image",2,"contain",True),("C: 3 columns, square crop",3,"cover",False)]
out=Image.new("RGB",(W*3+40,H+20),(15,15,15))
for k,(t,c,m,sd) in enumerate(opts):
    im,d=frame(t); cardsets(im,d,c,m,sd); out.paste(im,(10+k*(W+10),10))
out.save("grid-options.png")

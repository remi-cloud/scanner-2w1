
from PIL import Image, ImageDraw
def make(size, maskable=False, bg_full=True):
    S = size*4
    im = Image.new('RGBA', (S,S), (0,0,0,0))
    d = ImageDraw.Draw(im)
    navy=(29,59,100,255); white=(255,255,255,255); green=(34,160,82,255)
    if maskable or bg_full:
        d.rectangle([0,0,S,S], fill=navy)
    pad = int(S*(0.22 if maskable else 0.16))
    # barcode bars
    x0, x1 = pad, S-pad
    y0, y1 = int(S*0.26) if not maskable else int(S*0.30), int(S*0.62)
    widths=[3,1,2,1,1,3,1,2,2,1,3,1,1,2,1,3]
    unit=(x1-x0)/(sum(widths)+len(widths)*1.0)
    x=x0
    for i,w in enumerate(widths):
        d.rectangle([x,y0,x+w*unit,y1], fill=white)
        x += (w+1)*unit
    # scan line
    d.rectangle([x0-unit, (y0+y1)//2-int(unit*0.6), x1+unit, (y0+y1)//2+int(unit*0.6)], fill=(239,68,68,255))
    # result pills: green check circle + a second dot
    cy = int(S*(0.76 if not maskable else 0.73)); r=int(S*0.075)
    cx = S//2 - int(r*1.4)
    d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=green)
    d.line([(cx-r*0.45,cy),(cx-r*0.1,cy+r*0.38),(cx+r*0.5,cy-r*0.4)], fill=white, width=int(r*0.28))
    cx2 = S//2 + int(r*1.4)
    d.ellipse([cx2-r,cy-r,cx2+r,cy+r], fill=(245,197,66,255))
    d.text((cx2,cy),'', fill=navy)
    return im.resize((size,size), Image.LANCZOS)
out='/workspace/scanner-2w1/public/'
make(192).save(out+'icon-192.png')
make(512).save(out+'icon-512.png')
make(512, maskable=True).save(out+'icon-maskable-512.png')
make(180).convert('RGB').save(out+'apple-touch-icon.png')
print('icons ok')

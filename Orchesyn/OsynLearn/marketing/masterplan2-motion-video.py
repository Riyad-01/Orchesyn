#!/usr/bin/env python3
"""Masterplan-2 video v3 — avatar-free motion graphics.
Kinetic type, count-up stats, staggered reveals, drifting glow particles,
audio-reactive waveform, animated gate bars, progress bar. 25fps, 720p."""
import subprocess, json, math, random
from array import array
from PIL import Image, ImageDraw, ImageFont, ImageFilter

V='/home/user/video'
INK=(23,21,42); INK2=(15,13,30); VIOLET=(112,70,232); LILAC=(183,164,255)
PAPER=(247,245,255); MUT=(214,208,236); DIM=(132,124,168)
FPS=25; W,H=1280,720; LEAD=0.6; TAIL=1.6; GAP=0.45

def dur(f):
    o=subprocess.run(['ffprobe','-v','quiet','-print_format','json','-show_format',f],capture_output=True,text=True)
    return float(json.loads(o.stdout)['format']['duration'])
secs=[dur(f'{V}/s{i}.mp3') for i in range(1,7)]
adur=dur(f'{V}/narration.mp3'); total=LEAD+adur+TAIL; nframes=int(total*FPS)
bounds=[]; t0=LEAD
for i,s in enumerate(secs):
    bounds.append((t0, t0+s)); t0 += s + (GAP if i<5 else 0)
print('frames', nframes)

# envelope for waveform
subprocess.run(['ffmpeg','-y','-v','quiet','-i',f'{V}/narration.mp3','-ac','1','-ar','16000','-f','s16le',f'{V}/pcm.raw'])
pcm=array('h'); pcm.frombytes(open(f'{V}/pcm.raw','rb').read())
spf=16000//FPS
env=[]
for i in range(0,len(pcm),spf):
    c=pcm[i:i+spf]; env.append(math.sqrt(sum(x*x for x in c)/max(1,len(c))) if len(c) else 0.0)
pk=sorted(env)[int(len(env)*0.95)] or 1
env=[min(1.0,e/pk) for e in env]
def amp(t):
    if t<LEAD or t>LEAD+adur: return 0.0
    i=int((t-LEAD)*FPS); return env[i] if i<len(env) else 0.0

# easing
eo=lambda x: 1-(1-max(0,min(1,x)))**3                       # ease-out cubic
def eb(x):                                                   # ease-out back (overshoot)
    x=max(0,min(1,x)); c=1.70158; return 1+ (c+1)*(x-1)**3 + c*(x-1)**2

FB=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
FR=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',s)
FT=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',s)  # has real ৳ ink

# ---- static background: vertical gradient + vignette ----
grad=Image.new('RGB',(1,H))
for y in range(H):
    k=y/H
    grad.putpixel((0,y), tuple(int(a+(b-a)*k) for a,b in zip(INK,INK2)))
BASE=grad.resize((W,H))
vig=Image.new('L',(W,H),0); vd=ImageDraw.Draw(vig)
vd.ellipse([-W*0.25,-H*0.35,W*1.25,H*1.35],fill=70)
vig=vig.filter(ImageFilter.GaussianBlur(120))
BASE=Image.composite(Image.new('RGB',(W,H),(36,30,66)),BASE,vig)

# ---- particle sprites (pre-blurred glow orbs) ----
def orb(r,color,alpha):
    s=Image.new('RGBA',(r*4,r*4),(0,0,0,0)); d=ImageDraw.Draw(s)
    d.ellipse([r,r,3*r,3*r],fill=color+(alpha,))
    return s.filter(ImageFilter.GaussianBlur(r*0.9))
random.seed(11)
SPR=[orb(r,c,a) for r,c,a in [(26,VIOLET,70),(40,VIOLET,55),(60,(80,52,170),45),(90,(60,40,140),35),(18,LILAC,60)]]
PARTS=[dict(s=random.randrange(len(SPR)), x=random.uniform(0,W), y=random.uniform(0,H),
            vx=random.uniform(-14,14), vy=random.uniform(-9,9)) for _ in range(26)]

def background(t, acc):
    img=BASE.copy()
    for p in PARTS:
        sp=SPR[p['s']]; w2,h2=sp.size
        x=(p['x']+p['vx']*t)% (W+200)-100; y=(p['y']+p['vy']*t)%(H+200)-100
        img.paste(sp,(int(x-w2/2),int(y-h2/2)),sp)
    # faint grid drifting
    d=ImageDraw.Draw(img,'RGBA'); off=int(t*8)%64
    for gx in range(-64+off,W+64,64): d.line([(gx,0),(gx-40,H)],fill=(255,255,255,5))
    return img

def text_a(layer,pos,txt,font,fill,alpha,anchor='la'):
    if alpha<=0: return
    ImageDraw.Draw(layer).text(pos,txt,font=font,fill=fill+(int(255*min(1,alpha)),),anchor=anchor)

def chip(layer,x,y,txt,font,alpha,fill=VIOLET,pad=14):
    if alpha<=0: return 0
    d=ImageDraw.Draw(layer); wtx=d.textlength(txt,font=font); hpx=font.size+2*pad//2
    a=int(255*min(1,alpha))
    d.rounded_rectangle([x,y,x+wtx+2*pad,y+font.size+pad+6],radius=(font.size+pad)//2,
                        fill=(fill[0],fill[1],fill[2],int(a*0.28)),outline=fill+(a,),width=2)
    d.text((x+pad,y+pad//2+3),txt,font=font,fill=PAPER+(a,))
    return wtx+2*pad

def stagger(ts, i, step=0.22, dur_=0.5): return eo((ts - 0.55 - i*step)/dur_)

# ---------------- per-section drawing ----------------
def s_intro(L,ts):
    words=["Growth.","Distribution.","Launch."]
    text_a(L,(W//2,150),"OSYNLEARN  ·  MASTERPLAN 2",FB(28),LILAC,eo(ts/0.4),'ma')
    f58=FB(58); meas=ImageDraw.Draw(L)
    widths=[meas.textlength(wd,font=f58) for wd in words]; gapw=meas.textlength('  ',font=f58)
    x=(W-(sum(widths)+2*gapw))/2
    for i,wd in enumerate(words):
        a=stagger(ts,i,0.3)
        dyy=int((1-eb((ts-0.55-i*0.3)/0.6))*46) if a>0 else 46
        text_a(L,(x,305+dyy),wd,f58,PAPER if i<2 else LILAC,a)
        x+=widths[i]+gapw
    labels=["ground game","language","wallet"]; f24=FB(24)
    cw=[meas.textlength(c,font=f24)+28 for c in labels]
    cx=W//2-(sum(cw)+2*24)//2
    for i,c in enumerate(labels):
        chip(L,cx,445,c,f24,stagger(ts,i+3,0.2)); cx+=cw[i]+24
    text_a(L,(W//2,560),"How we reach people — without burning money or trust",FR(26),MUT,eo((ts-1.6)/0.6),'ma')

FTAKA=ImageFont.truetype('/usr/share/fonts/truetype/freefont/FreeSans.ttf',100)  # real ৳ glyph
def big_stat(L,ts,x,y,val,label,prefix='',suffix='',font=None):
    a=eo((ts-0.4)/0.5)
    if a<=0: return
    shown=int(val*eo((ts-0.4)/1.1))
    d=ImageDraw.Draw(L); al=int(255*min(1,a))
    if prefix=='৳':
        # taka sign from FreeSans (DejaVu/FreeSansBold have no glyph); stroke fakes bold
        d.text((x,y+6),'৳',font=FTAKA,fill=LILAC+(al,),stroke_width=3,stroke_fill=LILAC+(al,))
        x+=int(d.textlength('৳',font=FTAKA))+14; prefix=''
    text_a(L,(x,y),f"{prefix}{shown:,}{suffix}",font or FB(104),LILAC,a)
    text_a(L,(x+6,y+122),label,FR(26),MUT,eo((ts-0.9)/0.5))

def s_move(L,ts,num,title,statfn,chips,bullets):
    text_a(L,(90,110),f"MOVE {num}",FB(28),LILAC,eo(ts/0.4))
    ImageDraw.Draw(L).rectangle([90,152,90+int(70*eo(ts/0.5)),158],fill=VIOLET+(int(255*eo(ts/0.4)),))
    dx=int((1-eo(ts/0.6))*70)
    text_a(L,(90+dx,185),title,FB(62),PAPER,eo(ts/0.6))
    statfn(L,ts)
    x=90
    for i,c in enumerate(chips):
        x+=chip(L,x,448,c,FB(24),stagger(ts,i))+16
    for i,b in enumerate(bullets):
        a=stagger(ts,i+len(chips))
        bx=int((1-eo((ts-0.55-(i+len(chips))*0.22)/0.5))*40) if a>0 else 40
        d=ImageDraw.Draw(L)
        d.ellipse([92+bx,536+i*48,104+bx,548+i*48],fill=VIOLET+(int(255*a),))
        text_a(L,(120+bx,528+i*48),b,FR(26),MUT,a)

def s_gates(L,ts):
    text_a(L,(90,110),"THE GATES",FB(28),LILAC,eo(ts/0.4))
    ImageDraw.Draw(L).rectangle([90,152,90+int(70*eo(ts/0.5)),158],fill=VIOLET+(int(255*eo(ts/0.4)),))
    dx=int((1-eo(ts/0.6))*70)
    text_a(L,(90+dx,185),"No skipped steps",FB(62),PAPER,eo(ts/0.6))
    gates=[("G-A","10 paying learners · AI cost <= 35%"),
           ("G-B","week-1 retention >= 40%  ->  soft launch"),
           ("G-C","3 centres x 15 seats  ->  scale the channel")]
    d=ImageDraw.Draw(L)
    for i,(g,lbl) in enumerate(gates):
        y=330+i*92; a=stagger(ts,i,0.5)
        if a<=0: continue
        text_a(L,(90,y-8),g,FB(30),LILAC,a)
        d.rounded_rectangle([170,y,1120,y+26],radius=13,fill=(255,255,255,int(18*a)),outline=DIM+(int(120*a),),width=2)
        fill_w=int(950*eo((ts-0.7-i*0.5)/1.0))
        if fill_w>26: d.rounded_rectangle([170,y,170+fill_w,y+26],radius=13,fill=VIOLET+(int(230*a),))
        text_a(L,(170,y+40),lbl,FR(23),MUT,a)
    text_a(L,(90,586),"Publish real numbers. Never fake.",FB(28),PAPER,eo((ts-2.6)/0.6))

def s_close(L,ts):
    a=eo(ts/0.5); dyy=int((1-eb(ts/0.7))*60)
    text_a(L,(W//2,250+dyy),"OsynLearn",FB(96),PAPER,a,'ma')
    tag="Learn more. Become more."
    shown=tag[:int(max(0,ts-0.8)*22)]
    text_a(L,(W//2,390),shown,FR(40),LILAC,1 if ts>0.8 else 0,'ma')
    labels=["Ground game","Language","Wallet"]; f24=FB(24)
    meas=ImageDraw.Draw(L)
    widths=[meas.textlength(c,font=f24)+28 for c in labels]
    cx=W//2-(sum(widths)+2*24)//2
    for i,c in enumerate(labels):
        chip(L,cx,470,c,f24,stagger(ts,i+2,0.25)); cx+=widths[i]+24
    text_a(L,(W//2,575),"Full plan: MASTERPLAN-2.md  ·  90 days  ·  one honest scoreboard",FR(24),MUT,eo((ts-2.0)/0.6),'ma')

def stat1(L,ts): big_stat(L,ts,90,282,30,"coaching centres on the hit-list")
def stat2(L,ts): big_stat(L,ts,90,282,20,"Bangla-first SEO pages")
def stat3(L,ts): big_stat(L,ts,90,282,1150,"per month — paid the way Bangladesh pays",prefix='৳')

SECTIONS=[
 lambda L,ts: s_intro(L,ts),
 lambda L,ts: s_move(L,ts,1,"Own the ground game",stat1,["Sylhet","Dhaka","Chattogram"],
    ["Free 2-week pilots -> centre-branded bundles","Teacher digest: what each student struggled with"]),
 lambda L,ts: s_move(L,ts,2,"Own the language",stat2,["1 post","3 shorts","1 group answer"],
    ["Facebook groups are Bangladesh's real search engine","The product is the content: Daniel's tips, Mira's fixes"]),
 lambda L,ts: s_move(L,ts,3,"Own the wallet & the phone",stat3,["bKash","Nagad","Rocket","cards"],
    ["Zero-install PWA: opens from a link, works offline","Referral loop: give a week, get a week"]),
 lambda L,ts: s_gates(L,ts),
 lambda L,ts: s_close(L,ts),
]

def section_at(t):
    for i,(a,b) in enumerate(bounds):
        if t < b + (GAP if i<5 else TAIL+1): 
            if t>=a-GAP: return i,max(0.0,t-a)
    return 5, max(0.0,t-bounds[5][0])

ff=subprocess.Popen(['ffmpeg','-y','-v','error',
  '-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
  '-i',f'{V}/narration.mp3','-af',f'adelay={int(LEAD*1000)}:all=1,apad',
  '-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k',
  '-t',str(total),'-movflags','+faststart','/home/user/masterplan2-motion.mp4'],stdin=subprocess.PIPE)

for n in range(nframes):
    t=n/FPS
    img=background(t,amp(t)).convert('RGBA')
    L=Image.new('RGBA',(W,H),(0,0,0,0))
    i,ts=section_at(t)
    SECTIONS[i](L,ts)
    d=ImageDraw.Draw(L)
    # audio-reactive waveform strip
    for b in range(72):
        tt=t-(71-b)*0.045; a2=amp(tt) if tt>0 else 0
        hbar=int(4+a2*40)
        col=LILAC if b==71 else VIOLET
        d.rounded_rectangle([60+b*16,668-hbar,70+b*16,668],radius=4,fill=col+(90 if b<71 else 200,))
    # progress bar + section dots
    d.rectangle([0,714,int(W*t/total),H],fill=VIOLET+(255,))
    for j in range(6):
        d.ellipse([W-200+j*24,688,W-186+j*24,702],fill=(VIOLET+(255,)) if j<=i else (62,56,96,255))
    img=Image.alpha_composite(img,L).convert('RGB')
    ff.stdin.write(img.tobytes())
    if n%500==0: print('frame',n,'/',nframes,flush=True)
ff.stdin.close(); ff.wait()
o=subprocess.run(['ffprobe','-v','quiet','-print_format','json','-show_format','/home/user/masterplan2-motion.mp4'],capture_output=True,text=True)
fmt=json.loads(o.stdout)['format']; print('FINAL',round(float(fmt['duration']),1),'s',round(int(fmt['size'])/1e6,1),'MB')

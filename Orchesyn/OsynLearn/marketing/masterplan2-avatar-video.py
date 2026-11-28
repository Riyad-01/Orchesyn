#!/usr/bin/env python3
"""Masterplan-2 video v2 — HeyGen-style amplitude lip-sync.
Mouth driven by the real narration waveform (4 visemes), eye blinks,
subtle head motion; frames streamed raw to ffmpeg (no disk frames)."""
import subprocess, json, math, random, sys
from array import array
from PIL import Image, ImageDraw, ImageFont, ImageFilter

V='/home/user/video'; BRAND='/home/user/stimuler/public/brand'
INK=(23,21,42); VIOLET=(112,70,232); LILAC=(183,164,255); PAPER=(247,245,255)
FPS=25; W,H=1280,720; LEAD=0.6; TAIL=1.6; GAP=0.45

def dur(f):
    o=subprocess.run(['ffprobe','-v','quiet','-print_format','json','-show_format',f],capture_output=True,text=True)
    return float(json.loads(o.stdout)['format']['duration'])

secs=[dur(f'{V}/s{i}.mp3') for i in range(1,7)]
adur=dur(f'{V}/narration.mp3')
total=LEAD+adur+TAIL; nframes=int(total*FPS)
print('audio',round(adur,2),'total',round(total,2),'frames',nframes)

# ---- amplitude envelope per video frame ----
subprocess.run(['ffmpeg','-y','-v','quiet','-i',f'{V}/narration.mp3','-ac','1','-ar','16000','-f','s16le',f'{V}/pcm.raw'])
pcm=array('h'); pcm.frombytes(open(f'{V}/pcm.raw','rb').read())
spf=16000//FPS
rms=[]
for i in range(0,len(pcm),spf):
    c=pcm[i:i+spf]
    rms.append(math.sqrt(sum(x*x for x in c)/max(1,len(c))) if len(c) else 0.0)
peak=sorted(rms)[int(len(rms)*0.95)] or 1.0
env=[]; prev=0.0
for r in rms:
    v=min(1.0, r/peak)
    v=max(v, prev*0.72)           # fast attack, smooth decay
    env.append(v); prev=v
def viseme(t):
    if t < LEAD or t > LEAD+adur: return 0
    i=int((t-LEAD)*FPS)
    v=env[i] if i < len(env) else 0.0
    if v < 0.10: return 0
    if v < 0.34: return 1
    if v < 0.72: return 2
    return 3

# ---- avatar tiles: 4 visemes + blink ----
SIZE=430; RAD=36
def tile(p):
    im=Image.open(p).convert('RGB').resize((SIZE,SIZE),Image.LANCZOS)
    return im
SRC=[f'{BRAND}/mira-1024.jpg', f'{V}/mira-viseme-half.png',
     f'{BRAND}/mira-1024-talking.jpg', f'{V}/mira-viseme-wide.png', f'{V}/mira-blink.png']
TILES=[tile(p) for p in SRC]
MASK=Image.new('L',(SIZE,SIZE),0); ImageDraw.Draw(MASK).rounded_rectangle([0,0,SIZE-1,SIZE-1],radius=RAD,fill=255)

fb=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
fr=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',s)

SLIDES=[
 ("MASTERPLAN 2","Growth, Distribution\n& Launch",
  ["Companion to Masterplan 1 (product & moats)","How we reach people — in the right order","No burned money. No faked numbers."]),
 ("MOVE 1","Own the\nground game",
  ["30 coaching centres: Sylhet, Dhaka, Chattogram","Free 2-week pilots -> centre-branded bundles","Teacher digest: what each student struggled with"]),
 ("MOVE 2","Own the\nlanguage",
  ["20 Bangla-first SEO pages, real search queries","1 post -> 3 shorts -> 1 Facebook-group answer","The product is the content: Daniel's tips, Mira's fixes"]),
 ("MOVE 3","Own the wallet\n& the phone",
  ["bKash / Nagad in taka — highest-leverage task","Zero-install PWA: opens from a link, works offline","Referral loop: give a week, get a week"]),
 ("THE GATES","No skipped\nsteps",
  ["G-A: 10 paying learners, AI cost <= 35%","G-B: week-1 retention >= 40% -> soft launch","G-C: 3 centres x 15 seats -> scale channel","Proof engine: publish real numbers, never fake"]),
 ("90 DAYS","Learn more.\nBecome more.",
  ["Ground game. Language. Wallet.","One honest scoreboard, reviewed weekly","Full plan: MASTERPLAN-2.md"]),
]
AX,AY=85,145
def background(i):
    img=Image.new('RGB',(W,H),INK); 
    glow=Image.new('RGB',(W,H),INK); gd=ImageDraw.Draw(glow)
    gd.ellipse([40,100,560,640],fill=(52,38,92))
    glow=glow.filter(ImageFilter.GaussianBlur(70))
    img=Image.blend(img,glow,0.9); d=ImageDraw.Draw(img)
    k,title,bullets=SLIDES[i]; x=600
    d.text((x,118),k,font=fb(26),fill=LILAC); d.rectangle([x,158,x+64,164],fill=VIOLET)
    y=186
    for ln in title.split('\n'): d.text((x,y),ln,font=fb(56),fill=PAPER); y+=68
    y+=26
    for b in bullets:
        d.ellipse([x+2,y+12,x+12,y+22],fill=VIOLET); d.text((x+26,y),b,font=fr(24),fill=(214,208,236)); y+=44
    for j in range(6):
        d.ellipse([x+j*26,630,x+14+j*26,644],fill=VIOLET if j<=i else (62,56,96))
    d.text((85,655),"OsynLearn",font=fb(26),fill=PAPER)
    d.text((232,661),"·  Learn more. Become more.",font=fr(22),fill=LILAC)
    return img
BGS=[background(i) for i in range(6)]
# ring + name tag overlay (drawn after avatar)
OVER=Image.new('RGBA',(W,H),(0,0,0,0)); od=ImageDraw.Draw(OVER)
od.rounded_rectangle([AX-6,AY-6,AX+SIZE+6,AY+SIZE+6],radius=40,outline=VIOLET+(255,),width=4)
od.rounded_rectangle([AX+10,AY+SIZE-52,AX+230,AY+SIZE-12],radius=10,fill=(12,10,26,255))
od.text((AX+26,AY+SIZE-44),"Mira — Coach",font=fb(22),fill=PAPER+(255,))

# slide index per time
bounds=[]; t0=LEAD
for i,s in enumerate(secs):
    t1=t0+s+(GAP if i<5 else 0); bounds.append((t0,t1)); t0=t1
def slide_at(t):
    for i,(a,b) in enumerate(bounds):
        if t<b: return i
    return 5

# blink schedule
random.seed(7); blinks=[]; t=1.8
while t<total-1: blinks.append(t); t+=random.uniform(2.2,4.6)
def blinking(t): return any(b<=t<b+0.12 for b in blinks)

ff=subprocess.Popen(['ffmpeg','-y','-v','error',
  '-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
  '-i',f'{V}/narration.mp3','-af',f'adelay={int(LEAD*1000)}:all=1,apad',
  '-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k',
  '-t',str(total),'-movflags','+faststart','/home/user/mira-masterplan2.mp4'],stdin=subprocess.PIPE)

for n in range(nframes):
    t=n/FPS
    vis=4 if blinking(t) else viseme(t)
    i=int((t-LEAD)*FPS); e=env[i] if (LEAD<=t<LEAD+adur and i<len(env)) else 0.0
    dx=round(2.2*math.sin(2*math.pi*t/5.3)); dy=round(1.8*math.sin(2*math.pi*t/3.7+1)+1.6*e)
    f=BGS[slide_at(t)].copy()
    f.paste(TILES[vis],(AX+dx,AY+dy),MASK)
    f.paste(OVER,(0,0),OVER)
    ff.stdin.write(f.tobytes())
    if n%500==0: print('frame',n,'/',nframes,flush=True)
ff.stdin.close(); ff.wait()
o=subprocess.run(['ffprobe','-v','quiet','-print_format','json','-show_format','/home/user/mira-masterplan2.mp4'],capture_output=True,text=True)
fmt=json.loads(o.stdout)['format']; print('FINAL',round(float(fmt['duration']),1),'s',round(int(fmt['size'])/1e6,1),'MB')

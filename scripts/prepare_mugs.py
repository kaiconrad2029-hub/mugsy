"""Regenerate the Mug Helper artwork from the illustrated mug sheet.

    pip install opencv-python numpy
    python scripts/prepare_mugs.py [packages/brand/art/mug-sheet.png]

Cuts the six mugs out of the sheet, removes the background (incl. the hole in each handle),
erases the painted eyes from every visor (the live SVG eyes are drawn on top instead),
and writes 300x300 bottom-aligned PNGs to packages/brand/src/assets/mug-<name>.png.
It prints the visor box + eye centres for each mug — copy them into packages/brand/src/mugs.ts.
If you swap in a new sheet, update `boxes` below (x, y, w, h of each mug on the sheet)."""
import cv2, numpy as np, json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'packages/brand/art/mug-sheet.png')
OUT = os.path.join(ROOT, 'packages/brand/src/assets')
im = cv2.imread(SHEET).astype(np.float32)
boxes = {
 'classic-cream':(172,110,252,224), 'espresso-saucer':(584,128,265,200), 'travel-tumbler':(1048,88,184,261),
 'latte-diner':(168,447,261,221), 'dark-roast':(604,445,249,224), 'terracotta':(1043,446,247,222)}
P, S, BOTTOM = 8, 300, 292

def defringe(col, alpha):
    """Remove the light halo left over from the sheet's cream background:
    pull the silhouette in by ~1.5px, give the edge a fresh soft anti-aliased alpha,
    and bleed solid interior colour out under the new edge so no background tint remains."""
    solid = (alpha > 0.5).astype(np.uint8)
    # knock out leftover background pixels along the edge: much lighter than their neighbourhood
    lum = col @ np.array([0.11, 0.59, 0.30], np.float32)          # BGR → luminance
    local = cv2.medianBlur(np.clip(lum,0,255).astype(np.uint8), 7).astype(np.float32)
    edge = cv2.dilate((1-solid), np.ones((7,7),np.uint8)).astype(bool) & solid.astype(bool)
    speck = edge & (lum > local + 45) & (lum > 150)
    solid[speck] = 0
    # fill tiny holes / specks first
    solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((2,2),np.uint8))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3,3))
    core = cv2.erode(solid, k, iterations=2)          # trusted interior colours
    shape = cv2.erode(solid, k, iterations=1)         # new, slightly tighter silhouette
    # drop stray specks: keep only the mug itself (largest connected piece)
    n, lab, st, _ = cv2.connectedComponentsWithStats(shape)
    if n > 2:
        biggest = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
        shape = (lab == biggest).astype(np.uint8)
        core = core & shape
    # soft edge: supersample-style blur of the binary silhouette
    a = cv2.GaussianBlur(shape.astype(np.float32), (0,0), 0.75)
    a = np.clip((a - 0.5) * 1.6 + 0.5, 0, 1) * (cv2.dilate(shape, k) > 0)
    a[a < 0.04] = 0
    # bleed interior colour outward into the edge band
    out = col.copy()
    known = core.astype(bool)
    for _ in range(6):
        if known.all(): break
        acc = np.zeros_like(out); cnt = np.zeros(known.shape, np.float32)
        for dy in (-1,0,1):
            for dx in (-1,0,1):
                if dy==0 and dx==0: continue
                sh_k = np.roll(np.roll(known, dy, 0), dx, 1)
                sh_c = np.roll(np.roll(out, dy, 0), dx, 1)
                acc += sh_c * sh_k[...,None]; cnt += sh_k
        grow = (~known) & (cnt > 0)
        out[grow] = acc[grow] / cnt[grow][...,None]
        known = known | grow
    return out, a

meta = {}
for name,(x,y,w,h) in boxes.items():
    c = im[y-P:y+h+P, x-P:x+w+P].copy()
    H, W = c.shape[:2]
    border = np.concatenate([c[0],c[-1],c[:,0],c[:,-1]])
    bg = np.median(border,axis=0)
    d = np.linalg.norm(c-bg,axis=2)
    near = (d<14).astype(np.uint8)
    n,lab = cv2.connectedComponents(near)
    keep_bg = set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]]))) - {0}
    counts = np.bincount(lab.ravel())
    for l in range(1,len(counts)):
        if counts[l] >= 25 and l not in keep_bg and np.nonzero(lab==l)[1].mean() > W*0.62:
            keep_bg.add(l)
    bgmask = np.isin(lab, list(keep_bg))
    alpha = np.ones((H,W),np.float32); alpha[bgmask]=0
    band = (cv2.dilate(bgmask.astype(np.uint8),np.ones((3,3),np.uint8)).astype(bool)) & ~bgmask
    alpha[band] = np.minimum(alpha[band], np.clip((d[band]-6)/34,0,1))
    a3 = np.clip(alpha,1e-3,1)[...,None]
    col = np.where(alpha[...,None]<0.999, (c-(1-a3)*bg)/a3, c)
    col = np.clip(col,0,255); col[alpha==0]=0

    # ---- find the eyes and the visor ----
    bgr = col.astype(np.uint8)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    eye = ((hsv[...,2]>190)&(hsv[...,0]<25)&(hsv[...,1]>110)&(alpha==1)).astype(np.uint8)
    eye[:,:int(W*.15)]=0; eye[:,int(W*.8):]=0; eye[:int(H*.2)]=0; eye[int(H*.75):]=0
    if name=='terracotta': eye &= (hsv[...,2]>235).astype(np.uint8)
    k,el,st,cen = cv2.connectedComponentsWithStats(eye)
    eyes = sorted([(st[i],cen[i]) for i in range(1,k) if st[i][4]>25], key=lambda t:t[1][0])
    assert len(eyes)==2, (name,len(eyes))
    mx = int((eyes[0][1][0]+eyes[1][1][0])/2); my = int((eyes[0][1][1]+eyes[1][1][1])/2)
    R,G,B = col[...,2],col[...,1],col[...,0]
    lum = 0.3*R+0.59*G+0.11*B
    visorish = (R>2.0*G) & (R>30) & (lum<75) & (alpha==1)
    vk,vl = cv2.connectedComponents(visorish.astype(np.uint8))
    # the visor is the dark-red component that encloses the eyes: pick the one right above an eye
    ex,ey = int(eyes[0][1][0]), int(eyes[0][0][1])-3
    lbl = vl[ey,ex]
    if lbl==0:
        ys_,xs_ = np.nonzero(vl>0); j=np.argmin((xs_-mx)**2+(ys_-my)**2); lbl=vl[ys_[j],xs_[j]]
    vmask = (vl==lbl).astype(np.uint8)
    ff = np.zeros((H+2,W+2),np.uint8); filled = vmask.copy()
    cv2.floodFill(filled, ff, (0,0), 1); vmask = vmask | (1-filled)
    ys,xs = np.nonzero(vmask); vx0,vy0,vx1,vy1 = xs.min(),ys.min(),xs.max(),ys.max()
    inner = cv2.erode(vmask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7))).astype(bool)
    ref = np.median(col[inner & (lum<np.percentile(lum[inner],40))],axis=0)
    glow = inner & ((col[...,2] > ref[2]+10) | (hsv[...,2]>120))
    glow = cv2.dilate(glow.astype(np.uint8), np.ones((5,5),np.uint8)) & inner.astype(np.uint8)
    clean8 = cv2.inpaint(col.astype(np.uint8), glow, 9, cv2.INPAINT_TELEA)
    clean = cv2.GaussianBlur(clean8,(0,0),2.2).astype(np.float32)
    m = cv2.GaussianBlur(glow.astype(np.float32),(0,0),1.5)[...,None]
    clean = col*(1-m) + clean*m
    base = ref

    # ---- place on a common bottom-aligned canvas ----
    ys_a,xs_a = np.nonzero(alpha>0.02)
    ax0,ay0,ax1,ay1 = xs_a.min(),ys_a.min(),xs_a.max(),ys_a.max()
    cw, ch_ = ax1-ax0+1, ay1-ay0+1
    ox = (S-cw)//2 - ax0; oy = BOTTOM-ch_ - ay0
    canvas = np.zeros((S,S,4),np.uint8)
    clean, alpha = defringe(clean, alpha)
    rgba = np.dstack([clean, alpha*255]).astype(np.uint8)
    canvas[ay0+oy:ay1+oy+1, ax0+ox:ax1+ox+1] = rgba[ay0:ay1+1, ax0:ax1+1]
    cv2.imwrite(os.path.join(OUT, f'mug-{name}.png'), canvas)
    meta[name] = {
      'visor': [int(vx0+ox), int(vy0+oy), int(vx1-vx0+1), int(vy1-vy0+1)],
      'eyes': [[round(float(e[1][0]+ox),1), round(float(e[1][1]+oy),1), int(e[0][2]), int(e[0][3])] for e in eyes],
      'base': [int(v) for v in base[::-1]],
    }
    print(name, meta[name])
print(json.dumps(meta, indent=1))

"""Genera el logo de Fútbol hoy (docs/marca/*.svg), public/favicon.svg e imprime la marca incrustada en index.astro.
Uso: python generar.py BarlowCondensed-ExtraBold.ttf   (requiere fonttools; fuente OFL en github.com/google/fonts, ofl/barlowcondensed)"""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import os,sys
f=TTFont(sys.argv[1]);gs=f.getGlyphSet();cm=f.getBestCmap();CAP=f['OS/2'].sCapHeight
AQUI=os.path.dirname(os.path.abspath(__file__));OUT=AQUI+'/';PUB=AQUI+'/../../public/'
def word(t,x,base,cap,tr=0):
    """-> (path, x_fin) con el borde izquierdo de tinta en x"""
    s=cap/CAP;p=SVGPathPen(gs,ntos=lambda v:('%.1f'%v).rstrip('0').rstrip('.'));cx=None;end=0
    for c in t:
        n=cm[ord(c)];b=BoundsPen(gs);gs[n].draw(b)
        if b.bounds is None: cx+=gs[n].width*s;continue
        if cx is None: cx=x-b.bounds[0]*s
        gs[n].draw(TransformPen(p,(s,0,0,-s,cx,base)));end=cx+b.bounds[2]*s;cx+=gs[n].width*s+tr
    return p.getCommands(),end
def svg(n,w,h,body,t):
    open(OUT+n,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" role="img"><title>{t}</title>{body}</svg>\n')
from math import *
V,B,R,N='#185235','#f2f7f2','#d41d18','#111111'
def ix(p,q,a,b):
    d=(p[0]-q[0])*(a[1]-b[1])-(p[1]-q[1])*(a[0]-b[0]);u=p[0]*q[1]-p[1]*q[0];v=a[0]*b[1]-a[1]*b[0]
    return ((u*(a[0]-b[0])-(p[0]-q[0])*v)/d,(u*(a[1]-b[1])-(p[1]-q[1])*v)/d)
pol=lambda r,g:(r*sin(radians(g)),r*cos(radians(g)))
def paneles(cx,cy,r,rim=90,P=33,w=3.5,ini=68,lado=(79,15.5),borde=18,suelto=False):
    """Pentágono, costuras y 5 parches en un solo contorno; radio base 100."""
    s=r/100;out=[]
    if suelto:
        q=lambda p:f'{cx+p[0]*s:.1f} {cy-p[1]*s:.1f}'
        o='M'+'L'.join(q(pol(P,72*i)) for i in range(5))+'Z'
        for i in range(5):
            t=72*i;o+=f'M{q(pol(rim,t-borde))}L{q(pol(lado[0],t-lado[1]))}L{q(pol(ini,t))}L{q(pol(lado[0],t+lado[1]))}L{q(pol(rim,t+borde))}A{rim*s:.1f} {rim*s:.1f} 0 0 0 {q(pol(rim,t-borde))}Z'
        return o
    sm=((w,0),(w,100))
    a=ix(pol(P,0),pol(P,72),*sm);b=ix(pol(ini,0),pol(*lado),*sm);c=pol(*lado);d=pol(rim,borde)
    izq=[(-x,y) for x,y in (a,b,c,d)];der=[d,c,b,a]
    for i in range(5):
        t=radians(72*i)
        for j,(x,y) in enumerate(izq+der):
            X=x*cos(t)+y*sin(t);Y=y*cos(t)-x*sin(t);q=f'{cx+X*s:.1f} {cy-Y*s:.1f}'
            out.append((f'A{rim*s:.1f} {rim*s:.1f} 0 0 1 ' if j==4 else 'L' if out else 'M')+q)
    return ''.join(out)+'Z'
def disco(cx,cy,r):return f'M{cx-r:.1f} {cy:.1f}a{r:.1f} {r:.1f} 0 1 0 {2*r:.1f} 0a{r:.1f} {r:.1f} 0 1 0 {-2*r:.1f} 0Z'
def balon(cx,cy,r,modo,col,pan=None,**k):
    if modo=='osc':  # balón claro sobre fondo oscuro; paneles calados o de color
        if pan:return f'<path fill="{col}" d="{disco(cx,cy,r)}"/><path fill="{pan}" d="{paneles(cx,cy,r,**k)}"/>'
        return f'<path fill="{col}" fill-rule="evenodd" d="{disco(cx,cy,r)}{paneles(cx,cy,r,**k)}"/>'
    k['rim']=93
    return f'<path fill="{pan or col}" fill-rule="evenodd" d="{disco(cx,cy,r)}{disco(cx,cy,r*.91)}"/><path fill="{pan or col}" d="{paneles(cx,cy,r,**k)}"/>'
PEQ=dict(P=36,w=5,ini=71,lado=(81,14),borde=16)
MINI=dict(suelto=True,P=44,ini=76,lado=(84,13),borde=15)
def hoy(x,base,cap,modo,F,pan,**k):
    g=cap*.07;h,e=word('H',x,base,cap);r=cap*.53;cx=e+g+r;y,e2=word('Y',cx+r+g*.45,base,cap)
    return f'<path fill="{F}" d="{h}{y}"/>'+balon(cx,base-cap/2,r,modo,F,pan,**k),e2
T='Fútbol hoy'
for n,modo,F,pan in(('negro','cla',N,None),('claro','cla',V,None),('claro-vivo','cla',N,R),('oscuro','osc',B,None),('oscuro-vivo','osc',B,R)):
    d,w=word('FÚTBOL',20,170,110,1);cap=110
    for _ in range(30):_,e=hoy(20,0,cap,modo,F,pan);cap*=(w-20)/(e-20)
    base=170+20+cap*1.03;b,_=hoy(20,base,cap,modo,F,pan)
    svg(f'logo-bloque-{n}.svg',w+20,base+24,f'<path fill="{F}" d="{d}"/>'+b,T)
    d,w=word('FÚTBOL',12,190,140,1);b,e=hoy(w+40,190,140,modo,F,pan,**PEQ)
    svg(f'logo-linea-{n}.svg',e+12,220,f'<path fill="{F}" d="{d}"/>'+b,T)
    svg(f'balon-{n}.svg',256,256,balon(128,128,112,modo,F,pan),T)
    svg(f'balon-mini-{n}.svg',256,256,balon(128,128,116,modo,F,pan,**MINI),T)
    svg(f'balon-peq-{n}.svg',256,256,balon(128,128,114,modo,F,pan,**PEQ),T)

# Icono: ficha de césped con el balón en rojo; a 20 px o menos, el dibujo «mini»
def ficha(r,k,rx=0):
    return f'<rect width="256" height="256" rx="{rx}" fill="{V}"/>'+balon(128,128,r,'osc',B,R,**k)
svg('icono-16.svg',256,256,ficha(112,MINI,40),T)
svg('icono-peq.svg',256,256,ficha(106,PEQ,40),T)
svg('icono-app.svg',256,256,ficha(92,{}),T)
svg('icono-maskable.svg',256,256,ficha(76,{}),T)
OUT=PUB
svg('favicon.svg',256,256,'<style>.m{display:none}@media(max-width:20px){.m{display:inline}.g{display:none}}</style>'
  f'<rect width="256" height="256" rx="40" fill="{V}"/><g class="g">{balon(128,128,106,"osc",B,R,**PEQ)}</g><g class="m">{balon(128,128,112,"osc",B,R,**MINI)}</g>',T)
# Cabecera: letras y balón por separado (el balón bota); el viewBox es la altura de las mayúsculas
c=100;d,w=word('FÚTBOL',0,c,c,.7);h,e=word('H',w+20,c,c);r=53;cx=e+7+r;y,e2=word('Y',cx+r+3,c,c)
print(
 f'<span class="marca" id="marca" role="img" aria-label="Fútbol hoy"><svg class="letras" viewBox="0 0 {e2:.0f} 100" aria-hidden="true"><path fill="currentColor" d="{d}{h}{y}"/></svg>'
 f'<svg class="balon-o" viewBox="0 0 106 106" style="left:{(cx-r)/100:.3f}em" aria-hidden="true"><circle cx="53" cy="53" r="53" fill="currentColor"/><path class="paneles" d="{paneles(53,53,53,**PEQ)}"/></svg></span>\n')

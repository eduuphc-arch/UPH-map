import math, numpy as np, xml.etree.ElementTree as et
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
lat=-6.229699;lon=106.6115485
co=math.cos(math.radians(19));si=math.sin(math.radians(19))
kx=111320*math.cos(math.radians(lat));ky=110574
def ll(x,z):
 return lon+(co*x-si*z)/kx,lat-(si*x+co*z)/ky
def local(e,n):
 a=(e-lon)*kx;b=(lat-n)*ky
 return co*a+si*b,-si*a+co*b
def xy(x,z): return (int((x+275)*3),int((z+230)*3))
def grid(im,color):
 d=ImageDraw.Draw(im,'RGBA')
 for x in range(-260,251,20):
  d.line((xy(x,-230),xy(x,110)),(255,255,255,72))
  for z in (-225,93,-65):d.text(xy(x,z),str(x),font=ImageFont.truetype('arialbd.ttf',13),fill=color,stroke_width=2,stroke_fill='#222')
 for z in range(-220,101,20):
  d.line((xy(-275,z),xy(240,z)),(255,255,255,72))
  for x in (-274,-8,222):d.text(xy(x,z),str(z),font=ImageFont.truetype('arialbd.ttf',13),fill=color,stroke_width=2,stroke_fill='#222')
r=et.parse('map.osm');pts={n.get('id'):local(float(n.get('lon')),float(n.get('lat')))for n in r.iter('node')}
def features():
 for w in r.iter('way'):
  tags={t.get('k'):t.get('v') for t in w.iter('tag')}
  yield w.get('id'),[pts[n.get('ref')]for n in w.iter('nd')],tags

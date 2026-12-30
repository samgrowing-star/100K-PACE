import numpy as np, json, glob
from pathlib import Path
from scipy.spatial.transform import Rotation as Rot
from scipy import sparse
from numpy.linalg import norm
sin,cos,pi=np.sin,np.cos,np.pi
R=lambda axis,deg:Rot.from_euler(axis,deg,degrees=True).as_matrix()
I=np.eye(3)
mesh=Path('body.obj')
lines=mesh.read_text().splitlines()
v=np.array([list(map(float,l.split()[1:])) for l in lines if l.startswith('v ') and len(l.split())==4][:19158])
for kind,mix in [('caucasian',1.),('universal',.53)]:
 a=np.loadtxt(glob.glob(kind+'*.target')[0]);v[a[:,0].astype(int)]+=a[:,1:]*mix
v=v*[-.1,.1,-.1]
j=json.load(open('default.mhskel'))
w=json.load(open('default_weights.mhw'))['weights']
J={k:v[a].mean(0) for k,a in j['joints'].items()}
B=j['bones']
start=lambda k:J[B[k]['head']]
end=lambda k:J[B[k]['tail']]
if __name__=='__main__':
 print(len(v),mesh,v[:13380].min(0),v[:13380].max(0))
 for k in B:
  if k.startswith(('spine','neck','head','root')) or (k.endswith('.R') and k.startswith(('upper','lower','wrist','clavi','pelvis','should','foot','finger3','finger2','finger5','toe1','eye.'))):
   print(k,str(B[k]['parent']),np.round(start(k),3),np.round(end(k),3))
 print([x for x in lines if x.startswith('g ')][:12])

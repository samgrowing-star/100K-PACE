from model import *
import struct
from scipy.sparse import coo_matrix
from scipy.spatial.transform import Rotation
faces=np.array([[int(i.split('/')[0])-1 for i in l.split()[1:]] for l in lines if l.startswith('f ')][:13378])
n=faces.max()+1
print(n)
names=list(B.keys())
wi=[];bi=[];wv=[]
for k,weights in w.items():
 for i,f in weights:
  if i<n:wi.append(i);bi.append(names.index(k));wv.append(f)
W=coo_matrix((wv,(wi,bi)),shape=(n,len(names))).tocsr()
W=sparse.diags(1/np.maximum(1e-8,W.sum(1).A1))@W
assert W.sum(1).min()>.99
def unit(v):return v/norm(v)
def basis(d,u):
 a=unit(d);b=unit(np.cross(a,u));return np.stack([a,b,np.cross(a,b)],1)
def align(d,q,axis=[1,0,0]):return basis(q,axis)@basis(d,axis).T
def ik(p,q,l1,l2,pole):
 axis=unit(q-p);a=norm(q-p);h=(a*a+l1*l1-l2*l2)/(2*a)
 return p+h*axis+np.sqrt(max(.0001,l1*l1-h*h))*unit(pole-axis*np.dot(axis,pole))
def skin(A):
 P={};T={}
 def place(b,r,t=None):
  if t is None:t=transform(B[b]['parent'],start(b))
  P[b]=r;T[b]=np.array(t)-r@start(b)
 def transform(b,p):return P[b]@p+T[b]
 shift=.006*sin(A)
 hip=np.array([shift,1.032+.002*cos(A*2),.213])
 place('root',R('x',-30),hip+R('x',-30)@(start('root')-end('root')))
 for k,d in zip('spine05 spine04 spine03 spine02 spine01 neck01 neck02 neck03 head'.split(),[-42,-50,-56,-57,-49,-45,-37,-25,-13]):
  place(k,R('z',.86*sin(A))@R('x',d))
 pivots=[transform('head',start('head'))]
 for sign,ext in [(1,'.R'),(-1,'.L')]:
  def link(b,e,endpt,axis=[1,0,0]):
   b+=ext;e+=ext
   p=transform(B[b]['parent'],start(b))
   r=align(end(e)-start(b),endpt-p,axis)
   place(b,r)
   if e!=b:place(e,r)
   return transform(e,end(e))
  place('pelvis'+ext,P['root'])
  pelvis=transform('pelvis'+ext,end('pelvis'+ext))
  pedal=np.array([.093*sign,.273+.17*sign*cos(A),.07-.17*sign*sin(A)])
  footrot=R('x',-10+6*sign*sin(A)+5*sign*cos(A))
  ankle=pedal+footrot@np.array([0,.091,.126])
  knee=ik(pelvis,ankle,norm(start('lowerleg01'+ext)-start('upperleg01'+ext)),norm(start('foot'+ext)-start('lowerleg01'+ext)),np.array([.018*sign,0,-1]))
  link('upperleg01','upperleg02',knee)
  ank=link('lowerleg01','lowerleg02',ankle)
  place('foot'+ext,footrot)
  pivots.append(np.r_[pedal,-10+6*sign*sin(A)+5*sign*cos(A)])
  place('clavicle'+ext,R('y',11*sign)@P['spine01'])
  place('shoulder01'+ext,R('y',14*sign)@P['spine01'])
  shoulder=transform('shoulder01'+ext,end('shoulder01'+ext))
  wrist=np.array([.202*sign,.914,-.458])
  elbow=ik(shoulder,wrist,norm(end('upperarm02'+ext)-start('upperarm01'+ext)),norm(end('lowerarm02'+ext)-start('lowerarm01'+ext)),np.array([.22*sign,-1,.6]))
  link('upperarm01','upperarm02',elbow,[0,0,1])
  hand=link('lowerarm01','lowerarm02',wrist)
  wh=align(start('finger3-1'+ext)-start('wrist'+ext),np.array([.009*sign,-.04,-.074]))
  place('wrist'+ext,wh)
  for digit in range(1,6):
   if digit>1:place('metacarpal'+str(digit-1)+ext,wh)
   for m in [1,2,3]:
    angle=([12,32,52] if digit==1 else [34,74,117])[m-1]
    place(f'finger{digit}-{m}'+ext,R('z',(-1 if digit>1 else 1)*sign*angle*.48)@R('x',-angle)@wh)
  if A==0:print(ext,shoulder,elbow,hand,knee,ank,norm(ank-ankle))
 def fill(k):
  if k not in P:
   parent=B[k]['parent'];fill(parent);place(k,P[parent])
 for k in names:fill(k)
 # Dual quaternion skinning avoids collapsing bent shoulders, elbows and knees.
 quat=Rotation.from_matrix([P[k] for k in names]).as_quat()
 trans=np.array([T[k] for k in names])
 def mul(q,b):
  a,c=q[:,:3],q[:,3:];x,y=b[:,:3],b[:,3:]
  return np.c_[c*x+y*a+np.cross(a,x),c*y-(a*x).sum(1)[:,None]]
 roots=quat[W.argmax(1).A1]
 weights=W.tocoo()
 weights.data*=np.sign((roots[weights.row]*quat[weights.col]).sum(1))
 dual=mul(np.c_[trans,np.zeros(len(names))],quat)/2
 q=weights@quat;den=norm(q,axis=1)[:,None];q/=den
 pos=Rotation.from_quat(q).apply(rest)+2*mul((weights@dual)/den,q*[-1,-1,-1,1])[:,:3]
 for _ in range(3):pos+=soft*(adj@pos-pos)
 return pos,np.hstack(pivots)
rest=v[:n].copy()
# Fit a continuous opaque suit over the torso, pelvis and thighs.
x,y,z=rest.T
weights=lambda parts:W[:,[i for i,k in enumerate(names) if k.startswith(parts)]].sum(1).A1
arm=weights(('upperarm','lowerarm','wrist','finger','metacarpal','shoulder'))
glove=weights(('wrist','finger','metacarpal'))
ax=abs(x)
leg=weights(('foot','toe'))
sleeve=(ax-.188)*.677+(.582-y)*.736
shorts=np.clip((.17-y)*13,0,1)
i=faces.flatten();l=np.roll(faces,1,axis=1).flatten()
adj=coo_matrix((np.ones(len(i)),(i,l)),shape=(n,n)).tocsr()
adj=adj+adj.T;adj=sparse.diags(1/np.maximum(adj.sum(1).A1,1))@adj
soft=(np.where((y<.33)&(y>-.13)&(ax<.23),.39,np.where((y<.66)&(y>.43)&(ax>.132),.21,.042)))[:,None]
cloth=(y<.675)&(y>-.214)&(ax<.21)
for _ in range(5):
 diff=adj@rest-rest
 rest[cloth]+=diff[cloth]*.28
x,y,z=rest.T
z[cloth]+=np.sign(z[cloth]+.025)*.003
# Delete foot surfaces below shoe uppers. Physical shoe last and cleat are separate.
faces=faces[~((y[faces].mean(1)<-.747))]
tri=np.vstack((faces[:,[0,1,2]],faces[:,[0,2,3]]))
frames=32
arr=[];anchors=[]
for t in range(frames):
 p,h=skin(2*pi*t/frames)
 arr.append(p);anchors.append(h)
arr=np.array(arr)
indices,tri=np.unique(tri,return_inverse=True);tri=tri.reshape(-1,3)
arr=arr[:,indices]
print('anchors',anchors[0], 'range',arr.min((0,1)),arr.max((0,1)))
vtx=np.c_[rest,arm,glove,sleeve][indices]
with open('../../athlete.bin','wb') as f:
 f.write(struct.pack('<III',len(indices),len(tri)*3,frames))
 f.write(tri.astype('<u2').tobytes());f.write(vtx.astype('<f4').tobytes())
 f.write(np.array(anchors).astype('<f4').tobytes())
 f.write(np.rint(arr*16000).astype('<i2').tobytes())

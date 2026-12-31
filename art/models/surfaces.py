"""Orthographic material bakes. Heights and RGB are rasterised together, then
differenced in tangent space. No lights or view direction in the albedo."""
from math import cos, sin
import struct
import zlib
import numpy as np


def png(path, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
    h, w, _ = pixels.shape
    rows = b"".join(b"\0" + row.tobytes() for row in pixels[::-1])
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w,h,8,6 if pixels.shape[2]==4 else 2,0,0,0))
                     + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def bake(out):
    rng = np.random.default_rng(8)
    size = 512
    y,x = np.mgrid[:size,:size]

    def noise(nx,ny):
        grid = rng.standard_normal((ny+1,nx+1))
        u,v = x*nx/size,y*ny/size
        i,j = u.astype(int),v.astype(int)
        u,v = u-i,v-j
        return (grid[j,i]*(1-u)+grid[j,i+1]*u)*(1-v)+(grid[j+1,i]*(1-u)+grid[j+1,i+1]*u)*v

    sheets = np.empty((3,2*size,2*size,3),dtype=np.uint8)

    def tile(index, color, relief, rough):
        dy,dx = np.gradient(relief)
        normals = np.stack([-dx,-dy,np.ones_like(dx)],axis=-1)
        normals /= np.linalg.norm(normals,axis=-1,keepdims=True)
        # Occlude troughs at two scales. Sample inside each material island.
        ao = np.ones_like(dx)
        for k in [2,8]:
            for axis in [0,1]:
                rim = (np.roll(relief,k,axis)+np.roll(relief,-k,axis))/2
                ao -= np.maximum(0,rim-relief)*.09
        orm = np.stack([np.maximum(.55,ao),rough+.025*relief,x*0],axis=-1)
        i,j = index%2*size,index//2*size
        sheets[:,j:j+size,i:i+size] = np.clip([color,127.5*(normals+1),255*orm],0,255)

    # Project the reference's layered straw ribbons into a height buffer.
    # Each stalk has its own drift, crown, broken tip and shaded root.
    colors = np.array([[216,183,102],[201,165,82],[185,143,69],[226,198,128],[168,130,63]])
    rgb = np.zeros((size,size,3))
    height = np.zeros_like(x,dtype=float)
    for row in range(15,-2,-1):
        for _ in range(510):
            start = rng.uniform(-10,522)
            base = int(row*35+rng.normal(0,4)+4*np.sin(start*.052+row))
            length = rng.integers(44,71)
            yy = np.arange(max(0,base),min(size,base+length))[:,None]
            t = (yy-base)/length
            mid = start+t*rng.normal(0,2)+np.sin(4*t)*.6
            xx = mid.astype(int)+np.arange(-3,4)
            crown = 1-((xx-mid)/rng.uniform(1.15,2.6))**2
            mask = (xx>=0)&(xx<size)&(crown>0)
            a,b = (yy+xx*0)[mask],xx[mask]
            rgb[a,b] = colors[rng.integers(5)]*rng.uniform(.81,1.14)*(.67+.36*t+.14*crown)[mask,None]
            height[a,b] = (.8*crown+.65*t)[mask]+rng.uniform(0,.7)
    tile(0,rgb*(1+.075*noise(10,6))[:,:,None],height,.83)
    warp = x+noise(5,2)*5+10*np.sin(y*.014+x*.023)
    rings = np.sin(.61*warp+noise(20,3)*2)
    grain = noise(140,6)*.47+noise(34,3)*.48+rings*.5+noise(410,20)*.28
    tile(1,(1+.21*grain[:,:,None])*[141,96,60],grain*1.4,.84)
    for index,base,rough in [(2,[166,156,143],.93),(3,[234,216,180],.96)]:
        lumps = noise(6,7)+noise(21,21)*.6+noise(70,70)*.42+noise(240,240)*.26
        tile(index,(1+lumps[:,:,None]*(.12 if index==2 else .045))*base,lumps*(1.6 if index==2 else .7),rough)
    for name,pixels in zip(['colour','normal','orm'],sheets):
        png(out/(name+'.png'),pixels)

def foliage(out):
    """Two cutouts, broad leaves and fine sprays of needles. Keep colour in transparent margins."""
    rng = np.random.default_rng(42)
    image = np.full((256,512,4),[195,205,162,0],dtype=np.uint8)
    for pine in [0,1]:
        tile = image[:,256*pine:256*(pine+1)]
        y,x = np.mgrid[:256,:256]
        def stroke(a,b,width,value):
            dx,dy=b[0]-a[0],b[1]-a[1]
            t=((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)
            v=np.abs((x-a[0])*dy-(y-a[1])*dx)/(dx*dx+dy*dy)**.5
            mask=(t>0)&(t<1)&(v<width*(.1+np.sin(np.clip(t,0,1)*np.pi)**.75))
            k=value*(.88+.21*(v[mask]<width*.09)+.19*t[mask])
            tile[mask,:3]=np.minimum(255,k[:,None]*[.98,1,.91])
            tile[mask,3]=255
        stroke((128,0),(128,246),4,126)
        for i in range(16):
            h=24+i*12
            sign=(-1)**i
            w=sign*(96-i*4)
            stroke((128,h-15),(128+w,h+40),2.6,133)
            for j in range(12 if pine else 6):
                u=(j+1)/(12 if pine else 6)
                a=(128+w*u,h-15+u*55)
                length=rng.uniform(18,35) if pine else rng.uniform(30,48)
                angle=rng.uniform(-.5,.35) if j%2 else rng.uniform(1.1,1.85)
                stroke(a,(a[0]+sign*cos(angle)*length,a[1]+sin(angle)*length),2.5 if pine else rng.uniform(9,16),rng.uniform(205,292))
    png(out/'foliage.png',image)

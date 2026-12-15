import numpy as np, wave
SR=44100; DUR=47.4; BPM=118; beat=60/BPM; e=beat/2
N=int(SR*DUR); out=np.zeros(N); rng=np.random.default_rng(7)
def add(sig,t,g=1.0):
    i=int(t*SR); j=min(N,i+len(sig)); 
    if i<N: out[i:j]+=g*sig[:j-i]
def env(n,a=0.005,r=0.1):
    t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/r)
def acc(f,d):
    n=int(d*SR); t=np.arange(n)/SR; s=0
    for det in (0,2.6):  # two detuned reeds -> musette
        ff=f+det
        for h,a in [(1,1),(2,.55),(3,.35),(4,.22),(5,.12),(6,.08)]:
            s=s+a*np.sin(2*np.pi*ff*h*t)
    am=np.minimum(1,t/0.02)*np.minimum(1,(d-t)/0.03).clip(0)
    return s*am*(1+0.08*np.sin(2*np.pi*5.5*t))
def bass(f,d):
    n=int(d*SR); t=np.arange(n)/SR
    return (np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t))*env(n,.005,.25)
def caja(open_):
    n=int(.35*SR); t=np.arange(n)/SR
    f=(150 if open_ else 210)*np.exp(-t*8)+ (90 if open_ else 140)
    s=np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.001,.12 if open_ else .05)
    s+=rng.standard_normal(n)*env(n,.001,.025)*.35
    return s
def guach(d,acc_):
    n=int(d*SR); t=np.arange(n)/SR
    x=rng.standard_normal(n); x=np.diff(x,prepend=0)  # brighten
    rasp=(1+np.sign(np.sin(2*np.pi*70*t)))*.5
    return x*rasp*np.minimum(1,t/.01)*np.exp(-t/(d*.6))*(1 if acc_ else .55)
nt=lambda m:440*2**((m-69)/12)
chords={'G':[55,59,62,67],'C':[60,64,67,72],'D':[62,66,69,74],'Em':[52,55,59,64]}
roots={'G':(43,50),'C':(48,43),'D':(50,45),'Em':(40,47)}
prog=['G','G','C','C','D','D','G','G','Em','Em','C','C','D','D','G','D']
bar=2*beat
mel_pat=[3,2,1,2, 3,1,2,0]  # chord index per eighth... simple riff
t0=0.0; k=0
while t0<DUR-1.5:
    ch=prog[k%len(prog)]; c=chords[ch]; r=roots[ch]
    # bass: root on 1, fifth on 2
    add(bass(nt(r[0]),beat*.9),t0,.55); add(bass(nt(r[1]),beat*.9),t0+beat,.45)
    # caja: eighths, open on "and of 2"
    for i in range(4): add(caja(i==3),t0+i*e,.35 if i!=3 else .5)
    # guacharaca: long-short-short pattern
    add(guach(e*.9,True),t0,.12); add(guach(e*.45,False),t0+e,.1); add(guach(e*.45,False),t0+e*1.5,.1)
    add(guach(e*.9,True),t0+2*e,.12); add(guach(e*.9,False),t0+3*e,.1)
    # accordion riff in 16ths-ish (eighths with pickups), plus chord stab
    seq=[c[3],c[2],c[1],c[2]] if k%2==0 else [c[3]+2 if ch!='D' else c[3]+1,c[3],c[2],c[1]]
    if k%4==3: seq=[c[1],c[2],c[3],c[3]+4]
    for i,m in enumerate(seq): add(acc(nt(m+12),e*.85),t0+i*e,.06)
    add(acc(nt(c[1]),bar*.45),t0+e,.03); add(acc(nt(c[2]),bar*.45),t0+e,.03)
    t0+=bar; k+=1
# fade
fade=np.ones(N); fs=int((DUR-2.0)*SR); fade[fs:]=np.linspace(1,0,N-fs); out*=fade
fi=int(.3*SR); out[:fi]*=np.linspace(0,1,fi)
out=out/np.max(np.abs(out))*.85
w=wave.open('music.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out*32767).astype(np.int16).tobytes()); w.close()
print('done')

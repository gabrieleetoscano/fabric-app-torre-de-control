import sys,json,datetime as dt
import pandas as pd, numpy as np
from timezonefinder import TimezoneFinder
from zoneinfo import ZoneInfo
src,oa,us,out=sys.argv[1:5]
use=['FlightDate','Reporting_Airline','Tail_Number','Flight_Number_Reporting_Airline','Origin','OriginCityName','Dest','DestCityName','CRSDepTime','DepDelay','TaxiOut','AirTime','TaxiIn','ArrDelay','ArrDel15','Cancelled','CancellationCode','Diverted','CRSElapsedTime','Distance']
d=pd.read_csv(src,usecols=use,dtype={'CRSDepTime':'Int64','CancellationCode':str,'Tail_Number':str})
d=d[d.FlightDate.isin(['2024-07-12','2024-07-19','2024-07-26'])].copy()
a=pd.read_csv(oa,usecols=['ident','iata_code','latitude_deg','longitude_deg','type','name'])
a.loc[a.ident=='KPBI','iata_code']='PBI'
a=a[a.iata_code.notna()&(a.type!='closed')].drop_duplicates('iata_code').set_index('iata_code')
cod=sorted(set(d.Origin)|set(d.Dest)); miss=[c for c in cod if c not in a.index]; print('aeropuertos',len(cod),'sin coord',miss)
tf=TimezoneFinder(); ET=ZoneInfo('America/New_York')
city=pd.concat([d[['Origin','OriginCityName']].set_axis(['c','n'],axis=1),d[['Dest','DestCityName']].set_axis(['c','n'],axis=1)]).drop_duplicates('c').set_index('c').n
rows=[];off={}
for c in cod:
    lat,lon=a.loc[c,['latitude_deg','longitude_deg']]
    tz=tf.timezone_at(lat=lat,lng=lon)
    o=(dt.datetime(2024,7,19,12,tzinfo=ZoneInfo(tz)).utcoffset()-dt.datetime(2024,7,19,12,tzinfo=ET).utcoffset()).total_seconds()/60
    off[c]=o; nm,st=city[c].rsplit(', ',1)
    rows.append((c,nm,st,round(lat,4),round(lon,4),tz))
pd.DataFrame(rows,columns=['Aeropuerto','Ciudad','Estado','Latitud','Longitud','Zona horaria']).to_csv(out+'/Aeropuertos.csv',index=False,encoding='utf-8')
h=d.CRSDepTime.astype(int); loc=(h//100)*60+h%100
d['prog']=loc-d.Origin.map(off)           # minuto ET de la salida programada (00:00 ET del dia)
d['desp']=d.prog+d.DepDelay+d.TaxiOut
air=d.AirTime.where(d.AirTime.notna(), (d.CRSElapsedTime-25).clip(lower=20))
d['ater']=d.desp+air
d.loc[d.Cancelled==1,['desp','ater']]=np.nan
est=np.select([d.Cancelled==1,d.Diverted==1,d.ArrDel15==1],['Cancelado','Desviado','Con retraso'],'A tiempo')
d['Estado']=est
mot={'A':'Aerolínea','B':'Meteorología','C':'Sistema aéreo','D':'Seguridad'}
v=pd.DataFrame({'Fecha':d.FlightDate,'Compañía':d.Reporting_Airline,'Vuelo':d.Reporting_Airline+d.Flight_Number_Reporting_Airline.astype(str),'Origen':d.Origin,'Destino':d.Dest,'Estado vuelo':d.Estado,'Motivo cancelación':d.CancellationCode.map(mot),
 'Minuto programado':d.prog.astype(int),'Minuto despegue':d.desp.round().astype('Int64'),'Minuto aterrizaje':d.ater.round().astype('Int64'),'Retraso llegada (min)':d.ArrDelay.round().astype('Int64')})
v=v.sort_values(['Fecha','Minuto programado','Vuelo']).reset_index(drop=True); v.insert(0,'Id',v.index+1)
v.to_csv(out+'/Vuelos.csv',index=False,encoding='utf-8')
print(v.shape, v.isna().sum().to_dict()); print(v.describe().to_string())
print('despegue<prog-120',((v['Minuto despegue']-v['Minuto programado'])<-60).sum(),'dur<=0',((v['Minuto aterrizaje']-v['Minuto despegue'])<=0).sum())
print(v.groupby(['Fecha','Estado vuelo']).size().unstack())
print(v[v['Estado vuelo']=='Cancelado'].groupby(['Fecha','Motivo cancelación']).size().unstack())
print(v.groupby(['Compañía','Fecha']).agg(v=('Id','size'),c=('Estado vuelo',lambda s:(s=='Cancelado').sum())).unstack())
t=v[v.Fecha=='2024-07-19']; print(t[t['Estado vuelo']=='Cancelado'].Origen.value_counts().head(8))
for f,g in v.groupby('Fecha'):
    act=[(((g['Minuto despegue']<=m)&(g['Minuto aterrizaje']>m)).sum(),m) for m in range(0,1800,5)]; print(f,'max en el aire',max(act)); print([x for x,m in act if m%120==0])
# mapa
T=json.load(open(us)); tr=T['transform']; sc,tl=tr['scale'],tr['translate']
arcs=[]
for arc in T['arcs']:
    x=y=0;p=[]
    for q in arc: x+=q[0];y+=q[1];p.append((x*sc[0]+tl[0],y*sc[1]+tl[1]))
    arcs.append(p)
def simp(p,e):
    if len(p)<3: return p
    (x1,y1),(x2,y2)=p[0],p[-1]; dm=0;k=0; L=np.hypot(x2-x1,y2-y1)
    for i in range(1,len(p)-1):
        x,y=p[i]; q=abs((y2-y1)*x-(x2-x1)*y+x2*y1-y2*x1)/L if L else np.hypot(x-x1,y-y1)
        if q>dm: dm,k=q,i
    return simp(p[:k+1],e)[:-1]+simp(p[k:],e) if dm>e else [p[0],p[-1]]
sys.setrecursionlimit(10000); arcs=[simp(a,0.04) for a in arcs]
M=[]
for g in T['objects']['states']['geometries']:
    if g['id'] in('02','15','72','60','66','69','78'): continue
    polys=g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]
    for pi,poly in enumerate(polys):
        ring=[]
        for i in poly[0]:
            seg=arcs[i] if i>=0 else arcs[~i][::-1]; ring+=seg if not ring else seg[1:]
        if len(ring)<5: continue
        M+=[(g['properties']['name'],pi+1,o+1,round(x,3),round(y,3)) for o,(x,y) in enumerate(ring)]
m=pd.DataFrame(M,columns=['Estado','Parte','Orden','Longitud','Latitud']); m.to_csv(out+'/Mapa.csv',index=False,encoding='utf-8'); print('mapa',m.shape,m.Estado.nunique())
N={'9E':'Endeavor Air','AA':'American Airlines','AS':'Alaska Airlines','B6':'JetBlue','DL':'Delta Air Lines','F9':'Frontier','G4':'Allegiant Air','HA':'Hawaiian Airlines','MQ':'Envoy Air','NK':'Spirit','OH':'PSA Airlines','OO':'SkyWest','UA':'United Airlines','WN':'Southwest','YX':'Republic Airways'}
pd.DataFrame([(k,N[k]) for k in sorted(d.Reporting_Airline.unique())],columns=['Compañía','Nombre']).to_csv(out+'/Compañias.csv'.replace('ñ','n'),index=False,encoding='utf-8')
pd.DataFrame([('2024-07-12','Viernes 12','Una semana antes',1),('2024-07-19','Viernes 19','El día del apagón',2),('2024-07-26','Viernes 26','Una semana después',3)],columns=['Fecha','Día','Descripción','Orden']).to_csv(out+'/Dias.csv',index=False,encoding='utf-8')

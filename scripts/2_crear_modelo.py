import os,json,sys
B=sys.argv[1]; DATA=sys.argv[2]
def w(p,t):
    p=os.path.join(B,p); os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'w',encoding='utf-8',newline='\n').write(t)
w('TorreDeControl.pbip',json.dumps({"$schema":"https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json","version":"1.0","artifacts":[{"report":{"path":"TorreDeControl.Report"}}],"settings":{"enableAutoRecovery":True}},indent=2))
w('TorreDeControl.Report/definition.pbir',json.dumps({"$schema":"https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json","version":"4.0","datasetReference":{"byPath":{"path":"../TorreDeControl.SemanticModel"}}},indent=2))
w('TorreDeControl.Report/report.json',json.dumps({"config":json.dumps({"version":"5.59","themeCollection":{"baseTheme":{"name":"CY24SU10","version":"5.61","type":2}},"activeSectionIndex":0,"defaultDrillFilterOtherVisuals":True,"settings":{}}),"layoutOptimization":0,"resourcePackages":[],"sections":[{"config":"{}","displayName":"Modelo","displayOption":1,"filters":"[]","height":720.0,"name":"ReportSection","visualContainers":[],"width":1280.0}]},indent=2))
S='TorreDeControl.SemanticModel/'
w(S+'definition.pbism',json.dumps({"$schema":"https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json","version":"4.2","settings":{}},indent=2))
D=S+'definition/'
w(D+'database.tmdl','database\n\tcompatibilityLevel: 1600\n\n')
tabs=['Vuelos','Días','Compañías','Aeropuertos','Mapa']
w(D+'model.tmdl','model Model\n\tculture: es-ES\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tsourceQueryCulture: es-ES\n\tdataAccessOptions\n\t\tlegacyRedirects\n\t\treturnErrorValuesAsNull\n\nannotation __PBI_TimeIntelligenceEnabled = 0\n\n'+''.join(f"ref table {t if t.isascii() else repr(t)}\n" for t in tabs)+'\n')
w(D+'expressions.tmdl',f'expression Carpeta = "{DATA}" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]\n\tannotation PBI_ResultType = Text\n\n')
w(D+'relationships.tmdl','\n'.join([
"relationship rel-dia\n\tfromColumn: Vuelos.Fecha\n\ttoColumn: 'Días'.Fecha\n",
"relationship rel-compania\n\tfromColumn: Vuelos.'Compañía'\n\ttoColumn: 'Compañías'.'Compañía'\n",
"relationship rel-origen\n\tfromColumn: Vuelos.Origen\n\ttoColumn: Aeropuertos.Aeropuerto\n",
"relationship rel-destino\n\tisActive: false\n\tfromColumn: Vuelos.Destino\n\ttoColumn: Aeropuertos.Aeropuerto\n"]))
q=lambda s: s if s.replace('_','').isalnum() and s.isascii() else f"'{s}'"
def table(name,file,cols,desc,measures=''):
    M={'t':('string','type text'),'i':('int64','Int64.Type'),'d':('dateTime','type date'),'n':('double','type number')}
    o=f"/// {desc}\ntable {q(name)}\n\n"+measures
    for c in cols:
        n,t,ds=c[:3]; ex=c[3] if len(c)>3 else ''
        o+=f"\t/// {ds}\n\tcolumn {q(n)}\n\t\tdataType: {M[t][0]}\n"
        if t=='d': o+="\t\tformatString: dd/mm/yyyy\n"
        if t=='i': o+="\t\tformatString: 0\n"
        o+=ex+"\t\tsummarizeBy: none\n"+f"\t\tsourceColumn: {n}\n\n"
    ty=', '.join('{"%s", %s}'%(c[0],M[c[1]][1]) for c in cols)
    o+=f'''\tpartition {q(name)} = m
\t\tmode: import
\t\tsource =
\t\t\t\tlet
\t\t\t\t    Origen = Csv.Document(File.Contents(Carpeta & "\\{file}"), [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
\t\t\t\t    Cabeceras = Table.PromoteHeaders(Origen, [PromoteAllScalars = true]),
\t\t\t\t    Tipos = Table.TransformColumnTypes(Cabeceras, {{{ty}}}, "en-US")
\t\t\t\tin
\t\t\t\t    Tipos

'''
    w(D+f'tables/{name}.tmdl',o)
def mea(n,dax,fmt,ds): return f"\t/// {ds}\n\tmeasure {q(n)} = {dax}\n\t\tformatString: {fmt}\n\n"
I='#,0';P='0.0%'
ms=(mea('Vuelos programados','COUNTROWS ( Vuelos )',I,'Vuelos con salida programada ese día.')
+mea('Vuelos cancelados','CALCULATE ( [Vuelos programados], Vuelos[Estado vuelo] = "Cancelado" ) + 0',I,'Vuelos cancelados.')
+mea('% cancelados','DIVIDE ( [Vuelos cancelados], [Vuelos programados] )',P,'Cancelados sobre programados.')
+mea('Vuelos con retraso','CALCULATE ( [Vuelos programados], Vuelos[Estado vuelo] = "Con retraso" ) + 0',I,'Llegaron 15 minutos tarde o más.')
+mea('% con retraso','DIVIDE ( [Vuelos con retraso], [Vuelos programados] )',P,'Con retraso sobre programados.')
+mea('Vuelos operados','[Vuelos programados] - [Vuelos cancelados]',I,'Programados menos cancelados.')
+mea('Retraso medio (min)',"AVERAGEX ( Vuelos, IF ( NOT ISBLANK ( Vuelos[Retraso llegada (min)] ), MAX ( Vuelos[Retraso llegada (min)], 0 ) ) )",'0.0','Retraso medio en la llegada; los que llegan antes cuentan como 0.'))
table('Vuelos','Vuelos.csv',[('Id','i','Identificador del vuelo en el modelo.','\t\tisKey\n'),('Fecha','d','Día de la salida programada.'),('Compañía','t','Código de la aerolínea que opera.'),('Vuelo','t','Aerolínea y número.'),('Origen','t','Aeropuerto de salida (IATA).'),('Destino','t','Aeropuerto de destino (IATA).'),('Estado vuelo','t','A tiempo, Con retraso (15 min o más en la llegada), Cancelado o Desviado.'),('Motivo cancelación','t','Motivo declarado por la aerolínea. Vacío si no se canceló.'),('Minuto programado','i','Salida programada, en minutos desde las 00:00 hora de Nueva York del día.'),('Minuto despegue','i','Despegue real, en minutos desde las 00:00 hora de Nueva York. Vacío si se canceló.'),('Minuto aterrizaje','i','Aterrizaje real, en minutos desde las 00:00 hora de Nueva York (en desviados, estimado). Vacío si se canceló.'),('Retraso llegada (min)','i','Minutos de retraso en la llegada; negativo si llegó antes.')],'Una fila por vuelo nacional de EE. UU. de los tres viernes. Fuente: BTS, On-Time Performance.',ms)
table('Días','Dias.csv',[('Fecha','d','Fecha.','\t\tisKey\n'),('Día','t','Nombre corto.','\t\tsortByColumn: Orden\n'),('Descripción','t','Qué día es.'),('Orden','i','Orden.')],'Los tres viernes: 12, 19 y 26 de julio de 2024.')
table('Compañías','Companias.csv',[('Compañía','t','Código.','\t\tisKey\n'),('Nombre','t','Nombre de la aerolínea.')],'Aerolíneas que informan al BTS.')
table('Aeropuertos','Aeropuertos.csv',[('Aeropuerto','t','Código IATA.','\t\tisKey\n'),('Ciudad','t','Ciudad.'),('Estado','t','Estado o territorio.'),('Latitud','n','Latitud.'),('Longitud','n','Longitud.'),('Zona horaria','t','Zona horaria local.')],'Aeropuertos con coordenadas. Fuente: OurAirports y BTS.')
table('Mapa','Mapa.csv',[('Estado','t','Estado.'),('Parte','i','Polígono dentro del estado.'),('Orden','i','Orden del punto.'),('Longitud','n','Longitud.'),('Latitud','n','Latitud.')],'Contorno de los estados contiguos de EE. UU., punto a punto, para dibujar el mapa sin servicios externos. Fuente: us-atlas (US Census Bureau).')

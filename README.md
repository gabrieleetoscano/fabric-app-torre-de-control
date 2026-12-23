# Torre de control · tu primera Fabric App con Power BI

Material del vídeo **«Dame 10 minutos y crea tu primera APP con Power BI»** del canal De Hecho.

La app vuelve a ver, minuto a minuto, los vuelos nacionales de EE. UU. del viernes 19 de julio de 2024 (el día del fallo de CrowdStrike) y los compara con el viernes anterior y el siguiente.

## Qué hay aquí

| Carpeta / archivo | Qué es |
|---|---|
| `prompts.txt` | Los prompts que uso en Power BI Desktop for Apps y, al final, un prompt con huecos («PARA TUS DATOS») para tus propios datos |
| `imagenes/` | Las imágenes de referencia que se pasan al chat |
| `modelo/` | El modelo semántico TorreDeControl (proyecto `.pbip`) |
| `datos/` | Los CSV del modelo: vuelos, aeropuertos, compañías, días y contornos del mapa |
| `scripts/` | Cómo se prepararon los datos y el modelo (Python) |
| `app_referencia/` | Una app de referencia en HTML, por si quieres comparar |

## Cómo usarlo

1. Copia la carpeta `datos/` en `C:\TorreDeControl\datos` (o cambia el parámetro **Carpeta** del modelo).
2. Abre `modelo/TorreDeControl.pbip` en Power BI Desktop, **Refresh** y publícalo en tu área de trabajo de Fabric.
3. En Power BI Desktop for Apps: **New report app**, conecta el modelo TorreDeControl y pega el prompt 1 con su imagen de referencia.

Necesitas Windows 11, Power BI Desktop de noviembre de 2026 o posterior, una cuenta con acceso a un tenant de Fabric, GitHub Copilot y permiso para publicar en un área de trabajo ([requisitos](https://learn.microsoft.com/power-bi/create-reports/desktop-for-apps/setup)).

## Fuentes de los datos

- [BTS, On-Time Performance](https://www.transtats.bts.gov/ONTIME/) (Departamento de Transporte de EE. UU.)
- [OurAirports](https://ourairports.com/data/) (dominio público)
- [us-atlas](https://github.com/topojson/us-atlas) (U.S. Census Bureau)

Las cifras son cálculos propios sobre los datos del BTS, comprobados con DAX.

---
Gabriele Toscano · Business Intelligence Specialist · [De Hecho en YouTube](https://www.youtube.com/@DeHechoCiencia)

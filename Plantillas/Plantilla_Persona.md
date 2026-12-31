---
tipo: persona
nombre: ""
apellidos: ""
sexo: M | F | U
generacion: 0
rama: paterna | materna | politica | colateral
fiabilidad_datos: 0
fiabilidad_vinculo: 0
estado_evidencia: confirmado | documentado | documentado-familiar | documentado-indice | testimonio-familiar | secundario | pendiente-partida | hipotesis | candidato | descartado
vivo: false
resumen: "" # Opcional: subtítulo breve para el árbol (profesión u oficio)
fecha_nacimiento: "" # ISO (YYYY-MM-DD) o aproximada ("ca. 1890")
lugar_nacimiento: ""
lugar_nacimiento_id: "" # ID de ficha en Lugares/ si existe
fecha_defuncion: ""
lugar_defuncion: ""
lugar_defuncion_id: "" # ID de ficha en Lugares/ si existe
foto: ""
foto_verificada: false
foto_fuente: ""
# Fuente única de verdad para el árbol y las relaciones directas.
# Acepta IDs simples ("Nombre_Apellido") u objetos { id, fiabilidad, hipotesis }.
relaciones:
  padres: []
  conyuges: []
  hijos: []
  hermanos: []
ultima_actualizacion: {{date:YYYY-MM-DD}}
tags:
  - persona
  - generacion-0
---

# {{title}}

> **Base de datos:** *(fuente principal)*  
> **Vínculo en el árbol:** *(justificación breve)*

## Datos vitales y biográficos
- **Nombre completo:** 
- **Apodo / nombre familiar:** 
- **Nacimiento:** *(detalle y fuente si amplía el YAML)*
- **Defunción / entierro:** *(cementerio / sepultura y fuente)*
- **Profesión / trayectoria:** 
- **Domicilios conocidos:** 

## Relaciones familiares
*(Solo notas de contexto, parentescos ampliados —suegros, abuelos, primos— o hipótesis con fuente; padres, cónyuges, hijos y hermanos directos van en `relaciones:` del YAML.)*

## Fuentes y evidencias
- [[]]

## Discrepancias y pendientes
- [ ] 

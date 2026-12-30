---
tipo: metodologia
titulo: Metodología de Evidencia y Porcentajes de Fiabilidad
ultima_actualizacion: 2026-12-29
tags:
  - metodologia
  - fiabilidad
  - genealogia
---

# Metodología de Evidencia y Porcentajes de Fiabilidad

Para evitar un error habitual en genealogía —confundir la certeza de que una persona histórica existió con la certeza de que es nuestro antepasado— cada nota atómica de esta bóveda separa **dos métricas**:

1. **Fiabilidad de los datos / existencia (`fiabilidad_datos`)**: grado de certeza de que la persona, fecha o hecho descrito existió tal como se recoge en las fuentes.
2. **Fiabilidad del vínculo con el árbol de Jorge (`fiabilidad_vinculo`)**: probabilidad estimada de que el enlace de parentesco hasta [[Jorge_Francisco_de_Benito_Montoya]] sea exacto.

---

## Escala porcentual de fiabilidad

| Rango | Nivel | Criterio de asignación | Ejemplos en esta investigación |
| :---: | :--- | :--- | :--- |
| **95% – 100%** | **Verificado / Evidencia directa** | Certificado literal del Registro Civil, partida sacramental original enlazada o testimonio directo de hechos propios corroborado por fuentes primarias. | Nacimiento de Jorge (100%); fallecimiento de Francisco en esquela (98%). |
| **80% – 94%** | **Muy probable / Documentado indirectamente** | Convergencia de dos o más fuentes independientes o recuerdo familiar directo y consistente. | Residencia en Casa Mantilla (95%); árbol manuscrito paterno G3–G5 (85%–92%). |
| **60% – 79%** | **Probable / Testimonio oral o indicio fuerte** | Testimonio familiar directo sobre generaciones anteriores (abuelos/bisabuelos) sin partida aún localizada, o fuerte convergencia de indicios nominales y geográficos. | Origen familiar de Paco en Carbonero el Mayor (75%); bisabuela Francisca (75%); origen de Marciana en Medina de Rioseco (75%). |
| **35% – 59%** | **Hipótesis plausible** | Coincidencia de apellidos, cronología y/o sepultura compartida, pero sin documento nominativo que pruebe la filiación. | Julio Montoya Fernández como padre de Francisco (45%); Nicolás como padre de Julio (55%). |
| **15% – 34%** | **Provisional / Cadena compuesta o indicio débil** | Eslabones que dependen de varias hipótesis previas sin probar (probabilidad compuesta) o candidatos por mera coincidencia de apellidos. | Nicolás Montoya Gutiérrez como tatarabuelo de Jorge (25%); Tiburcio Montoya Marcos como trastatarabuelo (18%); Julio Gutiérrez de Prada (20%). |
| **0% – 14%** | **Sin base / Descartado** | Homónimos descartados o suposiciones sin soporte documental ni oral. | Homónimos recientes de Francisco Montoya de Andrés. |

---

## Regla de probabilidad compuesta en cadenas genealógicas

Cuando una línea ascendente encadena varios vínculos aún no demostrados documentalmente, la fiabilidad de que el antepasado pertenezca al árbol de Jorge se calcula multiplicando la fiabilidad de cada eslabón:

$$P(\text{ancestro} \rightarrow \text{Jorge}) \approx \prod_{i=1}^{n} P(\text{eslabón}_i)$$

**Aplicación actual a la rama Montoya de Tariego de Cerrato *(una sepultura compartida es indicio fuerte, pero NO sustituye a una partida de filiación)*:**
1. `Francisco Montoya de Andrés` → `Julio Montoya Fernández` (`85%`) y `Francisca de Andrés Herranz` (`95%`): nombres confirmados por la familia + ambos apellidos en sepultura `054 A / 148`, pero aún sin partida literal de nacimiento de Francisco.
2. `Julio Montoya Fernández` → `Nicolás Montoya Gutiérrez` y `Agustina Fernández Concejo`: **`70%`** (Nicolás consta con ambos apellidos en la misma sepultura `054 A / 148`, pero falta el bautismo de Julio en el Libro 7, ID `2412`, para probar la filiación).
3. `Nicolás Montoya Gutiérrez` → `Tiburcio Montoya Marcos` y `María/Cesárea Gutiérrez Martín`: **`50%`** ($0.70 \times 0.70 \approx 49\%$; pendiente bautismo de Julio y resolver la discrepancia Cesárea/María en 1843/1845).

Resultado unificado respecto a [[Jorge_Francisco_de_Benito_Montoya]]:
- **Francisca de Andrés Herranz:** **`95%`**
- **Julio Montoya Fernández:** **`85%`**
- **Nicolás Montoya Gutiérrez y Agustina Fernández Concejo:** **`70%`**
- **Tiburcio Montoya Marcos y María/Cesárea Gutiérrez Martín:** **`50%`**

> [!NOTE] Regla de actualización
> En cuanto se obtenga el **certificado literal de nacimiento o defunción de Francisco Montoya de Andrés** confirmando el nombre de sus padres y su lugar de nacimiento, estos porcentajes deberán recalcularse de inmediato (subiendo al 95–100% si se confirma el enlace, o bajando a < 5% si se descarta).

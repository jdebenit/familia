# Carpeta de Fotos Verificadas (`Adjuntos/Fotos/`)

Para que una fotografía aparezca automáticamente en el **árbol interactivo** y en la **ficha de la persona**:

1. Guarda la imagen aquí con el **mismo nombre que la ficha** de la persona (por ejemplo: `Francisco_Montoya_de_Andres.jpg` o `Leopoldo_Benito_Sanchez.png`), **o**
2. Indica en el encabezado YAML de su ficha:
   ```yaml
   foto: Adjuntos/Fotos/Nombre_Archivo.jpg
   foto_verificada: true
   foto_fuente: "Álbum familiar / archivo"
   ```

> **Criterio de rigor:** Solo se muestran en el árbol fotos **verificadas** (`foto_verificada: true` o depositadas expresamente en `Adjuntos/Fotos/` por la familia). No se vinculan fotos no verificadas de homónimos.

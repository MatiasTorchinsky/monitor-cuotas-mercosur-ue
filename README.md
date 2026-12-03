# Monitor Interactivo de Uso de Cuotas MERCOSUR–UE

Aplicación web estática de acceso libre para visualizar la utilización de las cuotas arancelarias (TRQ) del acuerdo MERCOSUR–UE a partir de `Uso de cuotas/results/data_agg.xlsx`.

## Contenido de la carpeta

- `index.html`, `styles.css`, `app.js`: interfaz interactiva (gráficos con Apache ECharts).
- `data/cuotas.json` y `data/cuotas.js`: datos procesados listos para web y apertura local.
- `actualizar_datos.ps1`: script de Windows PowerShell (sin dependencias externas) para regenerar los datos cuando se actualiza `data_agg.xlsx`.

## Cómo actualizar los datos

Cada vez que actualices `Uso de cuotas/results/data_agg.xlsx`, ejecutá desde PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\actualizar_datos.ps1
```

Esto regenera automáticamente `data/cuotas.json` y `data/cuotas.js`. Luego solo hay que subir los cambios a GitHub.

## Cómo publicar gratis en GitHub Pages

1. Creá un repositorio **público** en GitHub (por ejemplo, `monitor-cuotas-mercosur-ue`).
2. Subí todo el contenido de esta carpeta `monitor-cuotas/` a la rama `main` del repositorio:
   ```powershell
   cd monitor-cuotas
   git init
   git add .
   git commit -m "Versión inicial del monitor de cuotas MERCOSUR-UE"
   git branch -M main
   git remote add origin https://github.com/<tu-usuario>/monitor-cuotas-mercosur-ue.git
   git push -u origin main
   ```
3. En GitHub, entrá a **Settings → Pages**.
4. En **Build and deployment → Source**, seleccioná **Deploy from a branch**, elegí la rama **`main`** y carpeta **`/ (root)`**, y hacé clic en **Save**.
5. En ~1 minuto el monitor quedará publicado de libre acceso en:
   `https://<tu-usuario>.github.io/monitor-cuotas-mercosur-ue/`

## Vista previa local

Podés abrir `index.html` directamente haciendo doble clic en el archivo desde el Explorador de Windows.

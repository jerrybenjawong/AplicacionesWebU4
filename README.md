# Catálogo web: Vue, Express y MongoDB Atlas

SPA/PWA de catálogo tecnológico en Vue 3 y Vite, con API Express en Railway y persistencia en MongoDB Atlas. La interfaz conserva el contrato `products`, `total`, `skip` y `limit`. Las lecturas son públicas; las escrituras CRUD exigen una clave administrativa enviada como `Authorization: Bearer ...`.

## Requisitos y desarrollo local

Requiere Node.js 20 o posterior y npm. Para ejecutar la API completa, configura una instancia MongoDB local o una base Atlas de desarrollo. Desde la raíz:

```bash
npm ci
npm ci --prefix backend
cp backend/.env.example backend/.env
```

Configura `MONGODB_URI`, `MONGODB_DB=catalogo` y una `ADMIN_API_KEY` aleatoria en `backend/.env`. Para el front-end crea `.env.local` con `VITE_API_URL=http://localhost:3000/api`. En terminales separadas, desde la raíz:

```bash
npm run dev --prefix backend
npm run dev
```

En desarrollo la API permite `localhost:5173`; en producción compara exactamente los orígenes HTTPS configurados. Las variables `VITE_*` son públicas y nunca deben contener credenciales.

## Esquema, índices y rol mínimo de Atlas

`db/schema.js` crea idempotentemente `catalogo.products`, aplica validación de documentos e índices para SKU, categoría/orden, precio, valoración y búsqueda de texto. `db/seed.js` inserta ocho productos de demostración sin duplicar SKU. Con una URI administrativa de Atlas cargada como `MIGRATION_MONGODB_URI`, ejecuta desde la raíz:

```bash
mongosh "$MIGRATION_MONGODB_URI" --file db/schema.js
mongosh "$MIGRATION_MONGODB_URI" --file db/least_privilege.js
mongosh "$MIGRATION_MONGODB_URI" --file db/seed.js
```

El script crea/actualiza el rol personalizado `catalogAppRole`, limitado a `find`, `insert`, `update` y `remove` en `catalogo.products`. En Atlas → Database Access crea el usuario `catalog_app`, asígnale solo ese rol y genera su contraseña en Atlas. La conexión de ejecución de Railway debe usar ese usuario. Conserva las credenciales administrativas fuera de la API para gestionar esquema y respaldos. En Atlas → Network Access limita las IP de entrada al egress estático de Railway o a la conectividad privada disponible; evita abrir el clúster a todas las IP. MongoDB Atlas usa TLS en la conexión SRV y el cliente valida certificados.

## Rutas principales

| Método y ruta | Uso |
| --- | --- |
| `GET /health` | Consulta un documento de `products`; devuelve 503 si falla Atlas. |
| `GET /api/products?limit=12&skip=0` | Catálogo paginado. |
| `GET /api/products/search?q=...` | Búsqueda indexada de texto. |
| `GET /api/products/category/:category` | Filtro de categoría. |
| `GET /api/products/:id` | Ficha de producto. |
| `POST`, `PATCH`, `DELETE /api/products[/:id]` | CRUD, requiere clave administrativa. |

Los logs JSON incluyen método, ruta, estado, duración y fecha; omiten cuerpos, query string, cookies, autorización y mensajes del driver. Express usa Helmet y compresión. El cliente MongoDB mantiene un pool máximo de diez conexiones.

## Pruebas, build y rendimiento

```bash
npm run verify
bash -n scripts/backup_db.sh
node --check backend/src/app.js
```

`npm run verify` ejecuta pruebas HTTP de integración del servidor (health, lectura, búsqueda, categoría, CRUD, CORS y logs) con una colección en memoria y compila el front-end. La CI repite instalación, pruebas y build en cada push/PR sin secretos.

Después del despliegue, mide API y front-end:

```bash
BACKEND_URL=https://jerrytest-production.up.railway.app FRONTEND_URL=https://frontendjerrywebu4.netlify.app node scripts/perf_test.mjs
```

El script informa latencia promedio/p95, solicitudes por segundo y bytes de respuesta de `/health` y `/api/products`; con `FRONTEND_URL` mide también los bytes y el tiempo de HTML y assets. Registra resultados observados antes y después de las mejoras.

## Despliegue

**Aplicación publicada:** [https://frontendjerrywebu4.netlify.app/](https://frontendjerrywebu4.netlify.app/)

**API y estado:** [https://jerrytest-production.up.railway.app/health](https://jerrytest-production.up.railway.app/health)

**Netlify:** conecta el repositorio, compila con `npm run build` y publica `dist` según `netlify.toml`. Configura `VITE_API_URL=https://jerrytest-production.up.railway.app/api` antes del build. La configuración incluye fallback SPA, caché de assets versionados y cabeceras de seguridad.

**Railway:** el servicio está publicado en `https://jerrytest-production.up.railway.app`. Crea el servicio de aplicación desde el repositorio y conecta un clúster MongoDB Atlas externo. `railway.json` instala `backend/`, arranca Express en `0.0.0.0:$PORT` y comprueba `/health`. Define `NODE_ENV=production`, `MONGODB_URI` del usuario `catalog_app`, `MONGODB_DB=catalogo`, `CORS_ORIGIN=https://frontendjerrywebu4.netlify.app` y `ADMIN_API_KEY`. Atlas administra los usuarios y roles de la base.

## Respaldo y rollback

Utiliza una URI administrativa Atlas para `mongodump` y `mongorestore`; el rol de ejecución no tiene permisos de gestión de colecciones:

```bash
MONGODB_URI="$MIGRATION_MONGODB_URI" scripts/backup_db.sh backup
MONGODB_URI="$MIGRATION_MONGODB_URI" scripts/backup_db.sh restore backups/catalogo-products-AAAAMMDDTHHMMSSZ.archive.gz
```

Guarda los archivos fuera del repositorio y prueba la restauración. El rollback del front-end se realiza publicando el deploy anterior en Netlify → Deploys. En Railway selecciona Rollback para volver al deployment anterior. Para un cambio incompatible, revierte el commit con `git revert` y vuelve a desplegar. Si se dañaron documentos, detén escrituras y restaura el archivo verificado con credenciales administrativas.


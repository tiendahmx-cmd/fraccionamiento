# Fraccionamiento - Gestor Documental TODO

## Fase 1: Base de Datos y Backend
- [x] Actualizar schema.ts con tablas: users (con passwordHash, isActive), folders, files, permissions, announcements
- [x] Generar y aplicar migración SQL
- [x] Actualizar server/db.ts con helpers para usuarios, archivos, carpetas, permisos, avisos
- [x] Router de autenticación local (login email/contraseña, logout, me)
- [x] Router de archivos (CRUD carpetas, subir/ver/eliminar archivos, presigned URLs)
- [x] Router de avisos (CRUD avisos, solo admin puede crear/editar/eliminar)
- [x] Router de administración de usuarios (crear, editar, activar/desactivar, cambiar rol)
- [x] Router de permisos (asignar/revocar acceso por carpeta y archivo)

## Fase 2: Frontend - Auth y Layout
- [x] Instalar dependencias: bcryptjs, pdfjs-dist, xlsx, mammoth
- [x] Página de Login con formulario email/contraseña
- [x] DashboardLayout con sidebar diferenciado por rol (admin vs usuario)
- [x] Protección de rutas por autenticación y rol
- [x] Dashboard principal con accesos rápidos y avisos recientes

## Fase 3: Frontend - Gestor de Archivos
- [x] Página FileManager: árbol de carpetas + lista de archivos
- [x] Subida de archivos (PDF, Excel, Word) - solo admin
- [x] Crear/eliminar carpetas - solo admin
- [x] Visor de PDF integrado (PDF.js)
- [x] Visor de Excel integrado (SheetJS/xlsx)
- [x] Visor de Word integrado (Mammoth.js)
- [x] Bloquear descarga para usuarios normales (sin botón, sin URL directa)

## Fase 4: Frontend - Avisos y Administración
- [x] Panel de Avisos: lista de avisos, avisos fijados destacados
- [x] Formulario crear/editar aviso (solo admin)
- [x] Panel Admin Usuarios: tabla, crear usuario, editar, activar/desactivar
- [x] Panel Admin Permisos: asignar acceso por carpeta/archivo a usuarios
- [x] Navegación condicional por rol

## Fase 5: Pruebas y Entrega
- [x] Tests vitest para auth y routers principales (11 tests pasando)
- [x] Verificación visual de todas las rutas
- [x] Checkpoint final


## Fase 6: Mejoras de Seguridad y Nuevas Funcionalidades

### Punto 1: Herencia de permisos en subcarpetas
- [x] Actualizar lógica de permisos: usuarios con acceso a carpeta padre heredan acceso a subcarpetas
- [x] Actualizar getSubfolders para aplicar herencia
- [x] Actualizar getFilesByFolder para aplicar herencia
- [ ] Tests para herencia de permisos

### Punto 2: Nuevo rol "moderator"
- [x] Agregar enum "moderator" a la tabla users
- [x] Crear adminProcedure para super admin (role === 'admin')
- [x] Crear moderatorProcedure para moderator (role === 'admin' || role === 'moderator')
- [x] Moderator puede: subir archivos, eliminar archivos, editar nombres de carpetas, crear/editar/eliminar avisos
- [x] Moderator NO puede: crear carpetas, eliminar carpetas, crear/editar/eliminar usuarios, cambiar permisos
- [ ] Actualizar DashboardLayout para mostrar menú moderador
- [ ] Actualizar AdminUsers para permitir cambiar rol a moderator

### Punto 4: Proteger visores contra descarga/copia
- [x] Desactivar click derecho en DocumentViewer (PDF, Excel, Word)
- [x] Agregar user-select: none en visores
- [x] Agregar Content-Security-Policy headers en fileProxy
- [x] Deshabilitar copiar/pegar en visores
- [ ] Tests para verificar protecciones

### Punto 5: Adjuntos en avisos
- [x] Agregar campo attachmentId a tabla announcements
- [x] Crear tabla announcement_attachments (id, announcementId, fileId, uploadedBy, createdAt)
- [x] Actualizar router de avisos para soportar adjuntos
- [ ] Actualizar UI de avisos para mostrar/descargar adjuntos (solo para admin/moderator)
- [ ] Actualizar formulario de crear/editar avisos para adjuntar archivos

### Punto 6: Configuración del sistema (nombre, logo, favicon)
- [x] Crear tabla system_config (id, name, logo, favicon, updatedBy, updatedAt)
- [x] Crear router system.getConfig (público) y system.updateConfig (solo super admin)
- [ ] Crear panel Settings solo para super admin
- [x] Actualizar DashboardLayout para usar nombre/logo del sistema
- [ ] Actualizar Login para usar nombre/logo del sistema
- [ ] Actualizar favicon dinámicamente



## Fase 7: Sistema de Cuotas del Fraccionamiento con Stripe

### Backend
- [x] Agregar tabla `fees` (id, userId, amount, dueDate, status, stripePaymentIntentId, createdAt, paidAt)
- [x] Agregar tabla `fee_history` (id, feeId, action, previousStatus, newStatus, changedBy, createdAt)
- [x] Crear helpers en db.ts para CRUD de cuotas
- [x] Crear router de cuotas: listar cuotas del usuario, listar todas (admin), crear cuota (admin), actualizar estado
- [x] Integrar Stripe: crear payment intent, webhook para confirmación de pago
- [ ] Endpoint para confirmar pago (webhook de Stripe)

### Frontend
- [x] Crear página "Mis Cuotas" para usuarios: mostrar cuotas pendientes, pagadas, vencidas
- [ ] Crear formulario de pago con Stripe (Elements o Checkout)
- [x] Mostrar historial de pagos
- [x] Panel de administración de cuotas: crear cuota, ver estado de pagos, generar reportes
- [ ] Notificaciones cuando una cuota vence o se paga
- [ ] Dashboard: mostrar resumen de cuotas pendientes

### Seguridad
- [x] Validar que solo el usuario o admin pueda ver sus cuotas
- [ ] Webhook de Stripe verificado con firma
- [x] No exponer Stripe API key en frontend

# Endurecimiento crítico: registro público, roles y tenant

Fecha: 2026-12-22. Rama: `forja/impacta-seguridad-critica`.

## 1. Registro público cerrado por defecto

- `POST /auth/register` y `POST /auth/oauth/register` quedan **deshabilitados por defecto** (`403 PUBLIC_REGISTRATION_DISABLED`).
- Solo se habilitan si el operador define explícitamente `ALLOW_PUBLIC_REGISTRATION=true`.
- Aun habilitado, el registro público **solo crea usuarios con rol `MEMBER`**. El rol se fija en el servidor; el DTO no declara `role` y el `ValidationPipe` global rechaza campos no declarados (`forbidNonWhitelisted: true`), por lo que nunca puede crear `ADMIN` ni `SUPERADMIN`.
- Decisión: al no existir aún un flujo de invitaciones, se prioriza cerrar el alta pública por defecto. Cuando se habilite, el alta crea únicamente cuentas `MEMBER`; las cuentas `ADMIN` se crean desde `POST /users` por un rol autorizado.

## 2. Jerarquía explícita de roles

Definida en `backend/src/common/auth/roles.ts`:

```
SUPERADMIN (4) > ADMIN (3) > OPERATOR (2) > MEMBER (1) > VIEWER (0)
```

- `POST /users` y `PATCH /users/:id` requieren `SUPERADMIN` o `ADMIN`.
- `SUPERADMIN` puede asignar cualquier rol válido del catálogo.
- `ADMIN` solo puede asignar roles estrictamente inferiores a `ADMIN` (`OPERATOR`, `MEMBER`, `VIEWER`). **Nunca puede crear ni asignar `ADMIN` ni `SUPERADMIN`**, ni gestionar usuarios de rango igual o superior (`ADMIN`/`SUPERADMIN`).
- Los DTO de usuario usan `class-validator` (`CreateUserDto`, `UpdateUserDto`) y el `ValidationPipe` global aplica `whitelist: true` y `forbidNonWhitelisted: true`.
- `PATCH /users/:id` valida que el objetivo pertenezca a la organización del token y aplica las mismas reglas de jerarquía al cambio de rol.

## 3. Aislamiento por tenant

- La organización efectiva de toda petición autenticada se toma **exclusivamente del JWT** (`user.orgId`, emitido en login/refresh desde la pertenencia del usuario).
- `JwtStrategy` recarga el usuario desde la base en cada request y usa su rol, estado (`isActive`) y organización vigentes; un token previo de un usuario degradado o desactivado ya no conserva privilegios.
- Las cabeceras `x-tenant-id` y `x-organization-id` **no seleccionan tenant**. Si apuntan a una organización distinta de la del token, se rechaza la petición con `403` **para cualquier rol, incluido `SUPERADMIN`**; si llegan ambas, **las dos** deben coincidir con la organización del token.
- `RolesGuard`, `TenantContextInterceptor`, `TenantMiddleware` y la extensión multi-tenant de Prisma usan la organización del usuario autenticado.
- Excepciones globales explícitas y documentadas para `SUPERADMIN`: `GET /organizations` (listado de organizaciones) y `GET /organizations/:id` (lectura de una organización con verificación explícita en `OrganizationsController`). No habilitan acceso a datos de otras organizaciones mediante cabeceras ni a través de los endpoints multi-tenant.

## 4. Otros DTO revisados

Se reemplazaron cuerpos `any`/inline por DTO validados en `members` (crear/actualizar), `species` (actualizar) y `donations/callback`.

## 5. Pendientes

- Ajustar el frontend de usuarios (fuera de esta rama) para no ofrecer `ADMIN`/`SUPERADMIN` a un `ADMIN`; el backend ya responde `403`.
- Ejecutar nuevamente los ataques de Argos contra la rama/PR antes de fusionar.
- No desplegar ni fusionar desde esta rama.

// =====================================================================
// PetMatch Backend · Tipos de Base de Datos sincronizados con SRS v1.1
// Migraciones Supabase: 001 a 011
// =====================================================================

// ---------- Roles y Cuentas (RF-01..07, RN-03) ----------
export type RolUsuario = "super_admin" | "admin_refugio" | "representante" | "adoptante";
export type UserRole = RolUsuario; // Alias para compatibilidad

export type EstadoRefugio =
  | "correo_por_confirmar"
  | "pendiente_verificacion"
  | "informacion_adicional_requerida"
  | "activo"
  | "rechazado"
  | "suspendido";

export type EstadoStripe = "sin_vincular" | "en_proceso" | "vinculada";

export type TipoDocumentoRefugio =
  | "identificacion"
  | "comprobante_domicilio"
  | "constancia_existencia"
  | "foto";

// ---------- Mascotas y Compatibilidad (RF-20..31, RN-04, RN-05) ----------
export type EspecieMascota = "perro" | "gato" | "otra";
export type TamanoMascota = "pequeno" | "mediano" | "grande";
export type SexoMascota = "macho" | "hembra";
export type NivelActividad = "bajo" | "medio" | "alto";
export type RangoEdad = "cachorro" | "joven" | "adulto" | "senior";
export type EstadoMascota = "disponible" | "en_proceso_adopcion" | "adoptada";

export type EspacioVivienda = "reducido" | "medio" | "amplio";
export type NivelExperiencia = "ninguna" | "basica" | "amplia";
export type NivelCompromiso = "bajo" | "medio" | "alto";
export type TipoVivienda = "casa" | "departamento" | "cuarto" | "otro";

// ---------- Solicitudes y Entrevistas (RF-32..40, RF-62..70, RN-06, RN-19..23) ----------
export type EstadoSolicitud =
  | "pendiente"
  | "entrevista_programada"
  | "entrevista_realizada"
  | "aprobada"
  | "rechazada"
  | "cancelada";

export type TipoEntrevista = "adopcion" | "hito";
export type EstadoEntrevista = "programada" | "confirmada" | "realizada" | "no_asistio" | "cancelada";
export type ValoracionEntrevista = "favorable" | "no_favorable";

// ---------- Hitos de Seguimiento (RF-41..46, RN-12) ----------
export type EstadoHito =
  | "pendiente"
  | "disponible"
  | "completado"
  | "vencido"
  | "completado_con_retraso";

export type NivelHito = "excelente" | "buena" | "regular" | "mala";

// ---------- Donaciones y Stripe (RF-47..56, RN-07, RN-09, RN-13, RN-14) ----------
export type TipoDonacion = "unica" | "mensual" | "post_adopcion";
export type EstadoDonacion = "pendiente" | "exitosa" | "fallida";
export type EstadoApadrinamiento = "pendiente" | "activo" | "cancelado";

// ---------- Notificaciones (RF-57..60, RF-63..65) ----------
export type CanalNotificacion = "panel" | "push" | "correo";

export type TipoNotificacion =
  | "nueva_solicitud_refugio"
  | "solicitud_refugio_resuelta"
  | "nueva_solicitud_adopcion"
  | "solicitud_adopcion_resuelta"
  | "contrato_disponible"
  | "recordatorio_hito"
  | "hito_vencido"
  | "donacion_recibida"
  | "donacion_confirmada"
  | "apadrinamiento_cancelado"
  | "entrevista_agendada"
  | "entrevista_recordatorio"
  | "entrevista_cancelada"
  | "entrevista_confirmada"
  | "entrevista_cambio_solicitado"
  | "entrevista_sin_resultado";

// ---------- Bitacora y Auditoria (RF-61, RNF-31) ----------
export type EntidadBitacora =
  | "refugio"
  | "mascota"
  | "solicitud_adopcion"
  | "hito"
  | "donacion"
  | "entrevista"
  | "bloqueo"
  | "perfil_adoptante";

// ---------- Tareas Programadas (RNF-24) ----------
export interface ScheduledTaskStats {
  hitos_disponibles: number;
  recordatorios_hito: number;
  hitos_vencidos: number;
  donaciones_expiradas: number;
  entrevistas_alerta_sin_res: number;
}

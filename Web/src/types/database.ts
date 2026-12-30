// =====================================================================
// PetMatch Web · Tipos de Base de Datos sincronizados con SRS v1.1
// Migraciones Supabase: 001 a 011
// =====================================================================

export type RolUsuario = "super_admin" | "admin_refugio" | "representante" | "adoptante";
export type RolPanelWeb = Exclude<RolUsuario, "adoptante">;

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

export type EstadoHito =
  | "pendiente"
  | "disponible"
  | "completado"
  | "vencido"
  | "completado_con_retraso";

export type NivelHito = "excelente" | "buena" | "regular" | "mala";

export type TipoDonacion = "unica" | "mensual" | "post_adopcion";
export type EstadoDonacion = "pendiente" | "exitosa" | "fallida";
export type EstadoApadrinamiento = "pendiente" | "activo" | "cancelado";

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

export interface NotificacionPanelRow {
  id: string;
  usuario_id: string;
  canal: CanalNotificacion;
  tipo: TipoNotificacion;
  titulo: string;
  cuerpo: string;
  datos: Record<string, unknown>;
  leida_en: string | null;
  creado_en: string;
}

export type EntidadBitacora =
  | "refugio"
  | "mascota"
  | "solicitud_adopcion"
  | "hito"
  | "donacion"
  | "entrevista"
  | "bloqueo"
  | "perfil_adoptante";

export interface PerfilUsuario {
  id: string;
  nombre: string;
  rol: RolUsuario;
  stripe_customer_id?: string | null;
  creado_en?: string;
  actualizado_en?: string;
}

export interface RefugioAsociado {
  id: string;
  nombre: string;
  estado: EstadoRefugio;
  motivo_estado: string | null;
  stripe_estado: EstadoStripe;
  correo?: string;
  ciudad?: string;
}

export type TipoEntrega = 'domicilio' | 'recogida_tienda';

export interface ReglasEnvio {
  compra_minima_general?: number;
  compra_minima_domicilio: number;
  compra_minima_recogida: number;
  costo_envio: number;
  tienda: {
    nombre: string;
    direccion: string;
    ciudad: string;
    departamento: string;
    horario: string;
  };
}

export interface PedidoDetalle {
  id: number;
  producto_id: number;
  variante_id: number | null;
  nombre_producto: string;
  imagen_url: string | null;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface Pedido {
  id: number;
  codigo_pedido: string;
  fecha: string;
  total: number;
  subtotal: number;
  iva: number;
  costo_envio: number;
  estado: EstadoPedido;
  direccion_envio: string;
  ciudad: string | null;
  departamento: string | null;
  telefono_contacto: string | null;
  metodo_pago: string;
  tipo_entrega?: TipoEntrega;
  notas: string | null;
  fecha_actualizacion: string;
  wompi_referencia?: string;
  wompi_transaction_id?: string | null;
  wompi_pagado_at?: string | null;
  guia_numero?: string | null;
  transportadora?: string | null;
  fecha_envio?: string | null;
  fecha_entrega?: string | null;
  evidencia_envio_url?: string | null;
  evidencia_entrega_url?: string | null;
  factura_electronica_url?: string | null;
  detalles: PedidoDetalle[];
  total_items: number;
  // Admin / Cliente fields
  cliente_nombre?: string;
  cliente_correo?: string;
  cliente_tipo_documento?: string | null;
  cliente_numero_documento?: string | null;
}

export interface CrearDraftRequest {
  items: {
    producto_id: number;
    variante_id?: number;
    cantidad: number;
  }[];
  tipo_entrega?: TipoEntrega;
  direccion_envio?: string;
  ciudad?: string;
  departamento?: string;
  telefono_contacto?: string;
  metodo_pago?: string;
  notas?: string;
}

export interface CrearDraftResponse {
  mensaje: string;
  pedido_id: number;
  codigo_pedido: string;
  wompi_referencia: string;
  tipo_entrega?: TipoEntrega;
  subtotal: number;
  iva: number;
  costo_envio: number;
  total: number;
}

/** @deprecated Usar CrearDraftRequest */
export type CrearPedidoRequest = CrearDraftRequest;
/** @deprecated Usar CrearDraftResponse */
export type CrearPedidoResponse = CrearDraftResponse;

export interface MisPedidosResponse {
  pedidos: Pedido[];
  total_pedidos: number;
}

export interface AdminPedidosResponse {
  pedidos: Pedido[];
  estadisticas: {
    total_pedidos: number;
    ingresos_totales: number;
    pedidos_activos: number;
    pedidos_entregados: number;
    pedidos_cancelados: number;
  };
}

export interface WompiDatosPago {
  public_key: string;
  referencia: string;
  monto_centavos: number;
  moneda: string;
  firma: string;
  firma_integridad?: string;
  redirect_url: string;
  checkout_url?: string;
  pedido_id: number;
  codigo_pedido?: string;
  customer_data?: {
    email?: string;
    full_name?: string;
    phone_number?: string;
    phone_number_prefix?: string;
  };
}

export interface VerificarEstadoResponse {
  estado: string;
  codigo_pedido: string;
  wompi_referencia?: string;
  wompi_transaction_id?: string | null;
  total: number;
  wompi_pagado_at: string | null;
}

/** Estados del ciclo de vida del flujo de checkout en el frontend */
export type CartStatus = 'IDLE' | 'VALIDATING' | 'READY' | 'PAYING' | 'SUCCESS' | 'ERROR';

export type EstadoPedido =
  | 'draft'
  | 'pendiente_pago'
  | 'pagado'
  | 'pendiente'
  | 'confirmado'
  | 'en_preparacion'
  | 'en_camino'
  | 'entregado'
  | 'cancelado';

export const ESTADOS_PEDIDO: { key: EstadoPedido; label: string; icon: string; color: string }[] = [
  { key: 'pendiente_pago',  label: 'Validando pago',  icon: 'fa-solid fa-clock', color: '#f59e0b' },
  { key: 'pagado',          label: 'Pago Confirmado', icon: 'fa-solid fa-circle-check', color: '#10b981' },
  { key: 'pendiente',       label: 'Pendiente',       icon: 'fa-solid fa-clock', color: '#f59e0b' },
  { key: 'confirmado',      label: 'Confirmado',      icon: 'fa-solid fa-circle-check', color: '#18181b' },
  { key: 'en_preparacion',  label: 'En Preparación',  icon: 'fa-solid fa-box', color: '#8b5cf6' },
  { key: 'en_camino',       label: 'En Camino',       icon: 'fa-solid fa-truck-fast', color: '#06b6d4' },
  { key: 'entregado',       label: 'Entregado',       icon: 'fa-solid fa-circle-check', color: '#10b981' },
  { key: 'cancelado',       label: 'Cancelado',       icon: 'fa-solid fa-circle-xmark', color: '#ef4444' },
];

CREATE TABLE IF NOT EXISTS detalle_ordenes (
    id_detalle SERIAL PRIMARY KEY,
    id_orden VARCHAR(20) REFERENCES ordenes(id_orden) ON DELETE CASCADE,
    tipo_servicio VARCHAR(30) NOT NULL,
    descripcion VARCHAR(120) NOT NULL,
    cantidad NUMERIC(10,2) NOT NULL,
    precio_unitario NUMERIC(10,2) NOT NULL,
    subtotal NUMERIC(10,2) NOT NULL
);

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE;

INSERT INTO usuarios (nombres, username, password, rol, turno, activo)
VALUES ('Andres Luna', 'admin', '123456', 'Administrador', 'Full', TRUE)
ON CONFLICT (username) DO NOTHING;


CREATE TABLE IF NOT EXISTS tarifas (
    clave VARCHAR(50) PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    precio NUMERIC(10,2) NOT NULL
);

INSERT INTO tarifas (clave, nombre, precio) VALUES
('lavado_estandar', 'Lavado y Secado Estándar', 5.00),
('solo_lavado', 'Solo Lavado', 3.50),
('ropa_cama', 'Ropa de Cama Pesada', 8.00),
('terno', 'Prendas / Ternos', 15.00),
('planchado', 'Solo Planchado', 3.00),
('bolsa', 'Bolsa Protectora Plástica', 1.50)
ON CONFLICT (clave) DO NOTHING;

-- Tabla de movimientos de caja (ingresos por ventas/cobros y egresos/gastos)
CREATE TABLE IF NOT EXISTS movimientos_caja (
    id_movimiento SERIAL PRIMARY KEY,
    id_orden VARCHAR(20) REFERENCES ordenes(id_orden) ON DELETE SET NULL,
    id_usuario INT REFERENCES usuarios(id_usuario),
    tipo VARCHAR(15) NOT NULL, -- 'INGRESO' o 'EGRESO'
    metodo_pago VARCHAR(30) DEFAULT 'Efectivo',
    concepto VARCHAR(150) NOT NULL,
    monto NUMERIC(10,2) NOT NULL,
    fecha_movimiento TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de cierres de turno
CREATE TABLE IF NOT EXISTS cierres_caja (
    id_cierre SERIAL PRIMARY KEY,
    id_usuario INT REFERENCES usuarios(id_usuario),
    fecha_cierre TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total_ingresos NUMERIC(10,2) NOT NULL,
    total_egresos NUMERIC(10,2) NOT NULL,
    efectivo_sistema NUMERIC(10,2) NOT NULL,
    efectivo_contado NUMERIC(10,2) NOT NULL,
    diferencia NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS turnos_caja (
    id_turno SERIAL PRIMARY KEY,
    id_usuario INT REFERENCES usuarios(id_usuario) NOT NULL,
    fecha_apertura TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    monto_apertura NUMERIC(10,2) NOT NULL,
    estado VARCHAR(20) DEFAULT 'ABIERTO', -- 'ABIERTO' o 'CERRADO'
    fecha_cierre TIMESTAMP,
    total_ingresos NUMERIC(10,2),
    total_egresos NUMERIC(10,2),
    efectivo_sistema NUMERIC(10,2),
    efectivo_contado NUMERIC(10,2),
    diferencia NUMERIC(10,2)
);
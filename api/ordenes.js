const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// GET: Buscar cliente registrado por número de documento
router.get("/clientes/buscar/:doc", async (req, res) => {
  try {
    const doc = req.params.doc.trim();
    const result = await pool.query(
      `SELECT id_cliente, tipo_documento, numero_documento, nombres, celular
       FROM clientes
       WHERE numero_documento = $1
       LIMIT 1`,
      [doc],
    );

    if (result.rows.length > 0) {
      res.json({ encontrado: true, cliente: result.rows[0] });
    } else {
      res.json({ encontrado: false, mensaje: "Cliente no registrado" });
    }
  } catch (err) {
    console.error("Error al buscar cliente:", err);
    res.status(500).json({ encontrado: false, error: err.message });
  }
});

// POST: Crear nueva orden con cliente real, múltiples servicios y registro en caja
router.post("/nueva-orden", async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      cliente,
      servicios,
      prioridad,
      total,
      saldo,
      observaciones,
      metodo_pago,
      id_usuario,
    } = req.body;

    if (!Array.isArray(servicios) || servicios.length === 0) {
      return res
        .status(400)
        .json({ exito: false, error: "Debe incluir al menos un servicio." });
    }

    await client.query("BEGIN");

    let idCliente = 1;
    const tipoDoc = cliente?.tipo_documento?.trim() || "DNI";
    const numDoc = cliente?.numero_documento?.trim() || "";
    const nombres = cliente?.nombres?.trim() || "";
    const celular = cliente?.celular?.trim() || null;

    if (numDoc) {
      const existente = await client.query(
        "SELECT id_cliente FROM clientes WHERE numero_documento = $1 LIMIT 1",
        [numDoc],
      );

      if (existente.rows.length > 0) {
        idCliente = existente.rows[0].id_cliente;
        if (nombres) {
          await client.query(
            `UPDATE clientes
             SET tipo_documento = $1, nombres = $2, celular = COALESCE($3, celular)
             WHERE id_cliente = $4`,
            [tipoDoc, nombres, celular, idCliente],
          );
        }
      } else {
        const nuevoCliente = await client.query(
          `INSERT INTO clientes (tipo_documento, numero_documento, nombres, celular)
           VALUES ($1, $2, $3, $4)
           RETURNING id_cliente`,
          [tipoDoc, numDoc, nombres || "Cliente Nuevo", celular],
        );
        idCliente = nuevoCliente.rows[0].id_cliente;
      }
    } else if (nombres) {
      const nuevoSinDoc = await client.query(
        `INSERT INTO clientes (tipo_documento, numero_documento, nombres, celular)
         VALUES ($1, NULL, $2, $3)
         RETURNING id_cliente`,
        [tipoDoc, nombres, celular],
      );
      idCliente = nuevoSinDoc.rows[0].id_cliente;
    }

    const idOrden = "TK-" + (Math.floor(Math.random() * 9000) + 1000);
    const usuarioId = id_usuario || 1;

    await client.query(
      `INSERT INTO ordenes (id_orden, id_cliente, id_usuario, prioridad, estado_kanban, observaciones, total, saldo)
       VALUES ($1, $2, $3, $4, 'Recibido', $5, $6, $7)`,
      [
        idOrden,
        idCliente,
        usuarioId,
        prioridad,
        observaciones || null,
        total,
        saldo,
      ],
    );

    for (const item of servicios) {
      await client.query(
        `INSERT INTO detalle_ordenes (id_orden, tipo_servicio, descripcion, cantidad, precio_unitario, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          idOrden,
          item.tipo,
          item.descripcion,
          item.cantidad,
          item.precio_unitario,
          item.subtotal,
        ],
      );
    }

    const montoPagado = +(Number(total) - Number(saldo)).toFixed(2);
    if (montoPagado > 0) {
      await client.query(
        `INSERT INTO movimientos_caja (id_orden, id_usuario, tipo, metodo_pago, concepto, monto)
         VALUES ($1, $2, 'INGRESO', $3, $4, $5)`,
        [
          idOrden,
          usuarioId,
          metodo_pago || "Efectivo",
          `Pago inicial Ticket #${idOrden}`,
          montoPagado,
        ],
      );
    }

    await client.query("COMMIT");
    res.json({
      exito: true,
      ticket: idOrden,
      mensaje: "Ticket registrado en Neon",
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al insertar orden:", err);
    res.status(500).json({ exito: false, error: err.message });
  } finally {
    client.release();
  }
});

// GET: Listar todas las órdenes activas para el Kanban (incluye DNI)
router.get("/ordenes", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.*,
              COALESCE(c.nombres, 'Cliente de Mostrador') AS cliente,
              COALESCE(c.tipo_documento, 'DNI') AS tipo_documento,
              COALESCE(c.numero_documento, '') AS documento
       FROM ordenes o
       LEFT JOIN clientes c ON o.id_cliente = c.id_cliente
       WHERE o.estado_kanban <> 'Anulado'
       ORDER BY o.fecha_recepcion DESC`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error al obtener órdenes:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT: Actualizar estado Kanban
router.put("/ordenes/:id/estado", async (req, res) => {
  try {
    const { id } = req.params;
    const { nuevo_estado } = req.body;

    await pool.query(
      "UPDATE ordenes SET estado_kanban = $1 WHERE id_orden = $2",
      [nuevo_estado, id],
    );

    res.json({ exito: true, mensaje: "Estado actualizado en BD" });
  } catch (err) {
    console.error("Error al actualizar estado:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET: Buscar ticket por código exacto, DNI o nombre (soporta múltiples resultados)
router.get("/buscar-ticket/:q", async (req, res) => {
  try {
    const raw = req.params.q.trim();
    const upper = raw.toUpperCase().replace(/^#/, "");
    const posibleTicket = /^\d{4}$/.test(upper) ? `TK-${upper}` : upper;

    // 1. Buscar primero coincidencia exacta por número de ticket
    const exacto = await pool.query(
      `SELECT o.id_orden, o.estado_kanban, o.total, o.saldo, o.fecha_recepcion, o.observaciones, o.prioridad,
              c.nombres AS cliente, c.celular AS telf,
              COALESCE(c.tipo_documento, 'DNI') AS tipo_documento,
              COALESCE(c.numero_documento, '') AS documento
       FROM ordenes o
       INNER JOIN clientes c ON o.id_cliente = c.id_cliente
       WHERE UPPER(o.id_orden) = $1 OR UPPER(o.id_orden) = $2
       LIMIT 1`,
      [upper, posibleTicket],
    );

    if (exacto.rows.length === 1) {
      const ticket = exacto.rows[0];
      const detalles = await pool.query(
        `SELECT descripcion, cantidad, precio_unitario, subtotal
         FROM detalle_ordenes
         WHERE id_orden = $1
         ORDER BY id_detalle ASC`,
        [ticket.id_orden],
      );

      return res.json({
        multiple: false,
        ticket: { ...ticket, detalles: detalles.rows },
        resultados: [ticket],
      });
    }

    // 2. Si no es código exacto, buscar todos los tickets por DNI o Nombre
    const coincidencias = await pool.query(
      `SELECT o.id_orden, o.estado_kanban, o.total, o.saldo, o.fecha_recepcion, o.observaciones, o.prioridad,
              c.nombres AS cliente, c.celular AS telf,
              COALESCE(c.tipo_documento, 'DNI') AS tipo_documento,
              COALESCE(c.numero_documento, '') AS documento
       FROM ordenes o
       INNER JOIN clientes c ON o.id_cliente = c.id_cliente
       WHERE c.numero_documento = $1
          OR LOWER(c.nombres) LIKE LOWER($2)
       ORDER BY o.fecha_recepcion DESC
       LIMIT 50`,
      [raw, `%${raw}%`],
    );

    if (coincidencias.rows.length === 0) {
      return res.status(404).json({
        exito: false,
        mensaje: "No se encontró ningún ticket con ese código, DNI o nombre.",
      });
    }

    if (coincidencias.rows.length === 1) {
      const ticket = coincidencias.rows[0];
      const detalles = await pool.query(
        `SELECT descripcion, cantidad, precio_unitario, subtotal
         FROM detalle_ordenes
         WHERE id_orden = $1
         ORDER BY id_detalle ASC`,
        [ticket.id_orden],
      );

      return res.json({
        multiple: false,
        ticket: { ...ticket, detalles: detalles.rows },
        resultados: coincidencias.rows,
      });
    }

    // Más de 1 ticket encontrado: devolver lista para seleccionar
    return res.json({
      multiple: true,
      resultados: coincidencias.rows,
    });
  } catch (err) {
    console.error("Error al buscar ticket:", err);
    res.status(500).json({ exito: false, error: err.message });
  }
});

// PUT: Cobrar saldo, cerrar ticket y registrar ingreso en caja
router.put("/cobrar-ticket/:id", async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { metodo_pago, id_usuario } = req.body || {};

    await client.query("BEGIN");

    const actual = await client.query(
      "SELECT saldo FROM ordenes WHERE id_orden = $1 LIMIT 1",
      [id],
    );

    if (actual.rows.length === 0) {
      await client.query("ROLLBACK");
      return res
        .status(404)
        .json({ exito: false, error: "Ticket no encontrado" });
    }

    const saldoPendiente = Number(actual.rows[0].saldo) || 0;

    await client.query(
      `UPDATE ordenes SET saldo = 0, estado_kanban = 'Entregado' WHERE id_orden = $1`,
      [id],
    );

    if (saldoPendiente > 0) {
      await client.query(
        `INSERT INTO movimientos_caja (id_orden, id_usuario, tipo, metodo_pago, concepto, monto)
         VALUES ($1, $2, 'INGRESO', $3, $4, $5)`,
        [
          id,
          id_usuario || 1,
          metodo_pago || "Efectivo",
          `Cobro de saldo Ticket #${id}`,
          saldoPendiente,
        ],
      );
    }

    await client.query("COMMIT");
    res.json({
      exito: true,
      mensaje: "Cobro registrado en caja y ticket cerrado",
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al cobrar ticket:", err);
    res.status(500).json({ exito: false, error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;

const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// GET: Verificar si el usuario tiene un turno abierto actualmente
router.get("/caja/turno-activo/:id_usuario", async (req, res) => {
  try {
    const { id_usuario } = req.params;
    const result = await pool.query(
      `SELECT t.*, u.nombres, u.rol, u.turno AS horario
       FROM turnos_caja t
       INNER JOIN usuarios u ON t.id_usuario = u.id_usuario
       WHERE t.id_usuario = $1 AND t.estado = 'ABIERTO'
       ORDER BY t.fecha_apertura DESC
       LIMIT 1`,
      [id_usuario],
    );

    if (result.rows.length > 0) {
      res.json({ abierto: true, turno: result.rows[0] });
    } else {
      res.json({ abierto: false, turno: null });
    }
  } catch (err) {
    console.error("Error al verificar turno activo:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST: Abrir turno de caja con monto inicial
router.post("/caja/abrir", async (req, res) => {
  try {
    const { id_usuario, monto_apertura } = req.body;
    const monto = parseFloat(monto_apertura);

    if (!id_usuario || Number.isNaN(monto) || monto < 0) {
      return res.status(400).json({
        exito: false,
        mensaje: "Ingrese un monto de apertura válido.",
      });
    }

    const existente = await pool.query(
      `SELECT id_turno
       FROM turnos_caja
       WHERE id_usuario = $1 AND estado = 'ABIERTO'
       LIMIT 1`,
      [id_usuario],
    );

    if (existente.rows.length > 0) {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Ya tienes un turno abierto." });
    }

    const insert = await pool.query(
      `INSERT INTO turnos_caja (id_usuario, monto_apertura, estado)
       VALUES ($1, $2, 'ABIERTO')
       RETURNING id_turno, id_usuario, fecha_apertura, monto_apertura, estado`,
      [id_usuario, monto],
    );

    res.json({ exito: true, turno: insert.rows[0] });
  } catch (err) {
    console.error("Error al abrir turno:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

// GET: Resumen de caja SOLO del usuario y su turno activo
router.get("/caja/resumen/:id_usuario", async (req, res) => {
  try {
    const { id_usuario } = req.params;

    const turnoRes = await pool.query(
      `SELECT id_turno, fecha_apertura, monto_apertura
       FROM turnos_caja
       WHERE id_usuario = $1 AND estado = 'ABIERTO'
       ORDER BY fecha_apertura DESC
       LIMIT 1`,
      [id_usuario],
    );

    if (turnoRes.rows.length === 0) {
      return res.json({
        turno_abierto: false,
        apertura: 0,
        total_ingresos: 0,
        total_recepciones: 0,
        total_entregas: 0,
        total_egresos: 0,
        efectivo_ventas: 0,
        yape_plin: 0,
        tarjetas: 0,
        transferencias: 0,
        efectivo_gaveta: 0,
        transacciones: 0,
      });
    }

    const turno = turnoRes.rows[0];
    const montoApertura = Number(turno.monto_apertura) || 0;

    // Compara timestamps directo en PostgreSQL para evitar desfases horarios
    const movs = await pool.query(
      `SELECT tipo, metodo_pago, concepto, monto
       FROM movimientos_caja
       WHERE id_usuario = $1
         AND fecha_movimiento >= (
           SELECT fecha_apertura FROM turnos_caja WHERE id_turno = $2
         )`,
      [id_usuario, turno.id_turno],
    );

    let totalIngresos = 0;
    let totalRecepciones = 0;
    let totalEntregas = 0;
    let totalEgresos = 0;
    let efectivoVentas = 0;
    let yapePlin = 0;
    let tarjetas = 0;
    let transferencias = 0;

    movs.rows.forEach((mov) => {
      const monto = Number(mov.monto) || 0;
      if (mov.tipo === "EGRESO") {
        totalEgresos += monto;
      } else {
        totalIngresos += monto;

        const concepto = (mov.concepto || "").toLowerCase();
        if (concepto.includes("cobro de saldo")) {
          totalEntregas += monto;
        } else {
          totalRecepciones += monto;
        }

        const metodo = (mov.metodo_pago || "Efectivo").toLowerCase();
        if (metodo.includes("yape") || metodo.includes("plin")) {
          yapePlin += monto;
        } else if (metodo.includes("transf")) {
          transferencias += monto;
        } else if (metodo.includes("tarjeta") || metodo.includes("pos")) {
          tarjetas += monto;
        } else {
          efectivoVentas += monto;
        }
      }
    });

    const efectivoGaveta = +(
      montoApertura +
      efectivoVentas -
      totalEgresos
    ).toFixed(2);

    res.json({
      turno_abierto: true,
      id_turno: turno.id_turno,
      fecha_apertura: turno.fecha_apertura,
      apertura: +montoApertura.toFixed(2),
      total_ingresos: +totalIngresos.toFixed(2),
      total_recepciones: +totalRecepciones.toFixed(2),
      total_entregas: +totalEntregas.toFixed(2),
      total_egresos: +totalEgresos.toFixed(2),
      efectivo_ventas: +efectivoVentas.toFixed(2),
      yape_plin: +yapePlin.toFixed(2),
      tarjetas: +tarjetas.toFixed(2),
      transferencias: +transferencias.toFixed(2),
      efectivo_gaveta: efectivoGaveta,
      transacciones: movs.rows.length,
    });
  } catch (err) {
    console.error("Error en resumen de caja:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST: Registrar gasto o retiro de gaveta del usuario
router.post("/caja/gasto", async (req, res) => {
  try {
    const { concepto, monto, id_usuario } = req.body;
    const valor = parseFloat(monto);

    if (!concepto || Number.isNaN(valor) || valor <= 0) {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Ingrese concepto y monto válido." });
    }

    const turnoActivo = await pool.query(
      `SELECT id_turno
       FROM turnos_caja
       WHERE id_usuario = $1 AND estado = 'ABIERTO'
       LIMIT 1`,
      [id_usuario || 1],
    );

    if (turnoActivo.rows.length === 0) {
      return res.status(400).json({
        exito: false,
        mensaje: "Debe abrir un turno de caja antes de registrar un gasto.",
      });
    }

    await pool.query(
      `INSERT INTO movimientos_caja (id_usuario, tipo, metodo_pago, concepto, monto)
       VALUES ($1, 'EGRESO', 'Efectivo', $2, $3)`,
      [id_usuario || 1, concepto.trim(), valor],
    );

    res.json({ exito: true, mensaje: "Gasto registrado en tu turno." });
  } catch (err) {
    console.error("Error al registrar gasto:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

// POST: Cerrar el turno activo del usuario
router.post("/caja/cerrar", async (req, res) => {
  try {
    const {
      id_turno,
      id_usuario,
      total_ingresos,
      total_egresos,
      efectivo_sistema,
      efectivo_contado,
      diferencia,
    } = req.body;

    if (!id_turno) {
      return res.status(400).json({
        exito: false,
        mensaje: "No hay un turno abierto para cerrar.",
      });
    }

    const result = await pool.query(
      `UPDATE turnos_caja
       SET estado = 'CERRADO',
           fecha_cierre = CURRENT_TIMESTAMP,
           total_ingresos = $1,
           total_egresos = $2,
           efectivo_sistema = $3,
           efectivo_contado = $4,
           diferencia = $5
       WHERE id_turno = $6 AND id_usuario = $7 AND estado = 'ABIERTO'`,
      [
        total_ingresos,
        total_egresos,
        efectivo_sistema,
        efectivo_contado,
        diferencia,
        id_turno,
        id_usuario,
      ],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        exito: false,
        mensaje: "El turno ya fue cerrado o no pertenece a este usuario.",
      });
    }

    res.json({ exito: true, mensaje: "Turno cerrado correctamente." });
  } catch (err) {
    console.error("Error al cerrar turno:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

// GET: Datos reales para Auditoría Global (admin.html)
router.get("/admin/auditoria", async (req, res) => {
  try {
    const tickets = await pool.query(
      `SELECT o.id_orden, o.fecha_recepcion, o.total, o.saldo, o.estado_kanban,
              COALESCE(o.observaciones, '') AS observaciones,
              o.id_usuario,
              COALESCE(u.nombres, 'Sistema') AS operario,
              COALESCE(u.turno, 'Sin turno') AS turno,
              COALESCE(c.nombres, 'Cliente de Mostrador') AS cliente
       FROM ordenes o
       LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
       LEFT JOIN clientes c ON o.id_cliente = c.id_cliente
       ORDER BY o.fecha_recepcion DESC
       LIMIT 300`,
    );

    const operarios = await pool.query(
      `SELECT id_usuario, nombres, rol, turno, activo
       FROM usuarios
       WHERE rol <> 'Administrador'
       ORDER BY activo DESC, id_usuario ASC`,
    );

    res.json({
      tickets: tickets.rows,
      operarios: operarios.rows,
    });
  } catch (err) {
    console.error("Error al cargar auditoría:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT: Anular ticket (guarda justificación + fecha/hora exacta y revierte ingresos)
router.put("/admin/anular/:id", async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { motivo } = req.body;

    if (!motivo || !motivo.trim()) {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Debe ingresar una justificación." });
    }

    const fechaAnulacion = new Date().toLocaleString("es-PE", {
      timeZone: "America/Lima",
    });

    await client.query("BEGIN");

    await client.query(
      `UPDATE ordenes
       SET estado_kanban = 'Anulado',
           saldo = 0,
           observaciones = CONCAT(COALESCE(observaciones, ''), ' [ANULADO|', $1::text, '|', $2::text, ']')
       WHERE id_orden = $3`,
      [fechaAnulacion, motivo.trim(), id],
    );

    await client.query("DELETE FROM movimientos_caja WHERE id_orden = $1", [
      id,
    ]);

    await client.query("COMMIT");
    res.json({
      exito: true,
      mensaje: `Ticket #${id} anulado y descontado de caja.`,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al anular ticket:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;

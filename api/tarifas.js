const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// GET: Obtener todas las tarifas como objeto { clave: precio }
router.get("/tarifas", async (req, res) => {
  try {
    const result = await pool.query("SELECT clave, precio FROM tarifas");
    const mapa = {};
    result.rows.forEach((row) => {
      mapa[row.clave] = Number(row.precio);
    });
    res.json(mapa);
  } catch (err) {
    console.error("Error al obtener tarifas:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT: Actualizar una o varias tarifas en Neon
router.put("/tarifas", async (req, res) => {
  const client = await pool.connect();
  try {
    const { tarifas } = req.body;
    if (!tarifas || typeof tarifas !== "object") {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Datos de tarifas inválidos." });
    }

    await client.query("BEGIN");

    for (const [clave, valor] of Object.entries(tarifas)) {
      const precio = parseFloat(valor);
      if (Number.isNaN(precio) || precio < 0) continue;

      await client.query("UPDATE tarifas SET precio = $1 WHERE clave = $2", [
        precio,
        clave,
      ]);
    }

    await client.query("COMMIT");
    res.json({ exito: true, mensaje: "Tarifas actualizadas en Neon." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar tarifas:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;

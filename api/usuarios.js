const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// POST: Validar inicio de sesión
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Ingrese usuario y contraseña." });
    }

    const result = await pool.query(
      `SELECT id_usuario, nombres, username, rol, turno, activo
             FROM usuarios
             WHERE username = $1 AND password = $2
             LIMIT 1`,
      [username.trim(), password.trim()],
    );

    if (result.rows.length === 0) {
      return res
        .status(401)
        .json({ exito: false, mensaje: "Usuario o contraseña incorrectos." });
    }

    const usuario = result.rows[0];
    if (!usuario.activo) {
      return res
        .status(403)
        .json({
          exito: false,
          mensaje: "Este usuario está inactivo. Contacte a Gerencia.",
        });
    }

    res.json({ exito: true, usuario });
  } catch (err) {
    console.error("Error en login:", err);
    res
      .status(500)
      .json({ exito: false, mensaje: "Error interno al iniciar sesión." });
  }
});

// GET: Listar todos los usuarios
router.get("/usuarios", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id_usuario, nombres, username, rol, turno, activo
             FROM usuarios
             ORDER BY id_usuario ASC`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error al listar usuarios:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST: Crear nuevo usuario
router.post("/usuarios", async (req, res) => {
  try {
    const { nombres, username, password, rol, turno } = req.body;

    if (!nombres || !username || !password) {
      return res
        .status(400)
        .json({
          exito: false,
          mensaje: "Complete todos los campos obligatorios.",
        });
    }

    const result = await pool.query(
      `INSERT INTO usuarios (nombres, username, password, rol, turno, activo)
             VALUES ($1, $2, $3, $4, $5, TRUE)
             RETURNING id_usuario, nombres, username, rol, turno, activo`,
      [
        nombres.trim(),
        username.trim().toLowerCase(),
        password.trim(),
        rol || "Operario",
        turno || "Mañana",
      ],
    );

    res.json({
      exito: true,
      usuario: result.rows[0],
      mensaje: "Usuario creado correctamente.",
    });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(400)
        .json({ exito: false, mensaje: "Ese nombre de usuario ya existe." });
    }
    console.error("Error al crear usuario:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

// PUT: Activar o desactivar un usuario
router.put("/usuarios/:id/estado", async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `UPDATE usuarios
             SET activo = NOT activo
             WHERE id_usuario = $1
             RETURNING id_usuario, nombres, activo`,
      [id],
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ exito: false, mensaje: "Usuario no encontrado." });
    }

    res.json({ exito: true, usuario: result.rows[0] });
  } catch (err) {
    console.error("Error al cambiar estado de usuario:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

// PUT: Actualizar datos de un usuario (incluyendo contraseña opcional)
router.put("/usuarios/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { nombres, username, password, rol, turno } = req.body;

    if (!nombres || !username || !rol || !turno) {
      return res.status(400).json({
        exito: false,
        mensaje: "Complete nombre, usuario, rol y turno.",
      });
    }

    // Verifica que el username no pertenezca a otro usuario
    const duplicado = await pool.query(
      "SELECT id_usuario FROM usuarios WHERE LOWER(username) = LOWER($1) AND id_usuario <> $2 LIMIT 1",
      [username.trim(), id],
    );

    if (duplicado.rows.length > 0) {
      return res.status(400).json({
        exito: false,
        mensaje: "Ese nombre de usuario ya está en uso por otro empleado.",
      });
    }

    if (password && password.trim() !== "") {
      await pool.query(
        `UPDATE usuarios
         SET nombres = $1, username = $2, password = $3, rol = $4, turno = $5
         WHERE id_usuario = $6`,
        [nombres.trim(), username.trim(), password.trim(), rol, turno, id],
      );
    } else {
      await pool.query(
        `UPDATE usuarios
         SET nombres = $1, username = $2, rol = $3, turno = $4
         WHERE id_usuario = $5`,
        [nombres.trim(), username.trim(), rol, turno, id],
      );
    }

    res.json({
      exito: true,
      mensaje: "Datos del usuario actualizados correctamente.",
    });
  } catch (err) {
    console.error("Error al actualizar usuario:", err);
    res.status(500).json({ exito: false, mensaje: err.message });
  }
});

module.exports = router;

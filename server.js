const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

// Inicializa conexión a Neon
require("./config/db");

// Importa módulos de API
const ordenesRoutes = require("./api/ordenes");
const usuariosRoutes = require("./api/usuarios");
const tarifasRoutes = require("./api/tarifas");
const cajaRoutes = require("./api/caja");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Rutas de la API
app.use("/api", ordenesRoutes);
app.use("/api", usuariosRoutes);
app.use("/api", tarifasRoutes);
app.use("/api", cajaRoutes);

app.get("/api/test", (req, res) => {
  res.json({ mensaje: "AquaClean OS funcionando con Neon." });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor AquaClean corriendo en puerto ${PORT}`);
});

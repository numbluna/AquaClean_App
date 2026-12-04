const { Pool, types } = require("pg");
require("dotenv").config();

// Convierte campos NUMERIC de PostgreSQL a números reales en JS
types.setTypeParser(1700, (val) => parseFloat(val));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

pool
  .connect()
  .then((client) => {
    console.log("✅ Conexión exitosa a PostgreSQL en Neon");
    client.release();
  })
  .catch((err) => {
    console.error("❌ Error al conectar con Neon:", err.message);
  });

module.exports = pool;

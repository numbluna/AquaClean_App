document.addEventListener("DOMContentLoaded", () => {
  cargarPerfilSidebar();
  verificarAperturaTurno();
  inicializarLogin();
  inicializarBotonesPago();
  inicializarNuevaOrden();
  inicializarBuscadorTickets();
  inicializarKanban();
  inicializarGestionUsuarios();
  inicializarTarifas();
  inicializarTarifaRapidaAdmin();
  inicializarCaja();
  inicializarAuditoriaAdmin();
});

// =========================================================================
// 0. PERFIL ACTIVO EN SIDEBAR Y CIERRE DE SESIÓN
// =========================================================================
function cargarPerfilSidebar() {
  const sidebarPerfil = document.querySelector(".user-profile");
  if (!sidebarPerfil) return;

  const sesion = localStorage.getItem("aquaclean_user");
  if (!sesion) return;

  const usuario = JSON.parse(sesion);
  const esAdmin = usuario.rol === "Administrador";
  const enVistaAdmin =
    window.location.pathname.includes("admin.html") ||
    window.location.pathname.includes("tarifas.html") ||
    window.location.pathname.includes("gestionusuarios.html");

  sidebarPerfil.innerHTML = `
    <div class="user-name">${usuario.nombres}</div>
    <div>${usuario.rol} • ${usuario.turno}</div>
    <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 8px;">
      ${esAdmin && !enVistaAdmin ? '<a href="admin.html" style="color: #38BDF8; font-size: 11px; text-decoration: none;">⚙️ Modo Admin</a>' : ""}
      <a href="#" id="btn-cerrar-sesion" style="color: #F87171; font-size: 11px; text-decoration: none;">🚪 Cerrar Sesión</a>
    </div>
  `;

  const btnSalir = document.getElementById("btn-cerrar-sesion");
  if (btnSalir) {
    btnSalir.addEventListener("click", (e) => {
      e.preventDefault();
      localStorage.removeItem("aquaclean_user");
      window.location.href = "index.html";
    });
  }
}

// =========================================================================
// 1. LOGIN REAL (index.html)
// =========================================================================
function inicializarLogin() {
  const formLogin = document.getElementById("form-login");
  if (!formLogin) return;

  formLogin.addEventListener("submit", async (e) => {
    e.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    const btnAcceder = document.getElementById("btn-acceder");

    if (!username || !password) {
      alert("⚠️ Ingrese su usuario y contraseña.");
      return;
    }

    btnAcceder.disabled = true;
    btnAcceder.innerText = "Verificando...";

    try {
      const resp = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await resp.json();

      if (resp.ok && data.exito) {
        localStorage.setItem("aquaclean_user", JSON.stringify(data.usuario));
        window.location.href =
          data.usuario.rol === "Administrador"
            ? "admin.html"
            : "nueva_orden.html";
      } else {
        alert("❌ " + (data.mensaje || "Credenciales inválidas."));
      }
    } catch (error) {
      console.error("Error en login:", error);
      alert("❌ No se pudo conectar con el servidor.");
    } finally {
      btnAcceder.disabled = false;
      btnAcceder.innerText = "Acceder";
    }
  });
}

// =========================================================================
// 2. SELECTOR DE MÉTODOS DE PAGO
// =========================================================================
function inicializarBotonesPago() {
  document.querySelectorAll(".grupo-metodos-pago").forEach((grupo) => {
    grupo.querySelectorAll(".btn-pago").forEach((boton) => {
      boton.addEventListener("click", () => {
        grupo
          .querySelectorAll(".btn-pago")
          .forEach((b) => b.classList.remove("active"));
        boton.classList.add("active");
      });
    });
  });
}

// =========================================================================
// 3. NUEVA ORDEN (CLIENTES REALES + MULTISERVICIO + TARIFAS DINÁMICAS)
// =========================================================================
function inicializarNuevaOrden() {
  const inputCantidad = document.getElementById("input-cantidad");
  const btnConfirmar = document.getElementById("btn-confirmar-orden");
  if (!inputCantidad || !btnConfirmar) return;

  const TARIFAS = {
    peso: {
      precio: 5.0,
      nombre: "Lavado al peso",
      unidad: "kg",
      paso: 0.5,
      texto: "Tarifa base: S/ 5.00 por kilogramo",
    },
    unidad: {
      precio: 15.0,
      nombre: "Prendas / Ternos",
      unidad: "un.",
      paso: 1,
      texto: "Tarifa base: S/ 15.00 por terno/prenda",
    },
    planchado: {
      precio: 3.0,
      nombre: "Solo Planchado",
      unidad: "un.",
      paso: 1,
      texto: "Tarifa base: S/ 3.00 por prenda",
    },
  };

  const cantidades = { peso: 0, unidad: 0, planchado: 0 };
  let tipoActual = "peso";
  let porcentajeCobro = 0.5;
  let precioBolsa = 1.5;

  const formatearCantidad = (tipo, val) =>
    tipo === "peso" ? val.toFixed(2) : String(val);

  const actualizarEtiquetasTabs = () => {
    document.querySelectorAll("#servicios-tabs .btn-segment").forEach((btn) => {
      const tipo = btn.dataset.tipo;
      const cant = cantidades[tipo];
      const badge = btn.querySelector(".tab-qty");
      if (badge) {
        badge.innerText = cant > 0 ? `(${formatearCantidad(tipo, cant)})` : "";
      }
    });
  };

  const obtenerListaServiciosActivos = () => {
    const lista = [];
    Object.keys(TARIFAS).forEach((tipo) => {
      const cant = cantidades[tipo];
      if (cant > 0) {
        const cfg = TARIFAS[tipo];
        const subtotal = +(cant * cfg.precio).toFixed(2);
        lista.push({
          tipo,
          descripcion: `${cfg.nombre} (${formatearCantidad(tipo, cant)} ${cfg.unidad})`,
          cantidad: cant,
          precio_unitario: cfg.precio,
          subtotal,
        });
      }
    });
    return lista;
  };

  const actualizarResumen = () => {
    actualizarEtiquetasTabs();

    const listaServicios = obtenerListaServiciosActivos();
    const contenedorLista = document.getElementById("resumen-lista-servicios");

    if (listaServicios.length === 0) {
      contenedorLista.innerHTML = `
        <div style="font-size: 12px; color: #94A3B8; font-style: italic; margin-bottom: 8px;">
          Agregue cantidad en uno o más servicios...
        </div>`;
    } else {
      contenedorLista.innerHTML = listaServicios
        .map(
          (item) => `
          <div style="display: flex; justify-content: space-between; font-size: 13px; color: #475569; margin-bottom: 8px;">
            <span>${item.descripcion}</span>
            <span style="font-weight: 600; color: #0F172A;">S/ ${item.subtotal.toFixed(2)}</span>
          </div>
        `,
        )
        .join("");
    }

    const checkBolsa = document.getElementById("check-bolsa");
    const incluyeBolsa = checkBolsa ? checkBolsa.checked : false;
    const costoBolsa = incluyeBolsa ? precioBolsa : 0.0;

    const filaBolsa = document.getElementById("fila-bolsa");
    if (filaBolsa) filaBolsa.style.display = incluyeBolsa ? "flex" : "none";

    const subtotalServicios = listaServicios.reduce(
      (acc, item) => acc + item.subtotal,
      0,
    );
    const total = +(subtotalServicios + costoBolsa).toFixed(2);
    const montoCobrar = +(total * porcentajeCobro).toFixed(2);
    const saldoRetiro = +(total - montoCobrar).toFixed(2);

    document.getElementById("resumen-total").innerText =
      `S/ ${total.toFixed(2)}`;

    const alerta = document.getElementById("alerta-cobro");
    if (porcentajeCobro === 1) {
      alerta.style.background = "#D1FAE5";
      alerta.style.borderColor = "#34D399";
      alerta.style.color = "#065F46";
      alerta.innerHTML = `✅ Cobrar ahora: <b style="font-size: 14px;">S/ ${montoCobrar.toFixed(2)}</b><br>Pedido cancelado en su totalidad.`;
    } else {
      alerta.style.background = "#FEF3C7";
      alerta.style.borderColor = "#FCD34D";
      alerta.style.color = "#92400E";
      alerta.innerHTML = `⚠️ Cobrar ahora: <b style="font-size: 14px;">S/ ${montoCobrar.toFixed(2)}</b><br>Saldo al retirar: <b>S/ ${saldoRetiro.toFixed(2)}</b>`;
    }
  };

  document.querySelectorAll("#servicios-tabs .btn-segment").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll("#servicios-tabs .btn-segment")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      tipoActual = btn.dataset.tipo;
      const cfg = TARIFAS[tipoActual];
      document.getElementById("texto-tarifa").innerText = cfg.texto;
      document.getElementById("unidad-medida").innerText = cfg.unidad;
      inputCantidad.step = String(cfg.paso);
      inputCantidad.value = formatearCantidad(
        tipoActual,
        cantidades[tipoActual],
      );
    });
  });

  document.getElementById("btn-qty-minus").addEventListener("click", () => {
    const paso = TARIFAS[tipoActual].paso;
    cantidades[tipoActual] = Math.max(
      0,
      +(cantidades[tipoActual] - paso).toFixed(2),
    );
    inputCantidad.value = formatearCantidad(tipoActual, cantidades[tipoActual]);
    actualizarResumen();
  });

  document.getElementById("btn-qty-plus").addEventListener("click", () => {
    const paso = TARIFAS[tipoActual].paso;
    cantidades[tipoActual] = +(cantidades[tipoActual] + paso).toFixed(2);
    inputCantidad.value = formatearCantidad(tipoActual, cantidades[tipoActual]);
    actualizarResumen();
  });

  inputCantidad.addEventListener("input", () => {
    const valor = parseFloat(inputCantidad.value);
    cantidades[tipoActual] = Number.isNaN(valor) || valor < 0 ? 0 : valor;
    actualizarResumen();
  });

  document.querySelectorAll("#modalidad-tabs .btn-segment").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll("#modalidad-tabs .btn-segment")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      porcentajeCobro = parseFloat(btn.dataset.porcentaje);
      actualizarResumen();
    });
  });

  const checkBolsa = document.getElementById("check-bolsa");
  if (checkBolsa) checkBolsa.addEventListener("change", actualizarResumen);

  const inputDoc = document.getElementById("input-documento");
  const btnBuscarCliente = document.getElementById("btn-buscar-cliente");
  const buscarClienteReal = async () => {
    const doc = inputDoc.value.trim();
    const txtEstado = document.getElementById("texto-estado-cliente");
    if (!doc) {
      txtEstado.innerText = "⚠️ Ingrese un número de documento para buscar.";
      txtEstado.style.color = "#D97706";
      inputDoc.focus();
      return;
    }

    txtEstado.innerText = "Buscando en base de datos...";
    txtEstado.style.color = "#64748B";

    try {
      const resp = await fetch(
        `/api/clientes/buscar/${encodeURIComponent(doc)}`,
      );
      const data = await resp.json();

      if (resp.ok && data.encontrado) {
        document.getElementById("select-tipo-doc").value =
          data.cliente.tipo_documento || "DNI";
        document.getElementById("input-nombres").value =
          data.cliente.nombres || "";
        document.getElementById("input-celular").value =
          data.cliente.celular || "";
        txtEstado.innerText = "✓ Cliente encontrado en la base de datos.";
        txtEstado.style.color = "#059669";
      } else {
        document.getElementById("input-nombres").value = "";
        document.getElementById("input-celular").value = "";
        txtEstado.innerText =
          "ℹ️ Cliente nuevo: ingrese nombres y celular para guardarlo al registrar la orden.";
        txtEstado.style.color = "#2563EB";
        document.getElementById("input-nombres").focus();
      }
    } catch (err) {
      console.error("Error al buscar cliente:", err);
      txtEstado.innerText = "❌ No se pudo consultar la base de datos.";
      txtEstado.style.color = "#DC2626";
    }
  };

  if (btnBuscarCliente && inputDoc) {
    btnBuscarCliente.addEventListener("click", buscarClienteReal);
    inputDoc.addEventListener("keyup", (e) => {
      if (e.key === "Enter") buscarClienteReal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "F1" && !document.getElementById("modal-apertura-turno")) {
      e.preventDefault();
      btnConfirmar.click();
    }
  });

  btnConfirmar.addEventListener("click", async () => {
    const servicios = obtenerListaServiciosActivos();
    if (servicios.length === 0) {
      alert("⚠️ Agregue al menos un servicio con cantidad mayor a 0.");
      inputCantidad.focus();
      return;
    }

    const numDoc = document.getElementById("input-documento").value.trim();
    const nombres = document.getElementById("input-nombres").value.trim();
    if (numDoc && !nombres) {
      alert(
        "⚠️ Ingrese los nombres y apellidos del cliente para poder registrarlo.",
      );
      document.getElementById("input-nombres").focus();
      return;
    }

    const incluyeBolsa = checkBolsa ? checkBolsa.checked : false;
    if (incluyeBolsa) {
      servicios.push({
        tipo: "adicional",
        descripcion: "Bolsa protectora sellada",
        cantidad: 1,
        precio_unitario: precioBolsa,
        subtotal: precioBolsa,
      });
    }

    const total = +servicios
      .reduce((acc, item) => acc + item.subtotal, 0)
      .toFixed(2);
    const montoPagado = +(total * porcentajeCobro).toFixed(2);
    const saldo = +(total - montoPagado).toFixed(2);
    const prioridad = document.getElementById("select-prioridad").value;
    const observaciones = document
      .getElementById("input-observaciones")
      .value.trim();

    const btnPagoActivo = document.querySelector(
      "#metodos-pago-nueva .btn-pago.active",
    );
    const metodoPago = btnPagoActivo
      ? btnPagoActivo.innerText.replace(/^[^\wÁÉÍÓÚÑ]+/i, "").trim()
      : "Efectivo";

    const sesion = JSON.parse(localStorage.getItem("aquaclean_user") || "{}");

    const cliente = {
      tipo_documento: document.getElementById("select-tipo-doc").value,
      numero_documento: numDoc,
      nombres,
      celular: document.getElementById("input-celular").value.trim(),
    };

    btnConfirmar.disabled = true;
    btnConfirmar.innerText = "Guardando...";

    try {
      const respuesta = await fetch("/api/nueva-orden", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente,
          servicios,
          prioridad,
          total,
          saldo,
          observaciones,
          metodo_pago: metodoPago,
          id_usuario: sesion.id_usuario || 1,
        }),
      });

      const data = await respuesta.json();
      if (respuesta.ok && data.exito) {
        mostrarVentanaTicket({
          ticket: data.ticket,
          fecha: new Date().toLocaleString("es-PE"),
          prioridad: prioridad.toUpperCase(),
          cliente,
          servicios,
          total,
          montoPagado,
          saldo,
          metodoPago,
          observaciones,
        });
      } else {
        alert(
          "❌ Error del servidor: " + (data.error || "No se pudo registrar."),
        );
      }
    } catch (error) {
      console.error("Error al registrar orden:", error);
      alert("❌ No se pudo comunicar con el servidor.");
    } finally {
      btnConfirmar.disabled = false;
      btnConfirmar.innerText = "CONFIRMAR E IMPRIMIR (F1)";
    }
  });

  // Cargar tarifas reales desde Neon al abrir Nueva Orden
  fetch("/api/tarifas")
    .then((r) => r.json())
    .then((t) => {
      if (t.lavado_estandar !== undefined) {
        const p = Number(t.lavado_estandar);
        TARIFAS.peso.precio = p;
        TARIFAS.peso.texto = `Tarifa base: S/ ${p.toFixed(2)} por kilogramo`;
      }
      if (t.terno !== undefined) {
        const p = Number(t.terno);
        TARIFAS.unidad.precio = p;
        TARIFAS.unidad.texto = `Tarifa base: S/ ${p.toFixed(2)} por terno/prenda`;
      }
      if (t.planchado !== undefined) {
        const p = Number(t.planchado);
        TARIFAS.planchado.precio = p;
        TARIFAS.planchado.texto = `Tarifa base: S/ ${p.toFixed(2)} por prenda`;
      }
      if (t.bolsa !== undefined) {
        precioBolsa = Number(t.bolsa);
        const filaBolsaPrecio = document.querySelector(
          "#fila-bolsa span:last-child",
        );
        if (filaBolsaPrecio) {
          filaBolsaPrecio.innerText = `S/ ${precioBolsa.toFixed(2)}`;
        }
      }
      document.getElementById("texto-tarifa").innerText =
        TARIFAS[tipoActual].texto;
      actualizarResumen();
    })
    .catch((err) => console.error("No se pudieron cargar tarifas:", err));

  actualizarResumen();
}

// =========================================================================
// 4. BUSCAR TICKET POR CÓDIGO, DNI O NOMBRE + LISTA CON SCROLL (Obs #1, #4 y #5)
// =========================================================================
function inicializarBuscadorTickets() {
  const btnBuscar = document.getElementById("btn-buscar-ticket");
  const inputBusqueda = document.getElementById("input-busqueda");
  if (!btnBuscar || !inputBusqueda) return;

  const params = new URLSearchParams(window.location.search);
  const queryParam = params.get("q");
  if (queryParam) {
    inputBusqueda.value = queryParam;
    ejecutarBusquedaEnBD(queryParam);
  }

  btnBuscar.addEventListener("click", () =>
    ejecutarBusquedaEnBD(inputBusqueda.value),
  );
  inputBusqueda.addEventListener("keyup", (e) => {
    if (e.key === "Enter") ejecutarBusquedaEnBD(inputBusqueda.value);
  });
}

function obtenerContenedorListaResultados(panel) {
  let contenedor = document.getElementById("contenedor-lista-tickets");
  if (!contenedor && panel && panel.parentNode) {
    contenedor = document.createElement("div");
    contenedor.id = "contenedor-lista-tickets";
    contenedor.className = "lista-resultados-card";
    contenedor.style.display = "none";
    panel.parentNode.insertBefore(contenedor, panel);
  }
  return contenedor;
}

async function ejecutarBusquedaEnBD(inputRaw, mantenerLista = false) {
  const consulta = inputRaw.trim().replace(/^#/, "");
  if (!consulta) {
    alert("Ingrese un número de ticket, DNI o nombre del cliente.");
    return;
  }

  const panel = document.getElementById("panel-resultados");
  const contenedorLista = obtenerContenedorListaResultados(panel);

  if (!mantenerLista && contenedorLista) {
    contenedorLista.style.display = "none";
    contenedorLista.innerHTML = "";
  }

  try {
    const respuesta = await fetch(
      `/api/buscar-ticket/${encodeURIComponent(consulta)}`,
    );
    const data = await respuesta.json();

    if (!respuesta.ok) {
      alert(data.mensaje || "No se encontró ningún ticket.");
      panel.style.display = "none";
      return;
    }

    // Múltiples tickets encontrados (por nombre o DNI)
    if (data.multiple && Array.isArray(data.resultados)) {
      renderizarListaResultadosTickets(data.resultados, contenedorLista);
      // Carga automáticamente el ticket más reciente en el panel de detalle
      await ejecutarBusquedaEnBD(data.resultados[0].id_orden, true);
      return;
    }

    // Un solo ticket encontrado
    const ticket = data.ticket || data;
    renderizarDetalleTicket(ticket, panel);
  } catch (error) {
    console.error("Error al buscar ticket:", error);
    alert("❌ Error de conexión con el servidor.");
  }
}

function renderizarListaResultadosTickets(resultados, contenedorLista) {
  if (!contenedorLista) return;

  contenedorLista.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <span style="font-size: 13px; font-weight: 700; color: #0F172A;">
        📋 Se encontraron ${resultados.length} tickets para esta búsqueda
      </span>
      <span style="font-size: 12px; color: #64748B;">
        Haz clic en un ticket para ver su detalle
      </span>
    </div>
    <div class="lista-resultados-scroll" id="lista-tickets-scroll">
      ${resultados
        .map((t, idx) => {
          const fecha = t.fecha_recepcion
            ? new Date(t.fecha_recepcion).toLocaleDateString("es-PE")
            : "-";
          const saldo = Number(t.saldo) || 0;
          const total = Number(t.total) || 0;
          const docTexto = t.documento
            ? `${t.tipo_documento || "DNI"}: ${t.documento}`
            : "Sin doc.";
          const colorSaldo = saldo > 0 ? "#DC2626" : "#059669";
          const textoSaldo =
            saldo > 0 ? `Debe: S/ ${saldo.toFixed(2)}` : "Pagado";

          return `
            <div class="resultado-ticket-item ${idx === 0 ? "active" : ""}" data-id="${t.id_orden}">
              <div>
                <span style="font-weight: 800; color: #2563EB;">#${t.id_orden}</span>
                <span style="font-weight: 600; color: #0F172A; margin-left: 8px;">${t.cliente}</span>
                <span style="font-size: 12px; color: #64748B; margin-left: 8px;">(${docTexto})</span>
                <div style="font-size: 11px; color: #64748B; margin-top: 2px;">
                  Fecha: ${fecha} • Estado: <b>${t.estado_kanban}</b>
                </div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 13px; font-weight: 700; color: #0F172A;">Total: S/ ${total.toFixed(2)}</div>
                <div style="font-size: 12px; font-weight: 700; color: ${colorSaldo};">${textoSaldo}</div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  contenedorLista.querySelectorAll(".resultado-ticket-item").forEach((item) => {
    item.addEventListener("click", () => {
      contenedorLista
        .querySelectorAll(".resultado-ticket-item")
        .forEach((el) => el.classList.remove("active"));
      item.classList.add("active");
      ejecutarBusquedaEnBD(item.dataset.id, true);
    });
  });

  contenedorLista.style.display = "block";
}

function renderizarDetalleTicket(data, panel) {
  const total = Number(data.total) || 0;
  const saldo = Number(data.saldo) || 0;
  const anticipo = total - saldo;

  document.getElementById("ui-ticket-id").innerText =
    `Ticket #${data.id_orden}`;
  document.getElementById("ui-cliente").innerText = data.cliente || "-";
  document.getElementById("ui-telf").innerText = data.telf || "-";
  document.getElementById("ui-fecha").innerText = data.fecha_recepcion
    ? new Date(data.fecha_recepcion).toLocaleString("es-PE")
    : "-";
  document.getElementById("ui-obs").innerText = data.observaciones || "Ninguna";

  // Mostrar DNI / Documento en la tarjeta del ticket (Obs #5)
  const textoDoc = data.documento
    ? `${data.tipo_documento || "DNI"} ${data.documento}`
    : "No registrado";
  const uiDoc = document.getElementById("ui-documento");
  if (uiDoc) {
    uiDoc.innerText = textoDoc;
  } else {
    const elCliente = document.getElementById("ui-cliente");
    if (elCliente) {
      elCliente.innerHTML = `${data.cliente || "-"} <span style="font-size: 12px; font-weight: 600; color: #64748B;">(${textoDoc})</span>`;
    }
  }

  const listaServicios = document.getElementById("ui-lista-servicios");
  if (listaServicios) {
    if (Array.isArray(data.detalles) && data.detalles.length > 0) {
      listaServicios.innerHTML = data.detalles
        .map(
          (d) => `
          <div style="padding: 12px 14px; border-bottom: 1px solid #E2E8F0; display: flex; justify-content: space-between; font-size: 13px;">
            <span style="font-weight: 600; color: #334155;">${d.descripcion}</span>
            <span style="color: #0F172A; font-weight: 700;">S/ ${Number(d.subtotal).toFixed(2)}</span>
          </div>
        `,
        )
        .join("");
    } else {
      listaServicios.innerHTML = `
        <div style="padding: 12px 14px; display: flex; justify-content: space-between; font-size: 13px;">
          <span style="font-weight: 600; color: #334155;">Servicios Asociados al Ticket</span>
          <span style="color: #0F172A; font-weight: 700;">S/ ${total.toFixed(2)}</span>
        </div>`;
    }
  }

  document.getElementById("ui-total").innerText = `S/ ${total.toFixed(2)}`;
  document.getElementById("ui-anticipo").innerText =
    `- S/ ${anticipo.toFixed(2)}`;
  document.getElementById("ui-saldo").innerText = `S/ ${saldo.toFixed(2)}`;

  const badge = document.getElementById("ui-badge");
  const cajaSaldo = document.getElementById("caja-saldo");
  const seccionPagos = document.getElementById("seccion-metodos-pago");
  const btnAnterior = document.getElementById("btn-accion-final");
  const btnAccion = btnAnterior.cloneNode(true);
  btnAnterior.parentNode.replaceChild(btnAccion, btnAnterior);

  btnAccion.disabled = false;
  btnAccion.style.cursor = "pointer";

  const estado = data.estado_kanban;

  if (estado === "Entregado") {
    badge.className = "status-badge badge-entregado";
    badge.innerText = "📦 Ticket Entregado";
    cajaSaldo.style.backgroundColor = "#D1FAE5";
    cajaSaldo.style.borderColor = "#34D399";
    cajaSaldo.style.color = "#065F46";
    seccionPagos.style.display = "none";
    btnAccion.innerText = "✔️ Ticket Cerrado";
    btnAccion.style.backgroundColor = "#94A3B8";
    btnAccion.disabled = true;
  } else if (estado === "Listo") {
    badge.className = "status-badge badge-listo";
    badge.innerText = "✅ Listo para Entrega";
    cajaSaldo.style.backgroundColor = "#FEF3C7";
    cajaSaldo.style.borderColor = "#FCD34D";
    cajaSaldo.style.color = "#92400E";
    seccionPagos.style.display = "block";
    btnAccion.innerText = "📦 Cobrar Saldo y Entregar";
    btnAccion.style.backgroundColor = "#10B981";
  } else {
    badge.className = "status-badge badge-proceso";
    badge.innerText = `⚙️ ${estado}`;
    cajaSaldo.style.backgroundColor = "#FEF3C7";
    cajaSaldo.style.borderColor = "#FCD34D";
    cajaSaldo.style.color = "#92400E";
    seccionPagos.style.display = "block";
    btnAccion.innerText = "⚠️ Cobrar Saldo y Entregar (Aún en proceso)";
    btnAccion.style.backgroundColor = "#F59E0B";
  }

  if (estado !== "Entregado") {
    btnAccion.addEventListener("click", async () => {
      const confirmado = confirm(
        `¿Confirmas el cobro de S/ ${saldo.toFixed(2)} y la entrega del ticket #${data.id_orden}?`,
      );
      if (!confirmado) return;

      const btnPagoActivo = document.querySelector(
        "#metodos-pago-buscar .btn-pago.active",
      );
      const metodoPago = btnPagoActivo
        ? btnPagoActivo.innerText.replace(/^[^\wÁÉÍÓÚÑ]+/i, "").trim()
        : "Efectivo";
      const sesion = JSON.parse(localStorage.getItem("aquaclean_user") || "{}");

      try {
        const peticion = await fetch(
          `/api/cobrar-ticket/${encodeURIComponent(data.id_orden)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              metodo_pago: metodoPago,
              id_usuario: sesion.id_usuario || 1,
            }),
          },
        );
        const resCobro = await peticion.json();
        if (peticion.ok && resCobro.exito) {
          alert(`✅ ${resCobro.mensaje}`);
          ejecutarBusquedaEnBD(data.id_orden, true);
        } else {
          alert("❌ Error: " + (resCobro.error || "No se pudo cobrar."));
        }
      } catch (err) {
        console.error("Error al cobrar ticket:", err);
        alert("❌ Error al comunicarse con el servidor.");
      }
    });
  }

  panel.style.display = "grid";
}

// =========================================================================
// 5. TABLERO KANBAN (control_pedidos.html) - Obs #1 y #2
// =========================================================================
const MAPA_ESTADO_A_COLUMNA = {
  Recibido: "col-recibido",
  Lavado: "col-lavado",
  Secado: "col-secado",
  Listo: "col-listo",
  Entregado: "col-entregado",
};

const MAPA_COLUMNA_A_ESTADO = {
  "col-recibido": "Recibido",
  "col-lavado": "Lavado",
  "col-secado": "Secado",
  "col-listo": "Listo",
  "col-entregado": "Entregado",
};

function inicializarKanban() {
  const tablero = document.querySelector(".kanban-board");
  if (!tablero) return;

  const buscador = document.getElementById("buscador-kanban");
  const btnLupa = document.getElementById("btn-lupa-kanban");
  const selectorFiltro = document.getElementById("selector-filtro");

  if (buscador) {
    buscador.addEventListener("keyup", (event) => {
      if (event.key === "Enter") {
        const val = buscador.value.trim();
        if (val)
          window.location.href = `buscar_ticket.html?q=${encodeURIComponent(val)}`;
        return;
      }
      const texto = buscador.value.toLowerCase();
      document.querySelectorAll(".kanban-card").forEach((card) => {
        const coincideTexto = card.innerText.toLowerCase().includes(texto);
        const coincideDoc = (card.dataset.documento || "").includes(texto);
        card.style.display = coincideTexto || coincideDoc ? "block" : "none";
      });
    });
  }

  if (btnLupa && buscador) {
    btnLupa.addEventListener("click", () => {
      const val = buscador.value.trim();
      if (val)
        window.location.href = `buscar_ticket.html?q=${encodeURIComponent(val)}`;
    });
  }

  if (selectorFiltro) {
    selectorFiltro.addEventListener("change", (e) => {
      const filtro = e.target.value;
      document.querySelectorAll(".kanban-card").forEach((card) => {
        if (filtro === "todos") card.style.display = "block";
        else
          card.style.display =
            card.dataset.prioridad === filtro ? "block" : "none";
      });
    });
  }

  document.querySelectorAll(".kanban-column").forEach((columna) => {
    columna.addEventListener("dragover", (e) => e.preventDefault());
    columna.addEventListener("drop", async (e) => {
      e.preventDefault();
      const idOrden = e.dataTransfer.getData("text/plain");
      const tarjeta = document.querySelector(
        `.kanban-card[data-id="${idOrden}"]`,
      );
      if (!tarjeta || tarjeta.parentElement === columna) return;

      // Obs #2: Si intenta pasar a Entregados con saldo pendiente, redirige a cobrar
      const saldoPendiente = parseFloat(tarjeta.dataset.saldo) || 0;
      if (columna.id === "col-entregado" && saldoPendiente > 0) {
        alert(
          `⚠️ El ticket #${idOrden} tiene un saldo pendiente de S/ ${saldoPendiente.toFixed(2)}.\nCobra el saldo antes de marcarlo como Entregado.`,
        );
        window.location.href = `buscar_ticket.html?q=${encodeURIComponent(idOrden)}`;
        return;
      }

      columna.appendChild(tarjeta);
      actualizarEstadoUI(tarjeta, columna.id);
      actualizarContadores();
      await guardarEstadoEnBD(idOrden, columna.id);
    });
  });

  cargarOrdenesKanban();
}

async function cargarOrdenesKanban() {
  try {
    document
      .querySelectorAll(".kanban-column .kanban-card")
      .forEach((card) => card.remove());

    const respuesta = await fetch("/api/ordenes");
    const ordenes = await respuesta.json();

    ordenes.forEach((orden) => {
      const total = Number(orden.total) || 0;
      const saldo = Number(orden.saldo) || 0;
      const prioridad = (orden.prioridad || "normal").toLowerCase();
      const claseTag =
        prioridad === "urgente"
          ? "tag-urgente"
          : prioridad === "hoy"
            ? "tag-hoy"
            : "tag-normal";
      const textoSaldo = saldo > 0 ? `Debe: S/ ${saldo.toFixed(2)}` : "Pagado";
      const colorSaldo = saldo > 0 ? "#EF4444" : "#10B981";

      const tarjeta = document.createElement("div");
      tarjeta.className = "kanban-card";
      tarjeta.draggable = true;
      tarjeta.dataset.id = orden.id_orden;
      tarjeta.dataset.prioridad = prioridad;
      tarjeta.dataset.documento = (orden.documento || "").toLowerCase();
      tarjeta.dataset.saldo = String(saldo);
      if (prioridad === "urgente") {
        tarjeta.style.borderLeft = "3px solid #DC2626";
      }

      tarjeta.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <div>
            <a href="buscar_ticket.html?q=${encodeURIComponent(orden.id_orden)}" class="ticket-link">#${orden.id_orden}</a>
            <span style="color: #64748B; margin-left: 5px; font-size: 12px;">${orden.cliente}</span>
          </div>
          <span class="tag ${claseTag}">${prioridad}</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: flex-end;">
          <div style="font-size: 12px; color: #64748B; line-height: 1.4;">
            <span>💰 Total: S/ ${total.toFixed(2)}</span><br>
            <span style="color: ${colorSaldo}; font-weight: 700;">${textoSaldo}</span>
          </div>
          <div class="action-container"></div>
        </div>
      `;

      tarjeta.addEventListener("dragstart", (e) => {
        if (tarjeta.classList.contains("locked")) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", orden.id_orden);
        setTimeout(() => {
          tarjeta.style.opacity = "0.5";
        }, 0);
      });

      tarjeta.addEventListener("dragend", () => {
        tarjeta.style.opacity = "1";
      });

      const idColumna =
        MAPA_ESTADO_A_COLUMNA[orden.estado_kanban] || "col-recibido";
      const columnaDestino = document.getElementById(idColumna);
      if (columnaDestino) {
        columnaDestino.appendChild(tarjeta);
        actualizarEstadoUI(tarjeta, idColumna);
      }
    });

    actualizarContadores();
  } catch (error) {
    console.error("Error al cargar el Kanban:", error);
  }
}

function actualizarEstadoUI(tarjeta, idColumna) {
  const actionContainer = tarjeta.querySelector(".action-container");
  if (!actionContainer) return;

  if (idColumna === "col-recibido" || idColumna === "col-lavado") {
    actionContainer.innerHTML = `<button type="button" class="btn-avanzar" style="background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 4px; padding: 4px 8px; cursor: pointer; color: #2563EB;" title="Avanzar estado">▶</button>`;
  } else if (idColumna === "col-secado") {
    actionContainer.innerHTML = `<button type="button" class="btn-avanzar" style="background: #10B981; border: 1px solid #10B981; border-radius: 4px; padding: 4px 8px; cursor: pointer; color: #FFFFFF;" title="Marcar como Listo">✅</button>`;
  } else if (idColumna === "col-listo") {
    actionContainer.innerHTML = `<button type="button" class="btn-avanzar" style="background: #F59E0B; border: 1px solid #F59E0B; border-radius: 4px; padding: 4px 8px; cursor: pointer; color: #FFFFFF;" title="Entregar Ticket">📦</button>`;
  } else if (idColumna === "col-entregado") {
    actionContainer.innerHTML = `<div style="font-size: 15px; padding: 4px 6px; color: #10B981; font-weight: 700;">✔️</div>`;
    tarjeta.classList.add("locked");
    tarjeta.draggable = false;
  }

  const botonAvanzar = actionContainer.querySelector(".btn-avanzar");
  if (botonAvanzar) {
    botonAvanzar.addEventListener("click", async () => {
      const columnaActual = tarjeta.closest(".kanban-column");
      const columnaSiguiente = columnaActual
        ? columnaActual.nextElementSibling
        : null;
      if (!columnaSiguiente) return;

      // Obs #2: Si está en "Listo p/ Entr." y tiene deuda, redirigir a cobrar saldo
      const saldoPendiente = parseFloat(tarjeta.dataset.saldo) || 0;
      if (columnaSiguiente.id === "col-entregado" && saldoPendiente > 0) {
        alert(
          `⚠️ El ticket #${tarjeta.dataset.id} tiene un saldo pendiente de S/ ${saldoPendiente.toFixed(2)}.\nCobra el saldo antes de entregarlo.`,
        );
        window.location.href = `buscar_ticket.html?q=${encodeURIComponent(tarjeta.dataset.id)}`;
        return;
      }

      columnaSiguiente.appendChild(tarjeta);
      actualizarEstadoUI(tarjeta, columnaSiguiente.id);
      actualizarContadores();
      await guardarEstadoEnBD(tarjeta.dataset.id, columnaSiguiente.id);
    });
  }
}

async function guardarEstadoEnBD(idOrden, idColumna) {
  const nuevoEstado = MAPA_COLUMNA_A_ESTADO[idColumna];
  if (!nuevoEstado) return;

  try {
    await fetch(`/api/ordenes/${encodeURIComponent(idOrden)}/estado`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nuevo_estado: nuevoEstado }),
    });
  } catch (error) {
    console.error("Error al actualizar estado en BD:", error);
  }
}

function actualizarContadores() {
  document.querySelectorAll(".kanban-column").forEach((col) => {
    const contador = col.querySelector(".badge-count");
    if (contador) {
      contador.innerText = col.querySelectorAll(".kanban-card").length;
    }
  });
}

// =========================================================================
// 6. VENTANA MODAL DE TICKET IMPRIMIBLE (nueva_orden.html)
// =========================================================================
function mostrarVentanaTicket(datos) {
  const modal = document.getElementById("modal-ticket");
  if (!modal) return;

  document.getElementById("tk-codigo").innerText = `#${datos.ticket}`;
  document.getElementById("tk-fecha").innerText = datos.fecha;
  document.getElementById("tk-prioridad").innerText = datos.prioridad;
  document.getElementById("tk-cliente").innerText =
    datos.cliente.nombres || "Cliente de Mostrador";
  document.getElementById("tk-doc").innerText = datos.cliente.numero_documento
    ? `${datos.cliente.tipo_documento} ${datos.cliente.numero_documento}`
    : "-";
  document.getElementById("tk-cel").innerText = datos.cliente.celular || "-";

  document.getElementById("tk-items").innerHTML = datos.servicios
    .map(
      (item) => `
      <div class="ticket-row">
        <span>${item.descripcion}</span>
        <span>S/ ${Number(item.subtotal).toFixed(2)}</span>
      </div>
    `,
    )
    .join("");

  document.getElementById("tk-total").innerText =
    `S/ ${datos.total.toFixed(2)}`;
  document.getElementById("tk-metodo").innerText = datos.metodoPago;
  document.getElementById("tk-pagado").innerText =
    `S/ ${datos.montoPagado.toFixed(2)}`;
  document.getElementById("tk-saldo").innerText =
    `S/ ${datos.saldo.toFixed(2)}`;

  const obsBox = document.getElementById("tk-obs-box");
  if (datos.observaciones) {
    document.getElementById("tk-obs").innerText = datos.observaciones;
    obsBox.style.display = "block";
  } else {
    obsBox.style.display = "none";
  }

  document.getElementById("btn-imprimir-ticket").onclick = () => window.print();
  document.getElementById("btn-cerrar-ticket").onclick = () =>
    window.location.reload();

  modal.style.display = "flex";
}


// =========================================================================
// 7. GESTIÓN DE USUARIOS (gestionusuarios.html) - CREAR, EDITAR Y ESTADO
// =========================================================================
function inicializarGestionUsuarios() {
  const tbody = document.getElementById("tabla-usuarios-body");
  const formNuevo = document.getElementById("form-nuevo-usuario");
  if (!tbody || !formNuevo) return;

  let usuariosCache = [];

  const abrirModalEditarUsuario = (usuario) => {
    const anterior = document.getElementById("modal-editar-usuario");
    if (anterior) anterior.remove();

    const overlay = document.createElement("div");
    overlay.id = "modal-editar-usuario";
    overlay.className = "ticket-modal-overlay";
    overlay.style.display = "flex";
    overlay.style.zIndex = "10000";

    overlay.innerHTML = `
      <div class="ticket-modal-window" style="width: 420px; text-align: left;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
          <h3 style="font-size: 17px; color: #0F172A; margin: 0;">✏️ Editar Usuario</h3>
          <button type="button" id="btn-cerrar-modal-edit" style="background: none; border: none; font-size: 18px; cursor: pointer; color: #64748B;">✖</button>
        </div>

        <form id="form-editar-usuario">
          <div class="input-group">
            <label class="input-label">Nombre Completo</label>
            <input type="text" id="edit-nombres" class="input-field" value="${usuario.nombres || ""}" required>
          </div>

          <div class="input-group">
            <label class="input-label">Nombre de Usuario (Login)</label>
            <input type="text" id="edit-username" class="input-field" value="${usuario.username || ""}" required>
          </div>

          <div class="input-group">
            <label class="input-label">Nueva Contraseña (dejar vacío para no cambiar)</label>
            <input type="password" id="edit-password" class="input-field" placeholder="••••••••">
          </div>

          <div class="input-row">
            <div class="input-group" style="flex: 1;">
              <label class="input-label">Rol</label>
              <select id="edit-rol" class="select-field">
                <option value="Operario" ${usuario.rol === "Operario" ? "selected" : ""}>Operario</option>
                <option value="Administrador" ${usuario.rol === "Administrador" ? "selected" : ""}>Administrador</option>
              </select>
            </div>

            <div class="input-group" style="flex: 1;">
              <label class="input-label">Turno</label>
              <select id="edit-turno" class="select-field">
                <option value="Mañana" ${usuario.turno === "Mañana" ? "selected" : ""}>Mañana</option>
                <option value="Tarde" ${usuario.turno === "Tarde" ? "selected" : ""}>Tarde</option>
                <option value="Noche" ${usuario.turno === "Noche" ? "selected" : ""}>Noche</option>
                <option value="Full" ${usuario.turno === "Full" ? "selected" : ""}>Full</option>
              </select>
            </div>
          </div>

          <div style="display: flex; gap: 10px; margin-top: 14px;">
            <button type="button" id="btn-cancelar-edit" class="btn-secondary" style="flex: 1;">Cancelar</button>
            <button type="submit" id="btn-guardar-edit" class="btn-submit" style="flex: 1;">💾 Guardar Cambios</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(overlay);

    const cerrar = () => overlay.remove();
    document.getElementById("btn-cerrar-modal-edit").onclick = cerrar;
    document.getElementById("btn-cancelar-edit").onclick = cerrar;

    document
      .getElementById("form-editar-usuario")
      .addEventListener("submit", async (e) => {
        e.preventDefault();
        const btnGuardar = document.getElementById("btn-guardar-edit");
        btnGuardar.disabled = true;
        btnGuardar.innerText = "Guardando...";

        const payload = {
          nombres: document.getElementById("edit-nombres").value.trim(),
          username: document.getElementById("edit-username").value.trim(),
          password: document.getElementById("edit-password").value.trim(),
          rol: document.getElementById("edit-rol").value,
          turno: document.getElementById("edit-turno").value,
        };

        try {
          const resp = await fetch(`/api/usuarios/${usuario.id_usuario}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await resp.json();

          if (resp.ok && data.exito) {
            alert("✅ " + data.mensaje);
            cerrar();
            cargarUsuarios();
          } else {
            alert("❌ " + (data.mensaje || "No se pudo actualizar el usuario."));
            btnGuardar.disabled = false;
            btnGuardar.innerText = "💾 Guardar Cambios";
          }
        } catch (err) {
          console.error("Error al editar usuario:", err);
          alert("❌ Error de conexión con el servidor.");
          btnGuardar.disabled = false;
          btnGuardar.innerText = "💾 Guardar Cambios";
        }
      });
  };

  const cargarUsuarios = async () => {
    try {
      const resp = await fetch("/api/usuarios");
      const usuarios = await resp.json();
      usuariosCache = usuarios;

      const contador = document.getElementById("contador-usuarios");
      if (contador) {
        contador.innerText = `${usuarios.length} registros totales`;
      }

      tbody.innerHTML = usuarios
        .map((u) => {
          const estiloTexto = u.activo
            ? "color: var(--text-main);"
            : "color: var(--text-muted);";
          const badge = u.activo
            ? '<span class="status-active">Activo</span>'
            : '<span class="status-inactive">Inactivo</span>';
          const textoBtn = u.activo ? "Desactivar" : "Reactivar";

          return `
            <tr>
              <td style="font-weight: 700; ${estiloTexto}">${u.nombres}</td>
              <td style="${estiloTexto}">${u.username}</td>
              <td style="${estiloTexto}">${u.rol} - ${u.turno}</td>
              <td>${badge}</td>
              <td>
                <div style="display: flex; gap: 6px;">
                  <button type="button" class="btn-secondary btn-editar-usuario" data-id="${u.id_usuario}" style="padding: 6px 10px;">
                    ✏️ Editar
                  </button>
                  <button type="button" class="btn-secondary btn-toggle-usuario" data-id="${u.id_usuario}" style="padding: 6px 10px;">
                    ${textoBtn}
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("");

      tbody.querySelectorAll(".btn-editar-usuario").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.id);
          const usuario = usuariosCache.find((u) => Number(u.id_usuario) === id);
          if (usuario) abrirModalEditarUsuario(usuario);
        });
      });

      tbody.querySelectorAll(".btn-toggle-usuario").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            const respToggle = await fetch(`/api/usuarios/${id}/estado`, {
              method: "PUT",
            });
            if (respToggle.ok) {
              cargarUsuarios();
            }
          } catch (err) {
            console.error("Error al actualizar usuario:", err);
          }
        });
      });
    } catch (error) {
      console.error("Error al cargar usuarios:", error);
    }
  };

  formNuevo.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      nombres: document.getElementById("user-nombres").value.trim(),
      username: document.getElementById("user-username").value.trim(),
      password: document.getElementById("user-password").value.trim(),
      rol: document.getElementById("user-rol").value,
      turno: document.getElementById("user-turno").value,
    };

    try {
      const resp = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await resp.json();
      if (resp.ok && data.exito) {
        alert("✅ " + data.mensaje);
        formNuevo.reset();
        document.getElementById("user-password").value = "123456";
        cargarUsuarios();
      } else {
        alert("❌ " + (data.mensaje || "No se pudo crear el usuario."));
      }
    } catch (error) {
      console.error("Error al crear usuario:", error);
      alert("❌ Error de conexión con el servidor.");
    }
  });

  cargarUsuarios();
}

// =========================================================================
// 8. GESTIÓN DE TARIFAS (tarifas.html) Y TARIFA RÁPIDA (admin.html)
// =========================================================================
function inicializarTarifas() {
  const btnGuardar = document.getElementById("btn-guardar-tarifas");
  if (!btnGuardar) return;

  const campos = {
    lavado_estandar: document.getElementById("tarifa-lavado-estandar"),
    solo_lavado: document.getElementById("tarifa-solo-lavado"),
    ropa_cama: document.getElementById("tarifa-ropa-cama"),
    terno: document.getElementById("tarifa-terno"),
    bolsa: document.getElementById("tarifa-bolsa"),
  };

  fetch("/api/tarifas")
    .then((r) => r.json())
    .then((data) => {
      Object.entries(campos).forEach(([clave, input]) => {
        if (input && data[clave] !== undefined) {
          input.value = Number(data[clave]).toFixed(2);
        }
      });
    })
    .catch((err) => console.error("Error al cargar tarifas:", err));

  btnGuardar.addEventListener("click", async () => {
    const tarifas = {};
    Object.entries(campos).forEach(([clave, input]) => {
      if (input) tarifas[clave] = parseFloat(input.value) || 0;
    });

    btnGuardar.disabled = true;
    btnGuardar.innerText = "Guardando...";

    try {
      const resp = await fetch("/api/tarifas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarifas }),
      });
      const data = await resp.json();
      if (resp.ok && data.exito) {
        alert("✅ " + data.mensaje);
      } else {
        alert("❌ " + (data.mensaje || "No se pudieron guardar las tarifas."));
      }
    } catch (error) {
      console.error("Error al guardar tarifas:", error);
      alert("❌ Error de conexión con el servidor.");
    } finally {
      btnGuardar.disabled = false;
      btnGuardar.innerText = "💾 Guardar Todos los Cambios";
    }
  });
}

function inicializarTarifaRapidaAdmin() {
  const inputRapida = document.getElementById("input-tarifa-rapida");
  const btnRapida = document.getElementById("btn-actualizar-tarifa-rapida");
  if (!inputRapida || !btnRapida) return;

  fetch("/api/tarifas")
    .then((r) => r.json())
    .then((data) => {
      if (data.lavado_estandar !== undefined) {
        inputRapida.value = Number(data.lavado_estandar).toFixed(2);
      }
    })
    .catch((err) => console.error("Error al cargar tarifa rápida:", err));

  btnRapida.addEventListener("click", async () => {
    const precio = parseFloat(inputRapida.value);
    if (Number.isNaN(precio) || precio < 0) {
      alert("⚠️ Ingrese un precio válido.");
      return;
    }

    try {
      const resp = await fetch("/api/tarifas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarifas: { lavado_estandar: precio } }),
      });
      const data = await resp.json();
      if (resp.ok && data.exito) {
        alert(
          "✅ Tarifa de Lavado al Peso actualizada a S/ " + precio.toFixed(2),
        );
      } else {
        alert("❌ " + (data.mensaje || "No se pudo actualizar."));
      }
    } catch (error) {
      console.error("Error al actualizar tarifa rápida:", error);
      alert("❌ Error de conexión con el servidor.");
    }
  });
}

// =========================================================================
// 9. APERTURA OBLIGATORIA DE TURNO + CAJA INDIVIDUAL POR USUARIO
// =========================================================================
async function verificarAperturaTurno() {
  const ruta = window.location.pathname;
  if (
    ruta.includes("index.html") ||
    ruta === "/" ||
    ruta.includes("admin.html") ||
    ruta.includes("tarifas.html") ||
    ruta.includes("gestionusuarios.html")
  ) {
    return;
  }

  const sesionRaw = localStorage.getItem("aquaclean_user");
  if (!sesionRaw) return;
  const usuario = JSON.parse(sesionRaw);

  // El Administrador puede entrar a vistas operativas sin aperturar caja
  if (usuario.rol === "Administrador") return;

  try {
    const resp = await fetch(`/api/caja/turno-activo/${usuario.id_usuario}`);
    if (!resp.ok) {
      console.error("Error al consultar turno activo:", resp.status);
      return;
    }
    const data = await resp.json();
    if (!data.abierto) {
      mostrarModalAperturaTurno(usuario);
    }
  } catch (err) {
    console.error("Error al verificar apertura de turno:", err);
  }
}

function mostrarModalAperturaTurno(usuario) {
  if (document.getElementById("modal-apertura-turno")) return;

  const overlay = document.createElement("div");
  overlay.id = "modal-apertura-turno";
  overlay.className = "ticket-modal-overlay";
  overlay.style.display = "flex";
  overlay.style.zIndex = "10000";

  overlay.innerHTML = `
    <div class="ticket-modal-window" style="width: 380px;">
      <div style="text-align: center; margin-bottom: 16px;">
        <img src="imagenes/logo.png" alt="Logo AquaClean" class="ticket-logo">
        <h3 style="font-size: 18px; color: #0F172A; margin-top: 4px;">Apertura Obligatoria de Caja</h3>
        <p style="font-size: 12px; color: #64748B; margin-top: 6px; line-height: 1.5;">
          Hola <b>${usuario.nombres}</b> (${usuario.rol}).<br>
          Ingresa el efectivo inicial en gaveta para abrir tu turno y emitir el comprobante.
        </p>
      </div>

      <form id="form-apertura-turno">
        <div class="input-group">
          <label for="input-monto-apertura" class="input-label">Efectivo Inicial en Gaveta (S/) *</label>
          <input type="number" id="input-monto-apertura" class="input-field" placeholder="Ej. 50.00" min="0" step="0.10" required style="font-size: 22px; font-weight: 800; text-align: center;">
        </div>

        <button type="submit" id="btn-confirmar-apertura" class="btn-submit">✅ Abrir Turno e Imprimir Ticket</button>
      </form>
    </div>
  `;

  document.body.appendChild(overlay);
  const inputMonto = document.getElementById("input-monto-apertura");
  inputMonto.focus();

  document
    .getElementById("form-apertura-turno")
    .addEventListener("submit", async (e) => {
      e.preventDefault();

      const rawVal = inputMonto.value.trim();
      const monto = parseFloat(rawVal);
      if (rawVal === "" || Number.isNaN(monto) || monto < 0) {
        alert(
          "⚠️ Debe ingresar el monto de apertura en efectivo (mínimo 0.00).",
        );
        inputMonto.focus();
        return;
      }

      const btn = document.getElementById("btn-confirmar-apertura");
      btn.disabled = true;
      btn.innerText = "Registrando apertura...";

      try {
        const resp = await fetch("/api/caja/abrir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id_usuario: usuario.id_usuario,
            monto_apertura: monto,
          }),
        });
        const data = await resp.json();

        if (resp.ok && data.exito) {
          overlay.remove();
          mostrarTicketAperturaTurno(usuario, data.turno);
        } else {
          alert("❌ " + (data.mensaje || "No se pudo abrir el turno."));
          btn.disabled = false;
          btn.innerText = "✅ Abrir Turno e Imprimir Ticket";
        }
      } catch (err) {
        console.error("Error al abrir turno:", err);
        alert("❌ Error de conexión con el servidor.");
        btn.disabled = false;
        btn.innerText = "✅ Abrir Turno e Imprimir Ticket";
      }
    });
}

function mostrarTicketAperturaTurno(usuario, turno) {
  const ahora = new Date(turno.fecha_apertura || Date.now());
  const diaSemana = ahora.toLocaleDateString("es-PE", { weekday: "long" });
  const fecha = ahora.toLocaleDateString("es-PE");
  const hora = ahora.toLocaleTimeString("es-PE");

  const overlay = document.createElement("div");
  overlay.className = "ticket-modal-overlay";
  overlay.style.display = "flex";
  overlay.style.zIndex = "10000";

  overlay.innerHTML = `
    <div class="ticket-modal-window">
      <div class="ticket-paper">
        <div class="ticket-header">
          <img src="imagenes/logo.png" alt="Logo AquaClean" class="ticket-logo">
          <div class="ticket-company">AQUACLEAN LAVANDERÍA</div>
          <div class="ticket-subinfo">COMPROBANTE DE APERTURA DE TURNO</div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span><b>TURNO N°:</b></span><span>#${turno.id_turno}</span></div>
          <div class="ticket-row"><span>Día:</span><span style="text-transform: capitalize;">${diaSemana}</span></div>
          <div class="ticket-row"><span>Fecha:</span><span>${fecha}</span></div>
          <div class="ticket-row"><span>Hora:</span><span>${hora}</span></div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span>Usuario:</span><span>${usuario.nombres}</span></div>
          <div class="ticket-row"><span>Cargo:</span><span>${usuario.rol}</span></div>
          <div class="ticket-row"><span>Horario:</span><span>${usuario.turno}</span></div>
        </div>

        <div class="ticket-section">
          <div class="ticket-total-row">
            <span>MONTO APERTURA:</span>
            <span>S/ ${Number(turno.monto_apertura).toFixed(2)}</span>
          </div>
        </div>

        <div class="ticket-footer">
          Firma del Operario: ___________________<br><br>
          <b>Inicio de turno registrado en AquaClean OS</b>
        </div>
      </div>

      <div class="ticket-modal-actions">
        <button type="button" id="btn-imp-apertura" class="btn-submit" style="flex: 1;">🖨️ Imprimir</button>
        <button type="button" id="btn-ok-apertura" class="btn-secondary" style="flex: 1;">✅ Empezar Turno</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  document.getElementById("btn-imp-apertura").onclick = () => window.print();
  document.getElementById("btn-ok-apertura").onclick = () => {
    overlay.remove();
    if (window.location.pathname.includes("caja.html")) {
      window.location.reload();
    }
  };

  setTimeout(() => window.print(), 350);
}

function mostrarTicketCierreTurno(usuario, datos) {
  const ahora = new Date();
  const diaSemana = ahora.toLocaleDateString("es-PE", { weekday: "long" });
  const overlay = document.createElement("div");
  overlay.className = "ticket-modal-overlay";
  overlay.style.display = "flex";
  overlay.style.zIndex = "10000";

  overlay.innerHTML = `
    <div class="ticket-modal-window">
      <div class="ticket-paper">
        <div class="ticket-header">
          <img src="imagenes/logo.png" alt="Logo AquaClean" class="ticket-logo">
          <div class="ticket-company">AQUACLEAN LAVANDERÍA</div>
          <div class="ticket-subinfo">REPORTE DE CIERRE DE TURNO</div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span><b>TURNO N°:</b></span><span>#${datos.id_turno}</span></div>
          <div class="ticket-row"><span>Día:</span><span style="text-transform: capitalize;">${diaSemana}</span></div>
          <div class="ticket-row"><span>Cierre:</span><span>${ahora.toLocaleString("es-PE")}</span></div>
          <div class="ticket-row"><span>Operario:</span><span>${usuario.nombres} (${usuario.rol})</span></div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span>Apertura inicial:</span><span>S/ ${Number(datos.apertura || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Cobros Recepción (50%/100%):</span><span>S/ ${Number(datos.total_recepciones || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Cobros Entregas (Saldos):</span><span>S/ ${Number(datos.total_entregas || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span><b>Total Ingresos Turno:</b></span><span><b>S/ ${Number(datos.total_ingresos || 0).toFixed(2)}</b></span></div>
          <div class="ticket-row"><span>Egresos / Gastos:</span><span>- S/ ${Number(datos.total_egresos || 0).toFixed(2)}</span></div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span>Efectivo (Ventas):</span><span>S/ ${Number(datos.efectivo_ventas || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Yape / Plin:</span><span>S/ ${Number(datos.yape_plin || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Tarjetas (POS):</span><span>S/ ${Number(datos.tarjetas || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Transferencias:</span><span>S/ ${Number(datos.transferencias || 0).toFixed(2)}</span></div>
        </div>

        <div class="ticket-section">
          <div class="ticket-row"><span>Efectivo Esperado:</span><span>S/ ${Number(datos.efectivo_gaveta || 0).toFixed(2)}</span></div>
          <div class="ticket-row"><span>Efectivo Contado:</span><span>S/ ${Number(datos.efectivo_contado || 0).toFixed(2)}</span></div>
          <div class="ticket-total-row"><span>DESCUADRE:</span><span>S/ ${Number(datos.diferencia || 0).toFixed(2)}</span></div>
        </div>

        <div class="ticket-footer">
          Firma del Operario: ___________________<br><br>
          <b>Turno cerrado en AquaClean OS</b>
        </div>
      </div>

      <div class="ticket-modal-actions">
        <button type="button" id="btn-imp-cierre" class="btn-submit" style="flex: 1;">🖨️ Imprimir</button>
        <button type="button" id="btn-salir-cierre" class="btn-secondary" style="flex: 1;">🚪 Cerrar Sesión</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  document.getElementById("btn-imp-cierre").onclick = () => window.print();
  document.getElementById("btn-salir-cierre").onclick = () => {
    localStorage.removeItem("aquaclean_user");
    window.location.href = "index.html";
  };

  setTimeout(() => window.print(), 350);
}

function inicializarCaja() {
  const kpiIngresos = document.getElementById("kpi-ingresos");
  if (!kpiIngresos) return;

  const sesion = JSON.parse(localStorage.getItem("aquaclean_user") || "{}");
  const idUsuario = sesion.id_usuario || 1;

  const fechaBox = document.getElementById("caja-fecha-hoy");
  if (fechaBox) {
    fechaBox.innerText =
      "📅 " +
      new Date().toLocaleDateString("es-PE", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  }

  let resumenActual = {
    turno_abierto: false,
    id_turno: null,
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
  };

  const inputContado = document.getElementById("input-efectivo-contado");
  const boxDiferencia = document.getElementById("box-diferencia");
  const valorDiferencia = document.getElementById("valor-diferencia");

  const recalcularDescuadre = () => {
    const contado = parseFloat(inputContado.value) || 0;
    const diff = +(contado - resumenActual.efectivo_gaveta).toFixed(2);
    valorDiferencia.innerText = `S/ ${diff.toFixed(2)}`;

    if (Math.abs(diff) < 0.01) {
      boxDiferencia.style.background = "#D1FAE5";
      boxDiferencia.style.color = "#065F46";
    } else if (diff < 0) {
      boxDiferencia.style.background = "#FEE2E2";
      boxDiferencia.style.color = "#991B1B";
    } else {
      boxDiferencia.style.background = "#FEF3C7";
      boxDiferencia.style.color = "#92400E";
    }
  };

  const cargarResumenCaja = async () => {
    try {
      const resp = await fetch(`/api/caja/resumen/${idUsuario}`);
      const data = await resp.json();
      resumenActual = data;

      document.getElementById("kpi-ingresos").innerText =
        `S/ ${Number(data.total_ingresos).toFixed(2)}`;
      document.getElementById("kpi-egresos").innerText =
        `- S/ ${Number(data.total_egresos).toFixed(2)}`;
      document.getElementById("kpi-gaveta").innerText =
        `S/ ${Number(data.efectivo_gaveta).toFixed(2)}`;
      document.getElementById("caja-num-transacciones").innerText =
        `${data.transacciones} transacciones en tu turno`;

      document.getElementById("pago-efectivo").innerText =
        `S/ ${Number(data.efectivo_ventas).toFixed(2)}`;
      document.getElementById("pago-apertura").innerText =
        `S/ ${Number(data.apertura).toFixed(2)}`;
      document.getElementById("pago-yape").innerText =
        `S/ ${Number(data.yape_plin).toFixed(2)}`;
      document.getElementById("pago-tarjeta").innerText =
        `S/ ${Number(data.tarjetas).toFixed(2)}`;

      const elTransf = document.getElementById("pago-transferencia");
      if (elTransf) {
        elTransf.innerText = `S/ ${Number(data.transferencias || 0).toFixed(2)}`;
      }

      document.getElementById("efectivo-sistema").innerText =
        `S/ ${Number(data.efectivo_gaveta).toFixed(2)}`;

      const elRec = document.getElementById("pago-recepciones");
      const elEnt = document.getElementById("pago-entregas");
      if (elRec)
        elRec.innerText = `S/ ${Number(data.total_recepciones).toFixed(2)}`;
      if (elEnt)
        elEnt.innerText = `S/ ${Number(data.total_entregas).toFixed(2)}`;

      inputContado.value = Number(data.efectivo_gaveta).toFixed(2);
      recalcularDescuadre();
    } catch (error) {
      console.error("Error al cargar resumen de caja:", error);
    }
  };

  if (inputContado) {
    inputContado.addEventListener("input", recalcularDescuadre);
  }

  const btnGasto = document.getElementById("btn-registrar-gasto");
  if (btnGasto) {
    btnGasto.addEventListener("click", async () => {
      const concepto = prompt(
        "Concepto del gasto o retiro (ej. Detergente, Bolsas):",
      );
      if (!concepto || !concepto.trim()) return;

      const montoStr = prompt("Monto en Soles (ej. 15.50):");
      const monto = parseFloat(montoStr);
      if (Number.isNaN(monto) || monto <= 0) {
        alert("⚠️ Ingrese un monto válido mayor a 0.");
        return;
      }

      try {
        const resp = await fetch("/api/caja/gasto", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            concepto: concepto.trim(),
            monto,
            id_usuario: idUsuario,
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.exito) {
          alert("✅ " + data.mensaje);
          cargarResumenCaja();
        } else {
          alert("❌ " + (data.mensaje || "No se pudo registrar el gasto."));
        }
      } catch (err) {
        console.error("Error al registrar gasto:", err);
        alert("❌ Error de conexión con el servidor.");
      }
    });
  }

  const btnCerrar = document.getElementById("btn-cerrar-turno");
  if (btnCerrar) {
    btnCerrar.addEventListener("click", async () => {
      if (!resumenActual.turno_abierto) {
        alert("⚠️ No tienes un turno abierto.");
        return;
      }

      const contado = parseFloat(inputContado.value) || 0;
      const diferencia = +(contado - resumenActual.efectivo_gaveta).toFixed(2);
      const confirmado = confirm(
        `¿Confirmas el cierre de tu turno #${resumenActual.id_turno}?\nEfectivo contado: S/ ${contado.toFixed(2)}\nDiferencia: S/ ${diferencia.toFixed(2)}`,
      );
      if (!confirmado) return;

      try {
        const resp = await fetch("/api/caja/cerrar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id_turno: resumenActual.id_turno,
            id_usuario: idUsuario,
            total_ingresos: resumenActual.total_ingresos,
            total_egresos: resumenActual.total_egresos,
            efectivo_sistema: resumenActual.efectivo_gaveta,
            efectivo_contado: contado,
            diferencia,
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.exito) {
          mostrarTicketCierreTurno(sesion, {
            ...resumenActual,
            efectivo_contado: contado,
            diferencia,
          });
        } else {
          alert("❌ " + (data.mensaje || "No se pudo cerrar el turno."));
        }
      } catch (err) {
        console.error("Error al cerrar turno:", err);
        alert("❌ Error de conexión con el servidor.");
      }
    });
  }

  cargarResumenCaja();
}

// =========================================================================
// 10. AUDITORÍA GLOBAL, FILTROS, ANULADOS Y EXPORTAR EXCEL (admin.html)
// =========================================================================
function inicializarAuditoriaAdmin() {
  const tbody = document.getElementById("tabla-auditoria-body");
  if (!tbody) return;

  const inputDesde = document.getElementById("filtro-fecha-desde");
  const inputHasta = document.getElementById("filtro-fecha-hasta");
  const selectTurno = document.getElementById("filtro-turno");
  const selectOperario = document.getElementById("filtro-operario");
  const btnLimpiar = document.getElementById("btn-limpiar-filtros");
  const btnExportarFiltrado = document.getElementById("btn-exportar-filtrado");
  const btnExportarGeneral = document.getElementById("btn-exportar-excel");

  let todosLosTickets = [];
  let ticketsFiltrados = [];

  const obtenerFechaLocalYMD = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const extraerInfoAnulacion = (obs, fechaFallback) => {
    // Formato nuevo: [ANULADO|dd/mm/yyyy, hh:mm:ss|motivo]
    const matchNuevo = (obs || "").match(/\[ANULADO\|([^|]+)\|([^\]]+)\]/);
    if (matchNuevo) {
      return { fechaHora: matchNuevo[1].trim(), motivo: matchNuevo[2].trim() };
    }
    // Formato anterior: [ANULADO: motivo]
    const matchViejo = (obs || "").match(/\[ANULADO:\s*([^\]]+)\]/);
    return {
      fechaHora: fechaFallback
        ? new Date(fechaFallback).toLocaleString("es-PE")
        : "-",
      motivo: matchViejo ? matchViejo[1].trim() : "Sin justificación registrada",
    };
  };

  const renderizarTablaProcesados = () => {
    if (ticketsFiltrados.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #64748B; padding: 18px;">No hay tickets que coincidan con los filtros seleccionados.</td></tr>`;
      return;
    }

    tbody.innerHTML = ticketsFiltrados
      .map((t) => {
        const fecha = t.fecha_recepcion
          ? new Date(t.fecha_recepcion).toLocaleString("es-PE")
          : "-";

        return `
          <tr>
            <td style="font-weight: 700; color: var(--color-primary);">#${t.id_orden}</td>
            <td>${fecha}</td>
            <td>
              <div style="font-weight: 600;">${t.operario}</div>
              <div style="font-size: 11px; color: #64748B;">Turno ${t.turno}</div>
            </td>
            <td style="font-weight: 600;">S/ ${Number(t.total).toFixed(2)}</td>
            <td>
              <button type="button" class="btn-danger btn-anular-ticket" data-id="${t.id_orden}">Anular</button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll(".btn-anular-ticket").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idOrden = btn.dataset.id;
        const motivo = prompt(
          `Ingrese la justificación para anular el ticket #${idOrden}:`,
        );
        if (!motivo || !motivo.trim()) return;

        try {
          const respAnular = await fetch(
            `/api/admin/anular/${encodeURIComponent(idOrden)}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ motivo: motivo.trim() }),
            },
          );
          const resData = await respAnular.json();
          if (respAnular.ok && resData.exito) {
            alert("✅ " + resData.mensaje);
            cargarAuditoria();
          } else {
            alert("❌ " + (resData.mensaje || "No se pudo anular."));
          }
        } catch (err) {
          console.error("Error al anular ticket:", err);
          alert("❌ Error de conexión con el servidor.");
        }
      });
    });
  };

  const renderizarAnulados = () => {
    const contenedor = document.getElementById("lista-tickets-anulados");
    const contador = document.getElementById("contador-anulados");
    if (!contenedor) return;

    const anulados = todosLosTickets.filter(
      (t) => t.estado_kanban === "Anulado",
    );
    if (contador) {
      contador.innerText = `${anulados.length} ${anulados.length === 1 ? "anulado" : "anulados"}`;
    }

    if (anulados.length === 0) {
      contenedor.innerHTML = `<div style="font-size: 13px; color: #64748B; text-align: center; padding: 12px;">No hay tickets anulados.</div>`;
      return;
    }

    contenedor.innerHTML = anulados
      .map((t) => {
        const info = extraerInfoAnulacion(t.observaciones, t.fecha_recepcion);
        return `
          <div class="anulado-item">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-weight: 800; color: #991B1B;">#${t.id_orden} • ${t.cliente}</span>
              <span style="font-size: 12px; font-weight: 700; color: #DC2626;">S/ ${Number(t.total).toFixed(2)}</span>
            </div>
            <div style="font-size: 12px; color: #7F1D1D; margin-bottom: 4px;">
              <b>Justificación:</b> ${info.motivo}
            </div>
            <div style="font-size: 11px; color: #64748B; display: flex; justify-content: space-between;">
              <span>📅 ${info.fechaHora}</span>
              <span>Operario: ${t.operario}</span>
            </div>
          </div>
        `;
      })
      .join("");
  };

  const aplicarFiltros = () => {
    const desde = inputDesde ? inputDesde.value : "";
    const hasta = inputHasta ? inputHasta.value : "";
    const turno = selectTurno ? selectTurno.value.toLowerCase() : "";
    const operario = selectOperario ? selectOperario.value.toLowerCase() : "";

    ticketsFiltrados = todosLosTickets.filter((t) => {
      if (t.estado_kanban === "Anulado") return false;

      const fechaTicket = obtenerFechaLocalYMD(t.fecha_recepcion);
      if (desde && fechaTicket < desde) return false;
      if (hasta && fechaTicket > hasta) return false;
      if (turno && (t.turno || "").toLowerCase() !== turno) return false;
      if (operario && (t.operario || "").toLowerCase() !== operario)
        return false;

      return true;
    });

    renderizarTablaProcesados();
  };

  const exportarCSV = (lista, sufijo) => {
    if (!lista || lista.length === 0) {
      alert("⚠️ No hay registros para exportar.");
      return;
    }

    const encabezados = [
      "Ticket",
      "Fecha",
      "Cliente",
      "Operario",
      "Turno",
      "Estado",
      "Total",
      "Saldo",
      "Observaciones",
    ];
    const filas = lista.map((t) => [
      t.id_orden,
      new Date(t.fecha_recepcion).toLocaleString("es-PE"),
      `"${(t.cliente || "").replace(/"/g, '""')}"`,
      `"${(t.operario || "").replace(/"/g, '""')}"`,
      `"${(t.turno || "").replace(/"/g, '""')}"`,
      t.estado_kanban,
      Number(t.total).toFixed(2),
      Number(t.saldo).toFixed(2),
      `"${(t.observaciones || "").replace(/"/g, '""')}"`,
    ]);

    const csv =
      "\uFEFF" +
      [encabezados.join(","), ...filas.map((f) => f.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `reporte_aquaclean_${sufijo}_${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const cargarAuditoria = async () => {
    try {
      const resp = await fetch("/api/admin/auditoria");
      const data = await resp.json();
      todosLosTickets = data.tickets || [];

      // Poblar selector de operarios
      if (selectOperario && Array.isArray(data.operarios)) {
        const valorActual = selectOperario.value;
        selectOperario.innerHTML =
          `<option value="">Todos los operarios</option>` +
          data.operarios
            .map(
              (op) => `<option value="${op.nombres}">${op.nombres}</option>`,
            )
            .join("");
        selectOperario.value = valorActual;
      }

      // Renderizar operarios activos (con scroll automático si supera 3)
      const listaOperarios = document.getElementById("lista-operarios-activos");
      if (listaOperarios && Array.isArray(data.operarios)) {
        listaOperarios.innerHTML = data.operarios
          .map(
            (op) => `
            <div class="user-list-item">
              <div>
                <div class="user-info-name">
                  <span class="status-dot" style="background-color: ${op.activo ? "var(--color-success)" : "#94A3B8"};"></span>
                  ${op.nombres}
                </div>
                <div class="user-info-role">${op.rol} (${op.turno})</div>
              </div>
            </div>
          `,
          )
          .join("");
      }

      aplicarFiltros();
      renderizarAnulados();
    } catch (error) {
      console.error("Error al cargar auditoría:", error);
    }
  };

  [inputDesde, inputHasta, selectTurno, selectOperario].forEach((el) => {
    if (el) el.addEventListener("change", aplicarFiltros);
  });

  if (btnLimpiar) {
    btnLimpiar.addEventListener("click", () => {
      if (inputDesde) inputDesde.value = "";
      if (inputHasta) inputHasta.value = "";
      if (selectTurno) selectTurno.value = "";
      if (selectOperario) selectOperario.value = "";
      aplicarFiltros();
    });
  }

  if (btnExportarFiltrado) {
    btnExportarFiltrado.addEventListener("click", () =>
      exportarCSV(ticketsFiltrados, "filtrado"),
    );
  }

  if (btnExportarGeneral) {
    btnExportarGeneral.addEventListener("click", () =>
      exportarCSV(todosLosTickets, "general"),
    );
  }

  cargarAuditoria();
}
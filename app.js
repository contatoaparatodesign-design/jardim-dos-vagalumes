// ============================================================
// JARDIM DOS VAGALUMES — lógica principal
//
// Os dados ficam no Firebase Firestore, compartilhados: o que você cadastra
// aparece pra todos os visitantes. A configuração fica em firebase-config.js
// (o único arquivo que você edita) e as regras de acesso em firestore-rules.txt.
//
// Leitura: liberada pra todo mundo, e ao vivo — quem estiver com a página
// aberta vê o Ponto de Luz novo acender sem recarregar.
// Escrita: só pra você, autenticado por e-mail e senha no Firebase Auth.
// ============================================================

// Mapa em modo noturno (CARTO Dark Matter, gratuito, sem chave de API).
// Se esse serviço ficar indisponível, troque a URL abaixo por
// "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" (tiles claros padrão).
const TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

// Nomes das coleções no Firestore
const COL_PONTOS = "pontos"; // catálogo: as luminárias
const COL_LARES = "lares";   // marcas acesas no mapa

// Tamanho máximo da imagem depois de comprimida, em pixels do lado maior.
// Imagem grande estoura o limite de 1 MB por registro do Firestore, então
// tudo que entra por upload é reduzido aqui antes de ser salvo.
const IMG_MAX_LADO = 600;
const IMG_QUALIDADE = 0.75;

// ---------- helpers ----------
function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return [...root.querySelectorAll(sel)]; }
function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str ?? "";
  return d.innerHTML;
}
function openModal(id) { const el = $("#" + id); if (el) el.classList.remove("hidden"); }
function closeModal(id) {
  const el = $("#" + id);
  if (el) el.classList.add("hidden");
  if (id === "modal-sale") resetSaleForm();
  if (id === "modal-products") resetProductForm();
}
function modalAberto(id) {
  const el = $("#" + id);
  return el && !el.classList.contains("hidden");
}

// ============================================================
// FIREBASE
// ============================================================
let db = null;
let auth = null;
let firebaseReady = false;

function mostrarErroFatal(titulo, texto) {
  const alvo = $("#map");
  if (!alvo) return;
  alvo.innerHTML = `
    <div style="height:100%;display:flex;align-items:center;justify-content:center;padding:24px;">
      <div style="max-width:400px;background:#FBF9F3;border:1px solid rgba(22,33,44,0.14);border-radius:4px;padding:20px 22px;font-family:Inter,sans-serif;">
        <strong style="display:block;margin-bottom:6px;color:#A1432E;">${escapeHtml(titulo)}</strong>
        <p style="font-size:13px;color:#2A3B4C;line-height:1.5;margin:0;">${texto}</p>
      </div>
    </div>`;
}

function initFirebase() {
  try {
    if (!window.FB) {
      throw new Error("biblioteca");
    }
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey || String(cfg.apiKey).indexOf("COLE") === 0) {
      throw new Error("config");
    }
    const app = FB.initializeApp(cfg);
    db = FB.getFirestore(app);
    auth = FB.getAuth(app);
    firebaseReady = true;
    return true;
  } catch (err) {
    console.error("Firebase não inicializou:", err);
    if (err.message === "config") {
      mostrarErroFatal(
        "Falta configurar o Firebase",
        "O arquivo <code>firebase-config.js</code> ainda está com os valores de exemplo. " +
        "Cole ali o bloco de configuração do seu projeto no console do Firebase."
      );
    } else {
      mostrarErroFatal(
        "Não foi possível carregar o Firebase",
        "O arquivo <code>vendor/firebase-bundle.js</code> não carregou. Confira se a pasta " +
        "<code>vendor/</code> foi publicada junto com o resto do site."
      );
    }
    return false;
  }
}

// ---------- cache local dos dados ----------
// O Firestore avisa quando algo muda; guardamos o resultado aqui pra que o
// resto do código continue lendo os dados de forma simples e imediata.
let cacheProdutos = [];
let cacheLares = [];
let carregouProdutos = false;
let carregouLares = false;

function getProducts() { return cacheProdutos; }
function getSales() { return cacheLares; }

function escutarDados() {
  // Catálogo
  FB.onSnapshot(
    FB.query(FB.collection(db, COL_PONTOS), FB.orderBy("nome")),
    (snap) => {
      cacheProdutos = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          name: v.nome || "(sem nome)",
          imageUrl: v.imagem || "",
          description: v.descricao || "",
        };
      });
      carregouProdutos = true;
      renderSales();
      if (modalAberto("modal-products")) renderProductList();
      if (modalAberto("modal-sale")) populateProductSelect();
    },
    (err) => erroDeLeitura(err)
  );

  // Marcas no mapa
  FB.onSnapshot(
    FB.collection(db, COL_LARES),
    (snap) => {
      cacheLares = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          productId: v.pontoId || "",
          lat: typeof v.lat === "number" ? v.lat : 0,
          lng: typeof v.lng === "number" ? v.lng : 0,
          address: v.endereco || "",
          date: v.data || "",
        };
      });
      carregouLares = true;
      renderSales();
      if (modalAberto("modal-products")) renderProductList();
    },
    (err) => erroDeLeitura(err)
  );
}

function erroDeLeitura(err) {
  console.error("Erro ao ler o Firestore:", err);
  mostrarErroFatal(
    "Não foi possível ler os dados",
    "O Firestore recusou a leitura. Verifique se o banco foi criado e se as regras " +
    "de segurança do arquivo <code>firestore-rules.txt</code> foram publicadas. " +
    "O erro técnico completo está no console do navegador (F12)."
  );
}

// ---------- escritas (só admin) ----------
async function criarLar(dados) {
  await FB.addDoc(FB.collection(db, COL_LARES), {
    pontoId: dados.productId,
    lat: dados.lat,
    lng: dados.lng,
    endereco: dados.address,
    data: dados.date,
    criadoEm: FB.serverTimestamp(),
  });
}
async function apagarLar(id) {
  await FB.deleteDoc(FB.doc(db, COL_LARES, id));
}
async function salvarPonto(id, dados) {
  const payload = {
    nome: dados.name,
    imagem: dados.imageUrl,
    descricao: dados.description,
  };
  if (id) {
    await FB.setDoc(FB.doc(db, COL_PONTOS, id), payload, { merge: true });
  } else {
    payload.criadoEm = FB.serverTimestamp();
    await FB.addDoc(FB.collection(db, COL_PONTOS), payload);
  }
}
async function apagarPonto(id) {
  await FB.deleteDoc(FB.doc(db, COL_PONTOS, id));
}

// ============================================================
// ADMIN (Firebase Auth)
// ============================================================
function isAdmin() {
  return !!(auth && auth.currentUser);
}
function refreshAdminUI() {
  const admin = isAdmin();
  if ($("#btn-login")) $("#btn-login").classList.toggle("hidden", admin);
  if ($("#btn-products")) $("#btn-products").classList.toggle("hidden", !admin);
  if ($("#btn-logout")) $("#btn-logout").classList.toggle("hidden", !admin);
  if ($("#fab-add-sale")) $("#fab-add-sale").classList.toggle("hidden", !admin);
  renderSales(); // os popups mostram/ocultam o botão de apagar
}

if ($("#btn-login")) $("#btn-login").addEventListener("click", () => openModal("modal-login"));
if ($("#btn-logout")) {
  $("#btn-logout").addEventListener("click", async () => {
    try { await FB.signOut(auth); } catch (err) { console.error(err); }
  });
}
$all('[data-close="modal-login"]').forEach((b) =>
  b.addEventListener("click", () => closeModal("modal-login"))
);

if ($("#form-login")) {
  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erro = $("#login-error");
    const botao = $("#form-login button[type=submit]");
    if (!firebaseReady) {
      erro.textContent = "O Firebase não está configurado. Veja o aviso na tela principal.";
      erro.classList.remove("hidden");
      return;
    }
    const email = $("#login-email").value.trim();
    const senha = $("#login-password").value;
    erro.classList.add("hidden");
    botao.disabled = true;
    botao.textContent = "Entrando...";
    try {
      await FB.signInWithEmailAndPassword(auth, email, senha);
      $("#login-password").value = "";
      closeModal("modal-login");
    } catch (err) {
      console.error("Falha no login:", err);
      const codigo = err && err.code ? err.code : "";
      erro.textContent =
        codigo.includes("invalid-credential") || codigo.includes("wrong-password") || codigo.includes("user-not-found")
          ? "E-mail ou senha incorretos."
          : codigo.includes("too-many-requests")
          ? "Muitas tentativas. Espere um minuto e tente de novo."
          : codigo.includes("network")
          ? "Sem conexão com o Firebase. Verifique sua internet."
          : "Não foi possível entrar. O erro completo está no console (F12).";
      erro.classList.remove("hidden");
    } finally {
      botao.disabled = false;
      botao.textContent = "Entrar";
    }
  });
}

// ============================================================
// MAPA PRINCIPAL
// ============================================================
let map, clusterGroup;
let mapReady = false;

try {
  if (typeof L === "undefined" || typeof L.markerClusterGroup !== "function") {
    throw new Error("Leaflet ou leaflet.markercluster não carregaram.");
  }
  map = L.map("map", { worldCopyJump: true, minZoom: 2 }).setView([15, 10], 2);
  L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 18 }).addTo(map);

  clusterGroup = L.markerClusterGroup({
    maxClusterRadius: 50,
    spiderfyOnMaxZoom: true,
    iconCreateFunction: function (cluster) {
      const count = cluster.getChildCount();
      return L.divIcon({
        html: `<div class="cluster-glow"><span>${count}</span></div>`,
        className: "cluster-glow-wrapper",
        iconSize: [44, 44],
      });
    },
  });
  map.addLayer(clusterGroup);
  mapReady = true;
} catch (err) {
  console.error("Falha ao inicializar o mapa:", err);
  mostrarErroFatal(
    "Não foi possível carregar o mapa",
    "A biblioteca de mapas (Leaflet) não carregou. Confira se a pasta <code>vendor/</code> " +
    "foi publicada junto com o site. O erro técnico está no console (F12)."
  );
}

function buildPopupHTML(sale, product) {
  const dateLabel = sale.date
    ? new Date(sale.date + "T00:00:00").toLocaleDateString("pt-BR")
    : "";
  const deleteBtn = isAdmin()
    ? `<button class="popup-delete" data-delete-sale="${sale.id}">Apagar Ponto de Luz</button>`
    : "";
  return `
    <div class="popup-card">
      <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" onerror="this.style.display='none'"/>
      <h4>${escapeHtml(product.name)}</h4>
      ${product.description ? `<p>${escapeHtml(product.description)}</p>` : ""}
      <p class="popup-meta">${escapeHtml(sale.address || "lar sem endereço")}</p>
      ${dateLabel ? `<p class="popup-meta">${dateLabel}</p>` : ""}
      ${deleteBtn}
    </div>
  `;
}

function renderSales() {
  const sales = getSales();
  if ($("#stats-count")) $("#stats-count").textContent = sales.length;
  if (!mapReady || !clusterGroup) return;

  clusterGroup.clearLayers();
  const products = getProducts();

  sales.forEach((sale) => {
    const product = products.find((p) => p.id === sale.productId);
    if (!product) return;

    const icon = L.divIcon({
      className: "sale-glow-wrapper",
      html: `<div class="sale-glow" style="background-image:url('${encodeURI(product.imageUrl)}')"></div>`,
      iconSize: [34, 34],
    });

    const marker = L.marker([sale.lat, sale.lng], { icon });
    marker.bindPopup(buildPopupHTML(sale, product));
    marker.on("popupopen", (e) => {
      const btn = e.popup.getElement().querySelector("[data-delete-sale]");
      if (btn) {
        btn.addEventListener("click", async () => {
          if (!confirm("Apagar este Ponto de Luz do mapa?")) return;
          btn.disabled = true;
          btn.textContent = "Apagando...";
          try {
            await apagarLar(sale.id);
            map.closePopup();
          } catch (err) {
            console.error(err);
            alert("Não foi possível apagar. Confira sua conexão e se você ainda está logado.");
            btn.disabled = false;
            btn.textContent = "Apagar Ponto de Luz";
          }
        });
      }
    });
    clusterGroup.addLayer(marker);
  });

  // O aviso de mapa vazio só aparece depois que o Firestore respondeu,
  // pra não piscar "nenhum lar iluminado" durante o carregamento.
  if ($("#empty-state")) {
    const pronto = carregouProdutos && carregouLares;
    $("#empty-state").classList.toggle("hidden", !pronto || sales.length > 0);
  }
}

// ============================================================
// MODAL PONTO DE LUZ — mini-mapa, geocodificação, envio
// ============================================================
let miniMap, miniMarker;
let selectedLatLng = null;

function ensureMiniMap() {
  if (miniMap) {
    setTimeout(() => miniMap.invalidateSize(), 50);
    return;
  }
  miniMap = L.map("mini-map", { worldCopyJump: true, minZoom: 2 }).setView([15, 10], 2);
  L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(miniMap);
  miniMap.on("click", (e) => placeMiniMarker(e.latlng.lat, e.latlng.lng));
  setTimeout(() => miniMap.invalidateSize(), 50);
}

function placeMiniMarker(lat, lng, label) {
  selectedLatLng = { lat, lng };
  if (miniMarker) {
    miniMarker.setLatLng([lat, lng]);
  } else {
    miniMarker = L.marker([lat, lng], { draggable: true }).addTo(miniMap);
    miniMarker.on("dragend", () => {
      const pos = miniMarker.getLatLng();
      selectedLatLng = { lat: pos.lat, lng: pos.lng };
      updateCoordsReadout();
    });
  }
  miniMap.setView([lat, lng], Math.max(miniMap.getZoom(), 5));
  updateCoordsReadout(label);
}

function updateCoordsReadout(label) {
  if (!selectedLatLng) {
    $("#coords-readout").textContent = "Nenhum lar selecionado ainda";
    return;
  }
  const coords = `${selectedLatLng.lat.toFixed(4)}, ${selectedLatLng.lng.toFixed(4)}`;
  $("#coords-readout").textContent = label ? `${label} — ${coords}` : coords;
}

function populateProductSelect() {
  const products = getProducts();
  const select = $("#sale-product");
  if (!select) return;
  const anterior = select.value;
  select.innerHTML = products
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`)
    .join("");
  if (anterior && products.some((p) => p.id === anterior)) select.value = anterior;
  $("#sale-no-products").classList.toggle("hidden", products.length > 0);
  select.disabled = products.length === 0;
}

function resetSaleForm() {
  if (!$("#form-sale")) return;
  $("#form-sale").reset();
  $("#sale-date").value = new Date().toISOString().slice(0, 10);
  selectedLatLng = null;
  if (miniMarker && miniMap) {
    miniMap.removeLayer(miniMarker);
    miniMarker = null;
  }
  updateCoordsReadout();
  $("#geocode-status").textContent = "";
  $("#sale-error").classList.add("hidden");
  setLocationTab("address");
  populateProductSelect();
}

function setLocationTab(tab) {
  $all(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $all(".tab-panel").forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== tab));
}

$all(".tab-btn").forEach((btn) =>
  btn.addEventListener("click", () => setLocationTab(btn.dataset.tab))
);

if ($("#fab-add-sale")) {
  $("#fab-add-sale").addEventListener("click", () => {
    if (!isAdmin()) return;
    if (!mapReady) {
      alert("O mapa não carregou, então não é possível posicionar um Ponto de Luz agora.");
      return;
    }
    openModal("modal-sale");
    resetSaleForm();
    ensureMiniMap();
  });
}

if ($("#btn-goto-products")) {
  $("#btn-goto-products").addEventListener("click", () => {
    closeModal("modal-sale");
    openModal("modal-products");
    renderProductList();
  });
}

$all('[data-close="modal-sale"]').forEach((b) =>
  b.addEventListener("click", () => closeModal("modal-sale"))
);

if ($("#btn-geocode")) {
  $("#btn-geocode").addEventListener("click", async () => {
    const query = $("#sale-address-input").value.trim();
    if (!query) return;
    $("#geocode-status").textContent = "Buscando...";
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, { headers: { "Accept-Language": "pt-BR" } });
      const data = await res.json();
      if (data && data[0]) {
        placeMiniMarker(parseFloat(data[0].lat), parseFloat(data[0].lon), data[0].display_name);
        $("#geocode-status").textContent = "Lar encontrado — ajuste arrastando o marcador se precisar.";
      } else {
        $("#geocode-status").textContent = "Endereço não encontrado. Tente ser mais específico ou use a aba 'Clicar no mapa'.";
      }
    } catch (err) {
      console.error(err);
      $("#geocode-status").textContent = "Erro ao buscar endereço. Verifique sua conexão.";
    }
  });
}

// Enter no campo de endereço busca em vez de enviar o formulário
if ($("#sale-address-input")) {
  $("#sale-address-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("#btn-geocode").click();
    }
  });
}

if ($("#form-sale")) {
  $("#form-sale").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erro = $("#sale-error");
    const botao = $("#btn-save-sale");
    erro.classList.add("hidden");

    const productId = $("#sale-product").value;
    if (!productId) {
      erro.textContent = "Cadastre um Ponto de Luz no catálogo antes de acender um lar.";
      erro.classList.remove("hidden");
      return;
    }
    if (!selectedLatLng) {
      erro.textContent = "Escolha o lar: busque um endereço e clique em \"Buscar\", ou clique direto no mapa acima.";
      erro.classList.remove("hidden");
      return;
    }

    const addressLabel =
      $("#sale-address-input").value.trim() || $("#coords-readout").textContent;

    botao.disabled = true;
    botao.textContent = "Salvando...";
    try {
      await criarLar({
        productId,
        lat: selectedLatLng.lat,
        lng: selectedLatLng.lng,
        address: addressLabel,
        date: $("#sale-date").value,
      });
      closeModal("modal-sale");
    } catch (err) {
      console.error(err);
      erro.textContent = "Não foi possível salvar. Confira sua conexão e se você ainda está logado.";
      erro.classList.remove("hidden");
    } finally {
      botao.disabled = false;
      botao.textContent = "Salvar Ponto de Luz";
    }
  });
}

// ============================================================
// MODAL CATÁLOGO DE PONTOS DE LUZ
// ============================================================
if ($("#btn-products")) {
  $("#btn-products").addEventListener("click", () => {
    openModal("modal-products");
    renderProductList();
  });
}
$all('[data-close="modal-products"]').forEach((b) =>
  b.addEventListener("click", () => closeModal("modal-products"))
);

function renderProductList() {
  const products = getProducts();
  const sales = getSales();
  const container = $("#product-list");
  if (!container) return;

  if (products.length === 0) {
    container.innerHTML = `<p class="empty-note">Nenhum Ponto de Luz cadastrado ainda.</p>`;
    return;
  }

  container.innerHTML = products
    .map((p) => {
      const total = sales.filter((s) => s.productId === p.id).length;
      const acesoLabel =
        total === 0 ? "ainda não aceso em nenhum lar"
        : total === 1 ? "aceso em 1 lar"
        : `aceso em ${total} lares`;
      return `
        <div class="product-row" data-product-id="${p.id}">
          <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" onerror="this.style.display='none'"/>
          <div class="product-info">
            <strong>${escapeHtml(p.name)}</strong>
            <span>${acesoLabel}</span>
          </div>
          <div class="product-row-actions">
            <button class="icon-btn" data-edit-product="${p.id}">Editar</button>
            <button class="icon-btn danger" data-delete-product="${p.id}">Excluir</button>
          </div>
        </div>
      `;
    })
    .join("");

  $all("[data-edit-product]").forEach((btn) =>
    btn.addEventListener("click", () => editProduct(btn.dataset.editProduct))
  );
  $all("[data-delete-product]").forEach((btn) =>
    btn.addEventListener("click", () => deleteProduct(btn.dataset.deleteProduct))
  );
}

function resetProductForm() {
  if (!$("#form-product")) return;
  $("#form-product").reset();
  $("#form-product").classList.add("hidden");
  $("#product-id").value = "";
  $("#product-image-preview").classList.add("hidden");
  $("#product-image-preview").removeAttribute("src");
  $("#product-upload-status").textContent = "";
  $("#product-error").classList.add("hidden");
  imagemEmbutida = "";
}

if ($("#btn-new-product")) {
  $("#btn-new-product").addEventListener("click", () => {
    resetProductForm();
    $("#form-product").classList.remove("hidden");
    $("#product-name").focus();
  });
}
if ($("#btn-cancel-product")) {
  $("#btn-cancel-product").addEventListener("click", resetProductForm);
}

// ---------- imagem ----------
// Guarda a imagem escolhida por upload, já comprimida, como texto embutido.
let imagemEmbutida = "";

function comprimirImagem(file) {
  return new Promise((resolve, reject) => {
    if (!file.type || !file.type.startsWith("image/")) {
      reject(new Error("O arquivo escolhido não é uma imagem."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
      img.onload = () => {
        const escala = Math.min(1, IMG_MAX_LADO / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext("2d");
        // fundo branco: JPEG não tem transparência
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", IMG_QUALIDADE));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

if ($("#product-file")) {
  $("#product-file").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const status = $("#product-upload-status");
    status.textContent = "Preparando a imagem...";
    try {
      const dataUrl = await comprimirImagem(file);
      const kb = Math.round((dataUrl.length * 0.75) / 1024);
      if (kb > 900) {
        status.textContent = "Imagem ainda muito grande depois de comprimir. Tente uma foto menor.";
        return;
      }
      imagemEmbutida = dataUrl;
      $("#product-image").value = ""; // upload tem prioridade sobre o link
      const preview = $("#product-image-preview");
      preview.src = dataUrl;
      preview.classList.remove("hidden");
      status.textContent = `Imagem pronta (~${kb} KB).`;
    } catch (err) {
      console.error(err);
      status.textContent = err.message || "Não foi possível usar essa imagem.";
    }
  });
}

if ($("#product-image")) {
  $("#product-image").addEventListener("blur", () => {
    const raw = $("#product-image").value.trim();
    if (!raw) return;
    imagemEmbutida = ""; // link tem prioridade sobre upload anterior
    $("#product-file").value = "";
    $("#product-upload-status").textContent = "";
    const preview = $("#product-image-preview");
    preview.src = raw;
    preview.classList.remove("hidden");
  });
}

function editProduct(id) {
  const product = getProducts().find((p) => p.id === id);
  if (!product) return;
  resetProductForm();
  $("#product-id").value = product.id;
  $("#product-name").value = product.name;
  $("#product-description").value = product.description || "";
  if (product.imageUrl.startsWith("data:")) {
    imagemEmbutida = product.imageUrl; // já era imagem embutida; mantém
    $("#product-upload-status").textContent = "Usando a imagem já salva. Escolha um arquivo pra trocar.";
  } else {
    $("#product-image").value = product.imageUrl;
  }
  $("#product-image-preview").src = product.imageUrl;
  $("#product-image-preview").classList.remove("hidden");
  $("#form-product").classList.remove("hidden");
}

async function deleteProduct(id) {
  const emUso = getSales().some((s) => s.productId === id);
  if (emUso) {
    alert("Não é possível excluir: este Ponto de Luz já está aceso em pelo menos um lar. Apague as marcas dele no mapa primeiro.");
    return;
  }
  if (!confirm("Excluir este Ponto de Luz do catálogo?")) return;
  try {
    await apagarPonto(id);
  } catch (err) {
    console.error(err);
    alert("Não foi possível excluir. Confira sua conexão e se você ainda está logado.");
  }
}

if ($("#form-product")) {
  $("#form-product").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erro = $("#product-error");
    const botao = $("#btn-save-product");
    erro.classList.add("hidden");

    const nome = $("#product-name").value.trim();
    const imagem = imagemEmbutida || $("#product-image").value.trim();
    if (!nome) {
      erro.textContent = "Dê um nome ao Ponto de Luz.";
      erro.classList.remove("hidden");
      return;
    }
    if (!imagem) {
      erro.textContent = "Escolha uma imagem do computador ou cole um link público.";
      erro.classList.remove("hidden");
      return;
    }

    botao.disabled = true;
    botao.textContent = "Salvando...";
    try {
      await salvarPonto($("#product-id").value || null, {
        name: nome,
        imageUrl: imagem,
        description: $("#product-description").value.trim(),
      });
      resetProductForm();
    } catch (err) {
      console.error(err);
      erro.textContent = "Não foi possível salvar. Confira sua conexão e se você ainda está logado.";
      erro.classList.remove("hidden");
    } finally {
      botao.disabled = false;
      botao.textContent = "Salvar Ponto de Luz";
    }
  });
}

// ============================================================
// INICIALIZAÇÃO
// ============================================================
if (initFirebase()) {
  FB.onAuthStateChanged(auth, () => refreshAdminUI());
  escutarDados();
}
refreshAdminUI();
if ($("#sale-date")) $("#sale-date").value = new Date().toISOString().slice(0, 10);

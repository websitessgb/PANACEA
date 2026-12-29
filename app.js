const WHATSAPP = '5358051138';
let cart = JSON.parse(localStorage.getItem('panacea-cart') || '{}');
let activeCategory = 'all';
let activeAvailability = 'all';
let searchTerm = '';

const money = (n, currency='CUP') => `${new Intl.NumberFormat('es-CU').format(n)} ${currency}`;
const productById = id => PRODUCTS.find(p => p.id === id);
const saveCart = () => { localStorage.setItem('panacea-cart', JSON.stringify(cart)); renderCart(); };
// "Limitado" sin cantidad indicada se vende sin tope
const hasStockLimit = p => p.availability === 'limited' && p.stock !== null && p.stock !== undefined && p.stock !== '';
const isAvailable = p => p.availability !== 'out' && !(hasStockLimit(p) && Number(p.stock) <= 0);
const maxQty = p => hasStockLimit(p) ? Number(p.stock) : Infinity;

function availabilityLabel(p){
  if(!isAvailable(p)) return ['Agotado','out'];
  if(p.availability === 'limited' && !hasStockLimit(p)) return ['Últimas unidades','limited'];
  if(p.availability === 'limited') return [`${p.stock} disponibles`,'limited'];
  return ['Disponible',''];
}

const isOffer = p => p.category === 'ofertas-pallet';

// Disponibles primero y agotados al final, sin cambiar el orden dentro de cada grupo
const sortByAvailability = list => list.sort((a,b) => Number(isAvailable(b)) - Number(isAvailable(a)));

// "Núcleo" y "nucleo" se buscan igual
const normalizeText = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const CATEGORY_WORDS = {
  'reposteria-panaderia': 'repostería panadería',
  'aseo': 'aseo limpieza',
  'ferreteria': 'ferretería',
  'ofertas-pallet': 'oferta pallet'
};

function filteredProducts(){
  const words = normalizeText(searchTerm).split(/\s+/).filter(Boolean);

  return sortByAvailability(PRODUCTS.filter(p => {
    // Las ofertas por pallet tienen su sección; en el catálogo salen solo al buscar
    if(isOffer(p) && !searchTerm) return false;
    const catOk = activeCategory === 'all' || p.category === activeCategory;
    const avOk = activeAvailability === 'all' || (activeAvailability === 'out' ? !isAvailable(p) : isAvailable(p));
    const text = normalizeText(`${p.name} ${p.presentation} ${p.description} ${CATEGORY_WORDS[p.category] || ''}`);
    return catOk && avOk && words.every(w => text.includes(w));
  }));
}

// Abre WhatsApp con el producto agotado ya escrito
function notifyUrl(p){
  const msg = `🔔 AVÍSAME CUANDO LLEGUE\n\nHola, me interesa este producto agotado:\n• ${p.name} (${p.presentation.replace(/\.$/,'')})\n\n¿Me avisan cuando esté disponible? Gracias.`;
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
}

function productCard(p){
  const [label, cls] = availabilityLabel(p);
  const low = isAvailable(p) && hasStockLimit(p) && p.stock <= 3 ? ' · últimas unidades' : '';

  return `<article class="product-card">
    <div class="product-image">
      <img src="${p.image}" alt="${p.name}" loading="lazy">
      <span class="badge ${cls}">${label}${low}</span>
    </div>

    <div class="product-body">
      <h3>${p.name}</h3>
      <p class="presentation">${p.presentation}</p>
      <p class="description">${p.description}</p>

      <div class="price">
        ${money(p.price,p.currency)}
        <small>${p.priceLabel || 'por presentación'}</small>
      </div>

      <div class="product-actions">
        ${isAvailable(p)
          ? `<button class="add-btn" data-add="${p.id}">🛒 Agregar<span class="add-btn-extra"> al carrito</span></button>`
          : `<a class="add-btn notify-btn" href="${notifyUrl(p)}" target="_blank" rel="noopener noreferrer" aria-label="Avísame cuando llegue ${p.name}">🔔 Avísame<span class="add-btn-extra"> cuando llegue</span></a>`}
      </div>
    </div>
  </article>`;
}

function bindAddButtons(grid){
  grid.querySelectorAll('[data-add]').forEach(btn =>
    btn.addEventListener('click', () => addToCart(btn.dataset.add, 1))
  );
}

// Sección propia: aparece solo si hay alguna oferta por pallet
function renderOffers(){
  const list = sortByAvailability(PRODUCTS.filter(isOffer));
  const grid = document.getElementById('offersGrid');

  grid.innerHTML = list.map(productCard).join('');
  document.getElementById('ofertas').hidden = !list.length;
  document.getElementById('offersLink').hidden = !list.length;
  bindAddButtons(grid);
}

function renderProducts(){
  const grid = document.getElementById('productGrid');
  const empty = document.getElementById('emptyState');
  const list = filteredProducts();

  grid.innerHTML = list.map(productCard).join('');

  empty.hidden = list.length !== 0;

  bindAddButtons(grid);
}

function addToCart(id, qty){
  const p = productById(id);
  if(!p || !isAvailable(p)) return;

  const current = cart[id] || 0;
  const next = current + qty;

  if(next > maxQty(p)){
    alert(`Solo quedan ${p.stock} unidades disponibles de ${p.name}.`);
    return;
  }

  cart[id] = next;
  saveCart();
  openCart();
}

function removeFromCart(id){
  if(cart[id] !== undefined){
    delete cart[id];
    saveCart();
  }
}

function setQty(id, qty){
  const p = productById(id);
  if(!p) return;

  qty = Number(qty);

  if(qty <= 0){
    delete cart[id];
    saveCart();
    return;
  }

  if(qty > maxQty(p)){
    alert(`Solo quedan ${p.stock} unidades disponibles de ${p.name}.`);
    qty = maxQty(p);
  }

  cart[id] = Math.floor(qty);
  saveCart();
}

// Retira del carrito guardado lo que ya no se puede pedir y avisa al cliente
function syncCart(){
  const changes = [];

  Object.keys(cart).forEach(id => {
    const p = productById(id);

    if(!p || !isAvailable(p)){
      delete cart[id];
      changes.push(p ? `${p.name} se agotó y lo quitamos de tu carrito.` : 'Quitamos un producto que ya no está en el catálogo.');
    } else if(cart[id] > maxQty(p)){
      cart[id] = maxQty(p);
      changes.push(`Solo quedan ${p.stock} unidades de ${p.name}; ajustamos la cantidad.`);
    }
  });

  const notice = document.getElementById('cartNotice');
  notice.textContent = changes.join(' ');
  notice.hidden = !changes.length;
  if(changes.length) localStorage.setItem('panacea-cart', JSON.stringify(cart));
}

function cartEntries(){
  return Object.entries(cart)
    .map(([id,qty]) => ({
      p: productById(id),
      qty: Number(qty)
    }))
    .filter(x => x.p && x.qty > 0);
}

function renderCart(){
  const entries = cartEntries();

  const count = entries.reduce((a,x) => a + x.qty, 0);

  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartCountMobile').textContent = count;
  document.getElementById('cartEmpty').hidden = entries.length > 0;
  document.getElementById('cartFooter').hidden = entries.length === 0;

  document.getElementById('cartItems').innerHTML =
    entries.map(({p,qty}) => {

      const canIncrease =
        qty < maxQty(p);

      return `<div class="cart-line">
        <img src="${p.image}" alt="${p.name}">

        <div class="cart-line-info">
          <h4>${p.name}</h4>
          <p>${p.presentation}</p>

          <div class="cart-line-controls">
            <button
              type="button"
              class="qty-btn"
              data-dec="${p.id}"
              aria-label="Disminuir cantidad">
              −
            </button>

            <input
              type="number"
              class="qty-input"
              data-qty="${p.id}"
              min="1"
              ${hasStockLimit(p) ? `max="${Number(p.stock)}"` : ''}
              step="1"
              value="${qty}"
              inputmode="numeric"
              aria-label="Cantidad de ${p.name}"
            >

            <button
              type="button"
              class="qty-btn"
              data-inc="${p.id}"
              aria-label="Aumentar cantidad"
              ${canIncrease ? '' : 'disabled'}>
              +
            </button>

            <button
              type="button"
              class="remove-btn"
              data-remove="${p.id}"
              aria-label="Eliminar ${p.name} del carrito">
              🗑️
            </button>
          </div>
        </div>

        <div class="line-price">
          ${money(p.price * qty,p.currency)}
        </div>
      </div>`;
    }).join('');

  document.querySelectorAll('[data-dec]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.dec;
      const currentQty = Number(cart[id] || 0);
      setQty(id, currentQty - 1);
    });
  });

  document.querySelectorAll('[data-inc]').forEach(btn => {
    btn.addEventListener('click', () => {
      addToCart(btn.dataset.inc, 1);
    });
  });

  document.querySelectorAll('[data-qty]').forEach(input => {
    input.addEventListener('change', () => {
      const id = input.dataset.qty;
      let qty = Number(input.value);

      if(!Number.isFinite(qty) || qty < 1){
        qty = 1;
      }

      qty = Math.floor(qty);

      const p = productById(id);

      if(p && qty > maxQty(p)){
        alert(`Solo quedan ${p.stock} unidades disponibles de ${p.name}.`);
        qty = Number(p.stock);
      }

      input.value = qty;
      setQty(id, qty);
    });

    input.addEventListener('keydown', e => {
      if(e.key === 'Enter'){
        e.preventDefault();
        input.blur();
      }
    });
  });

  document.querySelectorAll('[data-remove]').forEach(btn => {
    btn.addEventListener('click', () => {
      removeFromCart(btn.dataset.remove);
    });
  });

  /* ==========================================
     TOTALES SEPARADOS POR MONEDA
     ========================================== */

  const totalCUP = entries.reduce(
    (sum,{p,qty}) =>
      p.currency === 'CUP'
        ? sum + p.price * qty
        : sum,
    0
  );

  const totalUSD = entries.reduce(
    (sum,{p,qty}) =>
      p.currency === 'USD'
        ? sum + p.price * qty
        : sum,
    0
  );

  const totals = [];

  if(totalCUP > 0){
    totals.push(`Total CUP: ${money(totalCUP,'CUP')}`);
  }

  if(totalUSD > 0){
    totals.push(`Total USD: ${money(totalUSD,'USD')}`);
  }

  document.getElementById('cartTotal').innerHTML =
    totals.join('<br>');
}

function openCart(){
  document.getElementById('cartDrawer').classList.add('open');
  document.getElementById('cartDrawer').setAttribute('aria-hidden','false');
  document.getElementById('overlay').classList.add('show');
}

function closeCart(){
  document.getElementById('cartDrawer').classList.remove('open');
  document.getElementById('cartDrawer').setAttribute('aria-hidden','true');
  document.getElementById('overlay').classList.remove('show');
}

function checkout(){
  const entries = cartEntries();
  if(!entries.length) return;

  const totalCUP = entries.reduce(
    (sum,{p,qty}) =>
      p.currency === 'CUP'
        ? sum + p.price * qty
        : sum,
    0
  );

  const totalUSD = entries.reduce(
    (sum,{p,qty}) =>
      p.currency === 'USD'
        ? sum + p.price * qty
        : sum,
    0
  );

  const totals = [];

  if(totalCUP > 0){
    totals.push(`Total CUP: ${money(totalCUP,'CUP')}`);
  }

  if(totalUSD > 0){
    totals.push(`Total USD: ${money(totalUSD,'USD')}`);
  }

  document.getElementById('checkoutSummary').innerHTML =
    `${entries.reduce((s,x) => s + x.qty, 0)} unidades<br>${totals.join('<br>')}`;

  document.getElementById('checkoutDialog').showModal();
}

document.querySelectorAll('.category-card').forEach(btn =>
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.category-card')
      .forEach(x => x.classList.remove('active'));

    btn.classList.add('active');
    activeCategory = btn.dataset.category;

    renderProducts();

    document.getElementById('catalogo')
      .scrollIntoView({behavior:'smooth'});
  })
);

document.querySelectorAll('.filter').forEach(btn =>
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.filter')
      .forEach(x => x.classList.remove('active'));

    btn.classList.add('active');
    activeAvailability = btn.dataset.availability;

    renderProducts();
  })
);

document.getElementById('searchInput')
  .addEventListener('input',e=>{
    searchTerm = e.target.value.trim();
    renderProducts();
  });

['openCart','openCartMobile'].forEach(id =>
  document.getElementById(id)
    .addEventListener('click',openCart)
);

document.getElementById('closeCart')
  .addEventListener('click',closeCart);

document.getElementById('overlay')
  .addEventListener('click',closeCart);

document.getElementById('checkoutBtn')
  .addEventListener('click',checkout);

document.getElementById('closeCheckout')
  .addEventListener('click',()=>{
    document.getElementById('checkoutDialog').close();
  });

/* ==========================================
   ENVÍO DEL PEDIDO A WHATSAPP
   ========================================== */

document.getElementById('checkoutForm')
  .addEventListener('submit', e => {
    e.preventDefault();

    const name =
      document.getElementById('customerName').value.trim();

    const phone =
      document.getElementById('customerPhone').value.trim();

    if(!name || !phone) return;

    const entries = cartEntries();

    if(!entries.length) return;

    const totalCUP = entries.reduce(
      (sum,{p,qty}) =>
        p.currency === 'CUP'
          ? sum + p.price * qty
          : sum,
      0
    );

    const totalUSD = entries.reduce(
      (sum,{p,qty}) =>
        p.currency === 'USD'
          ? sum + p.price * qty
          : sum,
      0
    );

    const lines = entries.map(({p,qty}) =>
      `• ${p.name} — ${qty} ${(p.priceLabel || '').replace(/^por\s+/i, '')} × ${money(p.price,p.currency)} = ${money(p.price * qty,p.currency)}`
    );

    let totals = '';

    if(totalCUP > 0){
      totals += `💰 TOTAL CUP: ${money(totalCUP,'CUP')}\n`;
    }

    if(totalUSD > 0){
      totals += `💵 TOTAL USD: ${money(totalUSD,'USD')}\n`;
    }

    const msg =
`🛍️ PEDIDO PANACEA

👤 Cliente: ${name}
📞 Teléfono: ${phone}

📦 PRODUCTOS
${lines.join('\n')}

━━━━━━━━━━━━━━
${totals}
❗️Esta solicitud generada no reserva su producto. La compra solo está asegurada una vez obtenga la factura del producto en nuestra oficina (ver en google maps en el final de la página)❗️

✅ Usted será atendido por: Alejandro - Gestor de Ventas.`;

    const whatsappUrl =
      `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;

    // Abrir WhatsApp
    const whatsappWindow = window.open(
      whatsappUrl,
      '_blank'
    );

    // Solo vaciar el carrito si WhatsApp se pudo abrir
    if(whatsappWindow){
      cart = {};
      localStorage.removeItem('panacea-cart');

      renderCart();

      document.getElementById('checkoutDialog').close();
      closeCart();
    } else {
      alert(
        'No se pudo abrir WhatsApp. ' +
        'Por favor, permite las ventanas emergentes para este sitio.'
      );
    }
  });

/* ==========================================
   MOSTRAR PRODUCTOS Y RESTAURAR CARRITO AL CARGAR LA PÁGINA
   ========================================== */

renderOffers();
renderProducts();
syncCart();
renderCart();

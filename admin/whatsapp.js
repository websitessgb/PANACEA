// Sección «Publicar ofertas en WhatsApp» del Centro de publicaciones.
// Se carga después del script de publicaciones.html y usa sus funciones ($, esc, persist, logPublication…).
(() => {
  const CATALOG_URL = 'https://websitessgb.github.io/PANACEA/';
  const COMMUNITY = {id: 'whatsapp-community', name: 'Comunidad de WhatsApp'};
  const MAX_IN_IMAGE = 12;
  // Con enlaces más largos, WhatsApp para Windows puede recibir el mensaje cortado o vacío
  const MAX_LINK = 1800;

  const inStock = p => p.availability !== 'out' &&
    !(p.availability === 'limited' && p.stock !== null && p.stock !== undefined && p.stock !== '' && Number(p.stock) <= 0);
  const isPallet = p => p.category === 'ofertas-pallet';
  const catalog = (typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS) ? PRODUCTS : [])
    .filter(inStock)
    .sort((a, b) => Number(isPallet(b)) - Number(isPallet(a)));

  const selected = new Set();
  let edited = false;      // el mensaje se retocó a mano
  let imageBlob = null;    // imagen lista para compartir
  let imageJob = 0;
  let lastRef = null;      // para deshacer el último registro

  const chosen = () => catalog.filter(p => selected.has(p.id));
  const price = p => {
    const n = Number(p.price) || 0;
    const digits = Number.isInteger(n) ? 0 : 2;
    return `${new Intl.NumberFormat('es-CU', {minimumFractionDigits: digits, maximumFractionDigits: digits}).format(n)} ${p.currency || 'CUP'}`;
  };
  const priceLine = p => [price(p), p.priceLabel].filter(Boolean).join(' ');
  const bold = t => `*${String(t).replace(/\*/g, '').trim()}*`;
  const title = () => $('waTitle').value.trim() || 'Ofertas disponibles';
  const status = t => { $('waStatus').textContent = t; };

  function buildMessage() {
    const lines = [`📢 ${bold(`PANACEA · ${title()}`)}`, ''];
    chosen().forEach(p => {
      lines.push(`▪ ${bold(p.name)}`);
      if (p.presentation) lines.push(p.presentation);
      if (p.description) lines.push(p.description);
      lines.push(`💰 ${priceLine(p)}`, '');
    });
    lines.push(`📲 Pedidos: ${$('contact').value.trim()}`, `🛒 Catálogo: ${CATALOG_URL}`);
    return lines.join('\n');
  }

  function loadPhoto(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '../' + String(src).replace(/^\//, '');
    });
  }

  function wrap(ctx, text, width, maxLines) {
    const lines = [];
    let line = '';
    for (const word of String(text).split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(next).width <= width) { line = next; continue; }
      lines.push(line);
      line = word;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(last + '…').width > width) last = last.slice(0, -1).trimEnd();
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }

  async function drawImage(items, title) {
    const shown = items.slice(0, MAX_IN_IMAGE);
    const photos = await Promise.all(shown.map(p => loadPhoto(p.image)));
    const cols = shown.length === 1 ? 1 : shown.length <= 6 ? 2 : 3;
    const rows = Math.ceil(shown.length / cols);
    const W = 1080, pad = 36, gap = 24, head = 170, foot = 96;
    const cw = (W - pad * 2 - gap * (cols - 1)) / cols;
    const size = {1: [44, 30, 50], 2: [29, 22, 33], 3: [23, 18, 26]}[cols];
    const photoH = cols === 1 ? 720 : Math.round(cw * .95);
    const textH = Math.round(size[0] * 1.2 * 2 + size[1] * 1.3 * 2 + size[2] * 1.3 + 46);
    const ch = photoH + textH;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = head + pad + rows * ch + (rows - 1) * gap + pad + foot;
    const ctx = canvas.getContext('2d');
    const font = (px, weight = 400) => { ctx.font = `${weight} ${px}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; };

    ctx.fillStyle = '#f6f4ed'; ctx.fillRect(0, 0, W, canvas.height);
    ctx.fillStyle = '#173c32'; ctx.fillRect(0, 0, W, head); ctx.fillRect(0, canvas.height - foot, W, foot);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e7b98c'; font(26, 700); ctx.fillText('PANACEA', pad, 38);
    ctx.fillStyle = '#fff'; font(54, 700); ctx.fillText(wrap(ctx, title, W - pad * 2, 1)[0] || '', pad, 76);

    shown.forEach((p, i) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, shown.length - row * cols);
      const left = (W - inRow * cw - (inRow - 1) * gap) / 2;
      const x = left + (i % cols) * (cw + gap), y = head + pad + row * (ch + gap);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 22); ctx.clip();
      ctx.fillStyle = '#fff'; ctx.fillRect(x, y, cw, ch);
      const img = photos[i];
      if (img) {
        const s = Math.min((cw - 24) / img.naturalWidth, (photoH - 24) / img.naturalHeight);
        const w = img.naturalWidth * s, h = img.naturalHeight * s;
        ctx.drawImage(img, x + (cw - w) / 2, y + (photoH - h) / 2 + 6, w, h);
      }
      const inner = cw - 40;
      let ty = y + photoH + 12;
      ctx.fillStyle = '#202923'; font(size[0], 700);
      wrap(ctx, p.name, inner, 2).forEach(l => { ctx.fillText(l, x + 20, ty); ty += size[0] * 1.2; });
      ty += 4;
      ctx.fillStyle = '#68736c'; font(size[1]);
      wrap(ctx, p.presentation || '', inner, 2).forEach(l => { ctx.fillText(l, x + 20, ty); ty += size[1] * 1.3; });
      ctx.fillStyle = '#a8551f'; font(size[2], 800);
      // El precio nunca se corta: si no cabe, se escribe más pequeño
      const wide = ctx.measureText(priceLine(p)).width;
      if (wide > inner) font(Math.floor(size[2] * inner / wide), 800);
      ctx.fillText(priceLine(p), x + 20, y + ch - size[2] * 1.3 - 14);
      ctx.restore();
    });

    const more = items.length - shown.length;
    ctx.fillStyle = '#fff'; font(28, 600);
    const footer = (more ? `Y ${more} más · ` : '') + `Pedidos: ${$('contact').value.trim()}`;
    ctx.fillText(wrap(ctx, footer, W - pad * 2, 1)[0], pad, canvas.height - foot + 32);
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('sin imagen')), 'image/png'));
  }

  async function refreshImage() {
    const job = ++imageJob;
    imageBlob = null;
    updateButtons();
    const items = chosen();
    if (!items.length) { $('waImage').classList.add('hidden'); return; }
    try {
      const blob = await drawImage(items, title());
      if (job !== imageJob) return; // la selección cambió mientras se dibujaba
      imageBlob = blob;
      URL.revokeObjectURL($('waImage').src);
      $('waImage').src = URL.createObjectURL(blob);
      $('waImage').classList.remove('hidden');
    } catch {
      if (job !== imageJob) return;
      $('waImage').classList.add('hidden');
      status('No se pudo preparar la imagen. Puedes publicar solo el texto.');
    }
    updateButtons();
  }

  const imageFile = () => new File([imageBlob], 'ofertas-panacea.png', {type: 'image/png'});
  function canShareImage() {
    try { return !!imageBlob && !!navigator.canShare && navigator.canShare({files: [imageFile()]}); } catch { return false; }
  }

  function updateButtons() {
    const some = selected.size > 0;
    $('waCount').textContent = some ? `${selected.size} seleccionada(s)` : 'Ninguna seleccionada';
    $('waShare').disabled = !canShareImage();
    $('waCopyImage').disabled = $('waDownload').disabled = !imageBlob;
    $('waOpen').disabled = $('waCopyText').disabled = $('waDone').disabled = !some;
    $('waRebuild').classList.toggle('hidden', !edited || !some);
  }

  function refresh() {
    if (!edited || !selected.size) {
      edited = false;
      $('waText').value = selected.size ? buildMessage() : '';
      status('');
    } else {
      status('Has retocado el mensaje, así que no se ha cambiado. Pulsa «Rehacer mensaje» para incluir la selección actual.');
    }
    refreshImage();
  }

  function renderList() {
    const q = $('waSearch').value.trim().toLowerCase();
    const shown = catalog.filter(p => `${p.name} ${p.presentation || ''}`.toLowerCase().includes(q));
    $('waList').innerHTML = shown.map(p => `<label class="item" style="margin:0"><input type="checkbox" data-wa="${esc(p.id)}" ${selected.has(p.id) ? 'checked' : ''}><img class="product-thumb" src="../${esc(p.image)}" onerror="this.style.display='none'" alt=""><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.presentation || '')} · ${esc(priceLine(p))}</small></span>${isPallet(p) ? '<span class="pill">Oferta pallet</span>' : ''}</label>`).join('') || '<p class="muted">No hay productos disponibles que coincidan.</p>';
    $('waList').querySelectorAll('[data-wa]').forEach(el => el.onchange = () => {
      el.checked ? selected.add(el.dataset.wa) : selected.delete(el.dataset.wa);
      refresh();
    });
  }

  function renderLast() {
    const last = publicationLog.filter(x => x && x.groupId === COMMUNITY.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    $('waLast').textContent = last
      ? `Última publicación registrada: ${new Date(last.date).toLocaleString('es-CU', {dateStyle: 'medium', timeStyle: 'short'})} (${(last.products || []).map(p => p.name).join(', ')}).`
      : 'Todavía no has registrado publicaciones en la comunidad desde aquí.';
    $('waUndo').classList.toggle('hidden', !lastRef || !publicationLog.some(x => x.ref === lastRef));
  }

  async function copyText() {
    try { await navigator.clipboard.writeText($('waText').value); return true; } catch { return false; }
  }

  $('waSearch').oninput = renderList;
  $('waTitle').oninput = refresh;
  $('contact').addEventListener('input', refresh);
  $('waText').oninput = () => { edited = true; updateButtons(); };
  $('waRebuild').onclick = () => { edited = false; refresh(); };
  $('waClear').onclick = () => { selected.clear(); renderList(); refresh(); };

  $('waShare').onclick = async () => {
    try {
      await navigator.share({files: [imageFile()], text: $('waText').value});
      status('Cuando lo hayas enviado en WhatsApp, pulsa «Ya lo publiqué».');
    } catch (err) {
      if (err.name !== 'AbortError') status('Este dispositivo no permitió compartir. Usa los pasos de «Desde el ordenador».');
    }
  };
  $('waCopyImage').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': imageBlob})]);
      status('Imagen copiada. En el chat de la comunidad, pégala con Ctrl+V.');
    } catch { status('El navegador no permitió copiar la imagen. Usa «Descargar imagen» y adjúntala en WhatsApp.'); }
  };
  $('waDownload').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(imageBlob);
    a.download = `ofertas-panacea-${localDateValue(new Date())}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('waCopyText').onclick = async () => {
    status(await copyText() ? 'Mensaje copiado.' : 'El navegador no permitió copiar. Selecciona el mensaje y cópialo a mano.');
  };
  $('waOpen').onclick = async () => {
    const url = `https://wa.me/?text=${encodeURIComponent($('waText').value)}`;
    if (url.length <= MAX_LINK) {
      window.open(url, '_blank', 'noopener');
      status('Elige el grupo de avisos de tu comunidad y pulsa enviar.');
      return;
    }
    // Se copia antes de abrir: al cambiar de ventana el navegador ya no deja copiar
    const copied = await copyText();
    window.open(WA_COMMUNITY, '_blank', 'noopener');
    status(copied
      ? 'El mensaje es largo, así que se ha copiado: entra en el grupo de avisos de tu comunidad y pégalo con Ctrl+V.'
      : 'El mensaje es largo para abrirlo ya escrito. Cópialo a mano y pégalo en el grupo de avisos.');
  };
  $('waDone').onclick = () => {
    const items = chosen();
    lastRef = `wa-${Date.now()}`;
    logPublication(lastRef, COMMUNITY, true, {
      name: title(),
      products: items.map(p => ({id: String(p.id), name: p.name, category: p.category}))
    });
    persist(); renderStats(); renderLast();
    status('Publicación registrada. Ya cuenta en tus objetivos y estadísticas.');
  };
  $('waUndo').onclick = () => {
    logPublication(lastRef, null, false);
    lastRef = null;
    persist(); renderStats(); renderLast();
    status('Registro deshecho.');
  };

  // Al importar un respaldo cambia el historial
  const renderStatsBase = renderStats;
  renderStats = () => { renderStatsBase(); renderLast(); };

  renderList(); refresh(); renderLast();
})();

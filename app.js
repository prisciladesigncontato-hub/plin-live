const STORAGE_KEY = 'plin_live_v1';

const state = loadState();
let variantsDraft = [];
const makeId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `id_${Date.now()}_${Math.random().toString(16).slice(2)}`);
const makeVariantLabel = (color, size) => {
  const cleanColor = String(color || '').trim();
  const cleanSize = String(size || '').trim().toUpperCase();
  return cleanSize ? `${cleanColor} / ${cleanSize}` : cleanColor;
};

function loadState() {
  const fallback = {
    activeTab: 'live',
    scheduledLive: '',
    currentLive: { date: '', theme: '', status: '' },
    products: [],
    bannedClients: [],
    previousLives: []
  };
  try {
    const saved = { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    saved.products = Array.isArray(saved.products)
      ? saved.products.map((p) => ({
        id: p.id || makeId(),
        name: p.name || '',
        price: Number(p.price || 0),
        qty: Number(p.qty || 0),
        buyers: Array.isArray(p.buyers) ? p.buyers : [],
        colorsStock: Array.isArray(p.colorsStock)
          ? p.colorsStock.map((c) => {
            const color = String(c.color || c.name || '').trim();
            const size = String(c.size || '').trim().toUpperCase();
            return { name: makeVariantLabel(color, size), color, size, qty: Number(c.qty || 0) };
          })
          : Array.isArray(p.colors)
            ? p.colors.map((c) => ({ name: String(c), color: String(c), size: '', qty: 0 }))
            : []
      }))
      : [];
    saved.currentLive = {
      date: String(saved.currentLive?.date || ''),
      theme: String(saved.currentLive?.theme || ''),
      status: String(saved.currentLive?.status || '')
    };
    saved.bannedClients = Array.isArray(saved.bannedClients)
      ? saved.bannedClients
        .map((c) => ({
          client: String(c.client || '').replace('@', '').trim(),
          note: String(c.note || '')
        }))
        .filter((c) => c.client)
      : [];
    saved.previousLives = Array.isArray(saved.previousLives) ? saved.previousLives : [];
    return saved;
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function moneyToNumber(raw) {
  const text = String(raw || '').trim();
  if (!text) return 0;
  const normalized = text
    .replace(/\s/g, '')
    .replace(/[R$r$]/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
    .replace(/[^\d.]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function brl(n) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function qs(id) { return document.getElementById(id); }

function renderTabs() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${state.activeTab}`);
  });
}

function renderHeader() {
  qs('newLiveDate').value = state.currentLive.date || '';
  qs('newLiveName').value = state.currentLive.theme || '';
}

function renderProducts() {
  const wrap = qs('productsList');
  wrap.innerHTML = '';

  if (!state.products.length) {
    wrap.innerHTML = '<div class="card">Nenhuma peça cadastrada.</div>';
    return;
  }

  state.products.forEach((p) => {
    const el = document.createElement('article');
    el.className = 'product';

    const sold = p.buyers.reduce((sum, b) => sum + b.qty, 0);
    const stock = p.qty - sold;
    const hasColorStock = Array.isArray(p.colorsStock) && p.colorsStock.length > 0;
    const soldOutByTotal = stock <= 0;

    const buyersRows = p.buyers.map((b) => `
      <div class="row between">
        <span>@${b.client} - ${b.qty} un. ${b.color ? `(${b.color})` : ''}</span>
      </div>
    `).join('');

    const colorOptions = hasColorStock
      ? p.colorsStock.map((c) => `<option value="${c.name}" ${c.qty <= 0 ? 'disabled' : ''}>${c.name} (${c.qty})</option>`).join('')
      : '';
    const hasAvailableColor = hasColorStock ? p.colorsStock.some((c) => c.qty > 0) : true;
    const soldOut = hasColorStock ? !hasAvailableColor : soldOutByTotal;
    const outOfStockText = soldOut ? '<p class="stock-out">Produto esgotado</p>' : '';

    el.innerHTML = `
      <div class="product-head">
        <div>
          <h3 class="${soldOut ? 'sold-out-name' : ''}">${p.name}${soldOut ? ' (esgotado)' : ''}</h3>
          <p class="muted">Preco: ${brl(p.price)} | Estoque: ${stock}/${p.qty}</p>
          <p>${hasColorStock ? p.colorsStock.map((c) => `<span class="chip">${c.name} (${c.qty})</span>`).join('') : ''}</p>
        </div>
      </div>
      <div class="row">
        <input placeholder="@cliente" data-input="client" data-product="${p.id}" />
        <input type="number" min="1" value="1" data-input="qty" data-product="${p.id}" style="max-width:120px" />
        ${hasColorStock
          ? `<select data-input="color" data-product="${p.id}" style="max-width:200px">
              <option value="">Selecione a variação</option>
              ${colorOptions}
            </select>`
          : `<input placeholder="variação (opcional)" data-input="color" data-product="${p.id}" style="max-width:180px" />`}
        <button class="btn" data-action="add-buyer" data-product="${p.id}">Adicionar</button>
      </div>
      ${outOfStockText}
      <div class="stack" style="margin-top:10px">
        <strong>Lista de compradores:</strong>
        ${buyersRows || '<p class="muted">Nenhuma compra ainda.</p>'}
      </div>
    `;
    wrap.appendChild(el);
  });
}

function renderManageProducts() {
  const wrap = qs('manageProductsList');
  if (!wrap) return;
  if (!state.products.length) {
    wrap.innerHTML = '<p class="muted">Nenhuma peça para gerenciar.</p>';
    return;
  }
  wrap.innerHTML = state.products.map((p) => `
    <div class="row between product-manage-row">
      <span><strong>${p.name}</strong> - ${brl(p.price)} - estoque ${p.qty}</span>
      <div class="row">
        <button class="btn btn-ghost" data-action="edit-product" data-product="${p.id}">Editar peça</button>
        <button class="btn btn-ghost" data-action="delete-product-manage" data-product="${p.id}">Excluir peça</button>
      </div>
    </div>
  `).join('');
}

function renderSummary() {
  const allSales = state.products.flatMap((p) => p.buyers.map((b) => ({ ...b, product: p.name, price: p.price })));
  const totalSold = allSales.reduce((sum, s) => sum + s.qty, 0);
  const totalRevenue = allSales.reduce((sum, s) => sum + s.qty * s.price, 0);

  qs('totalSold').textContent = String(totalSold);
  qs('totalRevenue').textContent = brl(totalRevenue);

  const sheet = qs('sheetList');
  sheet.innerHTML = allSales.length
    ? allSales.map((s) => `<div>${s.product} - @${s.client} - ${s.qty} x ${brl(s.price)} = <strong>${brl(s.qty * s.price)}</strong></div>`).join('')
    : '<p class="muted">Nenhuma venda registrada.</p>';

  const clients = {};
  allSales.forEach((s) => {
    if (!clients[s.client]) clients[s.client] = { qty: 0, total: 0, items: [] };
    clients[s.client].qty += s.qty;
    clients[s.client].total += s.qty * s.price;
    clients[s.client].items.push({
      product: s.product,
      qty: s.qty,
      price: s.price,
      subtotal: s.qty * s.price
    });
  });
  const entries = Object.entries(clients);
  qs('clientSummary').innerHTML = entries.length
    ? entries.map(([name, info]) => `
      <div class="client-sheet">
        <strong>@${name}</strong>
        <div class="client-lines">
          ${info.items.map((item) => `<div>${item.qty} ${item.product} - ${brl(item.subtotal)}</div>`).join('')}
        </div>
        <div class="client-total"><strong>Total: ${brl(info.total)}</strong></div>
      </div>
    `).join('')
    : '<p class="muted">Sem clientes ainda.</p>';
}

function buildClientPlanData() {
  const allSales = state.products.flatMap((p) => p.buyers.map((b) => ({ ...b, product: p.name, price: p.price })));
  const clients = {};
  allSales.forEach((s) => {
    if (!clients[s.client]) clients[s.client] = { items: [], total: 0 };
    const subtotal = s.qty * s.price;
    clients[s.client].items.push({ qty: s.qty, product: s.product, subtotal });
    clients[s.client].total += subtotal;
  });
  return clients;
}

function buildClientPlanDataFromSales(allSales) {
  const clients = {};
  allSales.forEach((s) => {
    if (!clients[s.client]) clients[s.client] = { items: [], total: 0 };
    const subtotal = s.qty * s.price;
    clients[s.client].items.push({ qty: s.qty, product: s.product, subtotal });
    clients[s.client].total += subtotal;
  });
  return clients;
}

function buildPdfHtml(liveData) {
  const clients = liveData.clients || {};
  const logoUrl = new URL('./assets/plin-logo.jpg', window.location.href).href;
  const clientsHtml = Object.entries(clients).length
    ? Object.entries(clients).map(([name, info]) => `
      <section class="pdf-card">
        <h3>@${name}</h3>
        ${info.items.map((item) => `<p>${item.qty} ${item.product} - ${brl(item.subtotal)}</p>`).join('')}
        <p class="pdf-total">Total: ${brl(info.total)}</p>
      </section>
    `).join('')
    : '<p>Sem vendas registradas.</p>';

  return `<!doctype html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>Planilha da Live - PLIN</title>
    <style>
      :root { --bg:#f7f3ea; --surface:#fffdf8; --line:#eadfcd; --gold:#b57a16; --text:#4f412f; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; font-family: Quicksand, Arial, sans-serif; color: var(--text); background: var(--bg); padding: 24px; }
      .pdf-wrap { max-width: 900px; margin: 0 auto; }
      .pdf-header { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 16px; text-align:center; }
      .pdf-header img { width: 110px; border-radius: 6px; }
      .pdf-header h1 { margin: 8px 0 0; color: #86591a; font-family: "Cormorant Garamond", serif; font-size: 36px; }
      .pdf-meta { margin-top: 8px; color: #7a6649; }
      .pdf-card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; margin-top: 12px; }
      .pdf-card h3 { margin: 0 0 8px; color: #86591a; }
      .pdf-card p { margin: 4px 0; }
      .pdf-total { margin-top: 10px; color: var(--gold); font-weight: 700; }
      @media print { @page { size: A4; margin: 12mm; } }
    </style>
  </head>
  <body>
    <div class="pdf-wrap">
      <header class="pdf-header">
        <img src="${logoUrl}" alt="Logo PLIN" />
        <h1>Planilha por Cliente</h1>
        <div class="pdf-meta">${liveData.theme ? `Live: ${liveData.theme}` : 'PLIN | Controle de Live'}${liveData.date ? ` - ${liveData.date}` : ''}</div>
      </header>
      ${clientsHtml}
    </div>
  </body>
  </html>`;
}

function buildCurrentLiveDataSnapshot() {
  const allSales = state.products.flatMap((p) => p.buyers.map((b) => ({ ...b, product: p.name, price: p.price })));
  return {
    id: makeId(),
    date: state.currentLive.date,
    theme: state.currentLive.theme,
    status: state.currentLive.status || 'Encerrada',
    sales: allSales.length,
    total: allSales.reduce((sum, s) => sum + s.qty * s.price, 0),
    allSales,
    clients: buildClientPlanDataFromSales(allSales)
  };
}

function renderBanidas() {
  qs('bannedList').innerHTML = state.bannedClients.length
    ? state.bannedClients.map((c, idx) => `
      <div class="row between">
        <span><strong>@${c.client}</strong>${c.note ? ` - ${c.note}` : ''}</span>
        <button class="btn btn-ghost" data-action="remove-banned" data-index="${idx}">Remover</button>
      </div>
    `).join('')
    : '<p class="muted">Nenhum cliente banido.</p>';
}

function renderPreviousLives() {
  qs('previousLives').innerHTML = state.previousLives.length
    ? state.previousLives.map((l) => `
      <div>
        <strong>${l.date || 'Sem data'}</strong> - ${l.theme || 'Sem tema'} - ${l.sales} vendas
        ${l.status ? `<div class="tiny">Status: ${l.status}</div>` : ''}
        <div class="row" style="margin-top:8px;">
          <button class="btn btn-ghost" data-action="view-live-history" data-live-id="${l.id || ''}">Ver historico</button>
          <button class="btn btn-ghost" data-action="download-live-pdf" data-live-id="${l.id || ''}">Baixar PDF novamente</button>
          <button class="btn btn-ghost" data-action="delete-live-history" data-live-id="${l.id || ''}">Excluir</button>
        </div>
      </div>
    `).join('')
    : '<p class="muted">Nenhuma live anterior salva.</p>';
}

function renderAll() {
  renderTabs();
  renderHeader();
  renderProducts();
  renderManageProducts();
  renderSummary();
  renderBanidas();
  renderPreviousLives();
  saveState();
}

function addEvents() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderAll();
    });
  });

  qs('newLiveDate').addEventListener('change', (e) => { state.currentLive.date = e.target.value; saveState(); });
  qs('newLiveName').addEventListener('input', (e) => { state.currentLive.theme = e.target.value; saveState(); });

  qs('btnCloseLive').addEventListener('click', () => {
    if (!state.currentLive.theme.trim()) {
      alert('Informe o nome da coleção antes de encerrar/salvar.');
      return;
    }
    const snapshot = buildCurrentLiveDataSnapshot();
    state.previousLives.unshift(snapshot);
    state.currentLive = { date: '', theme: '', status: '' };
    state.scheduledLive = '';
    state.products = [];
    alert('Live encerrada e salva em Lives anteriores.');
    renderAll();
  });

  qs('btnAddColor').addEventListener('click', () => {
    const color = qs('colorInput').value.trim();
    const size = String(qs('sizeInput')?.value || '').trim().toUpperCase();
    const label = makeVariantLabel(color, size);
    const colorQty = Number(qs('colorQtyInput').value);
    if (!color || colorQty <= 0) return;
    const existing = variantsDraft.find((c) => c.name.toLowerCase() === label.toLowerCase());
    if (existing) {
      existing.qty += colorQty;
    } else {
      variantsDraft.push({ name: label, color, size, qty: colorQty });
    }
    qs('colorInput').value = '';
    if (qs('sizeInput')) qs('sizeInput').value = '';
    qs('colorQtyInput').value = '';
    qs('colorsPreview').textContent = variantsDraft.length
      ? `Variações: ${variantsDraft.map((c) => `${c.name} (${c.qty})`).join(', ')}`
      : '';
  });

  qs('btnCreateProduct').addEventListener('click', () => {
    const name = qs('productName').value.trim();
    const priceRaw = qs('productPrice').value;
    const qtyRaw = qs('productQty').value;
    const price = moneyToNumber(priceRaw);
    let qty = Number(qtyRaw);
    if ((!qty || qty <= 0) && variantsDraft.length) {
      qty = variantsDraft.reduce((sum, c) => sum + Number(c.qty || 0), 0);
      qs('productQty').value = String(qty);
    }

    if (!name) {
      alert('Informe o nome da peça.');
      return;
    }
    if (!price || price <= 0) {
      alert('Informe um preco valido. Exemplo: 10,50');
      return;
    }
    if (!qty || qty <= 0) {
      alert('Informe a quantidade total ou adicione variações com quantidade.');
      return;
    }

    state.products.push({
      id: makeId(),
      name,
      price,
      qty,
      colorsStock: variantsDraft.map((c) => ({ ...c })),
      buyers: []
    });

    qs('productName').value = '';
    qs('productPrice').value = '';
    qs('productQty').value = '';
    if (qs('sizeInput')) qs('sizeInput').value = '';
    qs('colorQtyInput').value = '';
    qs('colorsPreview').textContent = '';
    variantsDraft = [];
    renderAll();
  });

  qs('btnAddBanned').addEventListener('click', () => {
    const raw = qs('bannedInput').value.trim();
    const note = qs('bannedNoteInput').value.trim();
    const client = raw.replace('@', '').trim();
    if (!client) {
      alert('Informe um @ para adicionar na lista de banidas.');
      return;
    }
    const exists = state.bannedClients.some((c) => c.client.toLowerCase() === client.toLowerCase());
    if (!exists) state.bannedClients.push({ client, note });
    qs('bannedInput').value = '';
    qs('bannedNoteInput').value = '';
    renderAll();
  });

  qs('productsList').addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const action = target.dataset.action;
    const productId = target.dataset.product;
    if (!action || !productId) return;

    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    if (action === 'add-buyer') {
      const root = target.closest('.product');
      if (!root) return;
      const clientInput = root.querySelector('[data-input="client"]');
      const qtyInput = root.querySelector('[data-input="qty"]');
      const colorInput = root.querySelector('[data-input="color"]');
      const client = clientInput.value.replace('@', '').trim();
      const qty = Number(qtyInput.value || 0);
      const color = colorInput.value.trim();
      const sold = product.buyers.reduce((sum, b) => sum + b.qty, 0);
      if (!client || qty <= 0) {
        alert('Informe cliente e quantidade valida.');
        return;
      }
      const isBanned = state.bannedClients.some((c) => c.client.toLowerCase() === client.toLowerCase());
      if (isBanned) {
        const keep = confirm(
          `ATENCAO: @${client} esta na lista de banidas.\n\nClique em OK para MANTER esse nome na lista de compradores.\nClique em Cancelar para RETIRAR.`
        );
        if (!keep) return;
      }
      if (Array.isArray(product.colorsStock) && product.colorsStock.length > 0) {
        if (!color) {
          alert('Informe a variação para essa peça.');
          return;
        }
        const colorStock = product.colorsStock.find((c) => c.name.toLowerCase() === color.toLowerCase());
        if (!colorStock) {
          alert('Variação não cadastrada para essa peça.');
          return;
        }
        if (qty > colorStock.qty) {
          alert('Quantidade maior que o estoque disponível dessa variação.');
          return;
        }
        colorStock.qty -= qty;
      }
      if (sold + qty > product.qty) {
        alert('Quantidade maior que o estoque disponivel.');
        return;
      }
      product.buyers.push({ client, qty, color });
      renderAll();
      return;
    }

  });

  qs('manageProductsList').addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const action = target.dataset.action;
    const productId = target.dataset.product;
    if (!action || !productId) return;
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    if (action === 'delete-product-manage') {
      const ok = confirm(`Deseja excluir a peça "${product.name}"?`);
      if (!ok) return;
      state.products = state.products.filter((p) => p.id !== productId);
      renderAll();
      return;
    }

    if (action === 'edit-product') {
      const newName = prompt('Novo nome da peça:', product.name);
      if (newName === null) return;
      const newPriceRaw = prompt('Novo preco (ex: 10,50):', String(product.price).replace('.', ','));
      if (newPriceRaw === null) return;
      const newQtyRaw = prompt('Novo estoque total:', String(product.qty));
      if (newQtyRaw === null) return;

      const newPrice = moneyToNumber(newPriceRaw);
      const newQty = Number(newQtyRaw);
      if (!newName.trim() || newPrice <= 0 || newQty <= 0) {
        alert('Dados invalidos. Verifique nome, preco e estoque.');
        return;
      }

      product.name = newName.trim();
      product.price = newPrice;
      product.qty = newQty;
      renderAll();
    }
  });

  qs('bannedList').addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.dataset.action !== 'remove-banned') return;
    const idx = Number(target.dataset.index);
    if (!Number.isFinite(idx)) return;
    state.bannedClients.splice(idx, 1);
    renderAll();
  });

  qs('previousLives').addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const action = target.dataset.action;
    const liveId = target.dataset.liveId;
    if (!action || !liveId) return;

    const live = state.previousLives.find((l) => String(l.id || '') === String(liveId));
    if (!live) return;

    if (action === 'delete-live-history') {
      state.previousLives = state.previousLives.filter((l) => String(l.id || '') !== String(liveId));
      renderAll();
      return;
    }

    if (action === 'download-live-pdf') {
      const liveForPdf = {
        ...live,
        clients: live.clients || buildClientPlanDataFromSales(live.allSales || [])
      };
      const html = buildPdfHtml(liveForPdf);
      const win = window.open('', '_blank');
      if (!win) {
        alert('Nao foi possivel abrir a janela do PDF. Verifique bloqueio de pop-up.');
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      win.print();
      return;
    }

    if (action === 'view-live-history') {
      const salesRows = (live.allSales || []).length
        ? live.allSales.map((s) => `${s.qty} ${s.product} - @${s.client} - ${brl(s.qty * s.price)}`).join('\n')
        : 'Sem vendas registradas nessa live.';
      alert(
        `Historico da live\n\n` +
        `Data: ${live.date || 'Sem data'}\n` +
        `Nome: ${live.theme || 'Sem tema'}\n` +
        `Status: ${live.status || 'Encerrada'}\n` +
        `Total: ${brl(Number(live.total || 0))}\n\n` +
        `${salesRows}`
      );
    }
  });

  qs('btnPdf').addEventListener('click', () => {
    const html = buildPdfHtml(buildCurrentLiveDataSnapshot());
    const win = window.open('', '_blank');
    if (!win) {
      alert('Nao foi possivel abrir a janela do PDF. Verifique bloqueio de pop-up.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  });
}

addEvents();
renderAll();




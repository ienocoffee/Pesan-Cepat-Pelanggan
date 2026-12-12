let storeProducts = [];
let storePromos = [];
let storeInfo = {};
let customerCart = [];
let proofBase64 = '';
let draftQrisBase64 = '';
let draftMenuPhotos = {};
let lastCompletedOrder = null;

document.addEventListener('DOMContentLoaded', () => {
  setDefaultPickupTime();

  if (customerConfig.cachedData) {
    applyLoadedStoreData(customerConfig.cachedData);
  }
  loadStoreData(false);
});

function setDefaultPickupTime() {
  const pickupSelect = document.getElementById('order-pickup');
  if (!pickupSelect) return;

  const currentHour = new Date().getHours();
  let defaultHour = currentHour + 1;

  if (defaultHour < 10 || defaultHour > 21) {
    defaultHour = 10;
  }

  pickupSelect.value = String(defaultHour).padStart(2, '0') + ':00';
}

function openCheckoutModal() {
  document.getElementById('modal-checkout').classList.remove('hidden');
}

function closeCheckoutModal() {
  document.getElementById('modal-checkout').classList.add('hidden');
}

async function loadStoreData(showAlert = false) {
  const url = customerConfig.gsheetUrl;
  if (!url) {
    document.getElementById('cust-store-name').textContent = 'Kedai (Belum Terhubung Cloud)';
    if (showAlert) alert('URL Google Apps Script belum diatur. Klik ikon kunci (🔒) di pojok kanan atas untuk mengatur.');
    return;
  }

  try {
    const res = await fetch(`${url}?action=GET_MENU&t=${Date.now()}`);
    const data = await res.json();
    if (data && data.status === 'ok') {
      customerConfig.cachedData = data;
      saveCustomerConfig();
      applyLoadedStoreData(data);
      if (showAlert) alert('Data menu, promo, dan profil kedai berhasil diperbarui!');
    }
  } catch (err) {
    if (showAlert) alert('Gagal mengambil data dari Google Sheets. Periksa koneksi internet atau URL Web App.');
  }
}

function applyLoadedStoreData(data) {
  storeProducts = data.products || [];
  storePromos = (data.promos || []).filter(p => p.channel === 'BOTH' || p.channel === 'FAST_ORDER');
  storeInfo = data.storeInfo || {};

  document.getElementById('cust-store-name').textContent = storeInfo.storeName || 'Kedai Pesan Cepat';
  document.getElementById('cust-store-address').textContent = storeInfo.storeAddress || '';

  const logoEl = document.getElementById('cust-store-logo');
  if (storeInfo.storeLogo) {
    logoEl.src = storeInfo.storeLogo;
    logoEl.classList.remove('hidden');
  } else {
    logoEl.classList.add('hidden');
  }

  const waEl = document.getElementById('cust-store-wa');
  if (storeInfo.storeWa) {
    waEl.textContent = 'WA: ' + storeInfo.storeWa;
    waEl.classList.remove('hidden');
  } else {
    waEl.classList.add('hidden');
  }

  const socEl = document.getElementById('cust-store-social');
  if (storeInfo.storeSocial) {
    socEl.textContent = storeInfo.storeSocial;
    socEl.classList.remove('hidden');
  } else {
    socEl.classList.add('hidden');
  }

  const qrisArea = document.getElementById('qris-display-area');
  if (storeInfo.qrisImage) {
    qrisArea.innerHTML = `<img src="${storeInfo.qrisImage}" alt="QRIS Pembayaran" class="qris-img" />`;
  } else {
    qrisArea.innerHTML = `<p class="empty-msg">Gambar QRIS belum diunggah oleh admin.</p>`;
  }

  const catSelect = document.getElementById('menu-category');
  const categories = [...new Set(storeProducts.map(p => p.category).filter(Boolean))];
  catSelect.innerHTML = `<option value="ALL">Semua Menu</option>` +
    categories.map(c => `<option value="${c}">${c}</option>`).join('');

  renderCustomerPromos();
  renderCustomerMenu();
}

function renderCustomerPromos() {
  const banner = document.getElementById('active-promos-banner');
  const select = document.getElementById('cust-promo-select');

  if (storePromos.length === 0) {
    banner.classList.add('hidden');
    select.innerHTML = `<option value="">-- Tidak Ada Promo Aktif --</option>`;
    return;
  }

  banner.classList.remove('hidden');
  banner.innerHTML = `<strong>Promo Tersedia:</strong> ` + storePromos.map(pr => {
    const val = pr.discountType === 'PERCENT' ? `${pr.discountValue}%` : formatRupiah(pr.discountValue);
    return `${pr.name} (Diskon ${val})`;
  }).join(' • ');

  select.innerHTML = `<option value="">-- Pilih Promo (Opsional) --</option>` +
    storePromos.map(pr => {
      const val = pr.discountType === 'PERCENT' ? `${pr.discountValue}%` : formatRupiah(pr.discountValue);
      return `<option value="${pr.id}">${pr.name} (-${val})</option>`;
    }).join('');
}

function renderCustomerMenu() {
  const grid = document.getElementById('customer-menu-grid');
  const query = (document.getElementById('menu-search').value || '').toLowerCase();
  const cat = document.getElementById('menu-category').value;

  const filtered = storeProducts.filter(p => {
    const matchName = p.name.toLowerCase().includes(query);
    const matchCat = cat === 'ALL' || p.category === cat;
    return matchName && matchCat;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<p class="empty-msg" style="grid-column:1/-1;">Menu belum tersedia.</p>`;
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const inCart = customerCart.find(c => c.productId === p.id);
    const btnLabel = inCart ? `+ Tambah (${inCart.qty} di keranjang)` : '+ Tambah';

    return `
      <div class="menu-card">
        ${p.image
          ? `<img src="${p.image}" alt="${p.name}" class="menu-thumb" />`
          : `<div class="menu-placeholder">Tanpa Foto</div>`
        }
        <div class="menu-info">
          <span class="menu-cat">${p.category}</span>
          <h3>${p.name}</h3>
          <span class="menu-price">${formatRupiah(p.price)}</span>
          <button class="btn-add-menu" onclick="addCustomerCart('${p.id}')">${btnLabel}</button>
        </div>
      </div>
    `;
  }).join('');
}

function addCustomerCart(productId) {
  const prod = storeProducts.find(p => p.id === productId);
  if (!prod) return;

  const existing = customerCart.find(c => c.productId === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    customerCart.push({
      productId: prod.id,
      name: prod.name,
      price: prod.price,
      qty: 1
    });
  }
  renderCustomerCart();
  renderCustomerMenu();
}

function updateCustomerQty(productId, delta) {
  const idx = customerCart.findIndex(c => c.productId === productId);
  if (idx === -1) return;
  customerCart[idx].qty += delta;
  if (customerCart[idx].qty <= 0) {
    customerCart.splice(idx, 1);
  }
  renderCustomerCart();
  renderCustomerMenu();

  if (customerCart.length === 0) {
    closeCheckoutModal();
  }
}

function renderCustomerCart() {
  const list = document.getElementById('cust-cart-list');
  const floatingBar = document.getElementById('floating-cart-bar');

  if (customerCart.length === 0) {
    list.innerHTML = `<p class="empty-msg">Belum ada menu dipilih.</p>`;
    floatingBar.classList.add('hidden');
  } else {
    list.innerHTML = customerCart.map(item => `
      <div class="cart-row">
        <div>
          <strong>${item.name}</strong><br>
          <small>${formatRupiah(item.price)} x ${item.qty}</small>
        </div>
        <div class="qty-box">
          <button type="button" onclick="updateCustomerQty('${item.productId}', -1)">-</button>
          <span>${item.qty}</span>
          <button type="button" onclick="updateCustomerQty('${item.productId}', 1)">+</button>
        </div>
      </div>
    `).join('');
    floatingBar.classList.remove('hidden');
  }

  recalculateCustomerTotal();
}

function recalculateCustomerTotal() {
  const subtotal = customerCart.reduce((sum, i) => sum + (i.price * i.qty), 0);
  const totalItems = customerCart.reduce((sum, i) => sum + i.qty, 0);
  const promoId = document.getElementById('cust-promo-select').value;
  let discount = 0;

  if (promoId) {
    const promo = storePromos.find(p => p.id === promoId);
    if (promo) {
      const targetIds = promo.targetId ? promo.targetId.split(',').map(s => s.trim()).filter(Boolean) : [];
      let eligibleAmount = 0;

      if (promo.targetType === 'ALL') {
        eligibleAmount = subtotal;
      } else if (promo.targetType === 'SINGLE') {
        customerCart.forEach(item => {
          if (targetIds.includes(item.productId)) eligibleAmount += item.price * item.qty;
        });
      } else if (promo.targetType === 'BUNDLE') {
        const hasAll = targetIds.length > 0 && targetIds.every(id => customerCart.some(c => c.productId === id));
        if (hasAll) {
          customerCart.forEach(item => {
            if (targetIds.includes(item.productId)) eligibleAmount += item.price * item.qty;
          });
        }
      }

      if (eligibleAmount > 0) {
        discount = promo.discountType === 'PERCENT'
          ? Math.round((eligibleAmount * promo.discountValue) / 100)
          : Math.min(eligibleAmount, promo.discountValue);
      }
    }
  }

  const total = Math.max(0, subtotal - discount);
  document.getElementById('cust-subtotal').textContent = formatRupiah(subtotal);
  document.getElementById('cust-discount').textContent = '- ' + formatRupiah(discount);
  document.getElementById('cust-total').textContent = formatRupiah(total);

  document.getElementById('floating-cart-count').textContent = `${totalItems} Item`;
  document.getElementById('floating-cart-total').textContent = formatRupiah(total);

  return { subtotal, discount, total };
}

async function previewProofImage(event) {
  const file = event.target.files[0];
  if (!file) {
    proofBase64 = '';
    return;
  }
  try {
    proofBase64 = await compressImageToBase64(file, 540, 0.65);
    const img = document.getElementById('proof-preview');
    img.src = proofBase64;
    img.classList.remove('hidden');
  } catch (e) {
    alert('Gagal memproses gambar bukti pembayaran.');
  }
}

async function submitFastOrder(event) {
  event.preventDefault();

  if (customerCart.length === 0) {
    alert('Silakan pilih minimal 1 produk sebelum checkout.');
    return;
  }

  const url = customerConfig.gsheetUrl;
  if (!url) {
    alert('Aplikasi belum terhubung ke server kasir. Hubungi admin kedai.');
    return;
  }

  const customerName = document.getElementById('order-name').value.trim();
  const customerWa = document.getElementById('order-wa').value.trim();
  const pickupTime = document.getElementById('order-pickup').value;

  if (!customerName || !customerWa || !pickupTime) {
    alert('Nama, Nomor WhatsApp, dan Waktu Pengambilan wajib diisi.');
    return;
  }

  if (!proofBase64) {
    alert('Wajib melampirkan bukti gambar pembayaran QRIS.');
    return;
  }

  const selectedPromoId = document.getElementById('cust-promo-select').value || '';
  const { subtotal, discount, total } = recalculateCustomerTotal();
  const btn = document.getElementById('btn-submit-order');
  btn.disabled = true;
  btn.textContent = '⏳ Mengirim Pesanan...';

  const orderPayload = {
    id: 'ORD-' + Date.now().toString().slice(-6),
    createdAt: new Date().toLocaleString('id-ID'),
    customerName,
    customerWa,
    pickupTime,
    promoId: selectedPromoId,
    subtotal,
    discount,
    total,
    items: customerCart.map(c => ({
      productId: c.productId,
      name: c.name,
      qty: c.qty,
      price: c.price
    })),
    proofImage: proofBase64
  };

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'NEW_FAST_ORDER',
        order: orderPayload
      })
    });

    lastCompletedOrder = orderPayload;
    closeCheckoutModal();
    generateAndDownloadReceipt(orderPayload);

    document.getElementById('success-detail').innerHTML =
      `No. Order: <strong>${orderPayload.id}</strong><br>Atas nama <strong>${customerName}</strong> (${customerWa})<br>Pengambilan pukul <strong>${pickupTime}</strong>.`;
    document.getElementById('modal-success').classList.remove('hidden');
  } catch (err) {
    alert('Gagal mengirim pesanan. Periksa koneksi internet Anda dan coba lagi.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Kirim Pesanan ke Kasir';
  }
}

function downloadLastCustomerReceipt() {
  if (lastCompletedOrder) {
    generateAndDownloadReceipt(lastCompletedOrder);
  }
}

function generateAndDownloadReceipt(order) {
  const canvas = document.createElement('canvas');
  const width = 420;
  const lineHeight = 24;
  const headerLines = 6;
  const itemLines = order.items.length * 2;
  const footerLines = 10;
  const height = 90 + (headerLines + itemLines + footerLines) * lineHeight;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#5e7c60';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  let y = 44;
  const centerX = width / 2;

  ctx.fillStyle = '#3f5841';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((storeInfo.storeName || 'KEDAI PESAN CEPAT').toUpperCase(), centerX, y);
  y += 22;

  ctx.fillStyle = '#586959';
  ctx.font = '13px sans-serif';
  if (storeInfo.storeAddress) {
    ctx.fillText(storeInfo.storeAddress.slice(0, 48), centerX, y);
    y += 18;
  }
  if (storeInfo.storeWa) {
    ctx.fillText('WA Kedai: ' + storeInfo.storeWa, centerX, y);
    y += 22;
  }

  ctx.strokeStyle = '#b8c9b9';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(width - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 24;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#223023';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`No. Order : ${order.id}`, 24, y); y += lineHeight;
  ctx.font = '13px monospace';
  ctx.fillText(`Waktu     : ${order.createdAt}`, 24, y); y += lineHeight;
  ctx.fillText(`Pelanggan : ${order.customerName}`, 24, y); y += lineHeight;
  ctx.fillText(`No. WA    : ${order.customerWa}`, 24, y); y += lineHeight;
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`Ambil Jam : ${order.pickupTime}`, 24, y); y += 18;

  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(width - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 24;

  order.items.forEach(item => {
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#223023';
    ctx.fillText(item.name, 24, y);
    y += 20;

    ctx.font = '13px monospace';
    ctx.fillStyle = '#586959';
    ctx.fillText(`${item.qty} x ${formatRupiah(item.price)}`, 32, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#223023';
    ctx.fillText(formatRupiah(item.qty * item.price), width - 24, y);
    y += 24;
  });

  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(width - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 24;

  ctx.font = '13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Subtotal', 24, y);
  ctx.textAlign = 'right';
  ctx.fillText(formatRupiah(order.subtotal), width - 24, y);
  y += lineHeight;

  if (order.discount > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3f5841';
    ctx.fillText('Diskon Promo', 24, y);
    ctx.textAlign = 'right';
    ctx.fillText('- ' + formatRupiah(order.discount), width - 24, y);
    y += lineHeight;
  }

  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#223023';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL (QRIS)', 24, y);
  ctx.textAlign = 'right';
  ctx.fillText(formatRupiah(order.total), width - 24, y);
  y += 28;

  ctx.textAlign = 'center';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#5e7c60';
  ctx.fillText('STATUS: MENUNGGU KONFIRMASI KASIR', centerX, y);
  y += 20;
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#586959';
  ctx.fillText('Tunjukkan struk ini saat pengambilan di kedai.', centerX, y);

  const link = document.createElement('a');
  link.download = `Struk_${order.id}_${order.customerName.replace(/\s+/g, '_')}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function resetAfterOrder() {
  document.getElementById('modal-success').classList.add('hidden');
  customerCart = [];
  proofBase64 = '';
  document.getElementById('checkout-form').reset();
  setDefaultPickupTime();
  document.getElementById('proof-preview').classList.add('hidden');
  renderCustomerCart();
  renderCustomerMenu();
}

// PENGATURAN TERKUNCI PIN
function openCustomerSettings() {
  const validPin = String(customerConfig.settingsPin || '1234').trim();
  const input = prompt('Masukkan PIN Pengaturan:');
  if (input === null) return;
  if (input.trim() !== validPin) {
    alert('PIN salah! Akses ditolak.');
    return;
  }

  document.getElementById('cfg-gsheet-url').value = customerConfig.gsheetUrl || '';
  document.getElementById('cfg-pin').value = validPin;

  const qrisPrev = document.getElementById('cfg-qris-preview');
  if (storeInfo.qrisImage) {
    qrisPrev.src = storeInfo.qrisImage;
    qrisPrev.classList.remove('hidden');
  } else {
    qrisPrev.classList.add('hidden');
  }

  draftQrisBase64 = '';
  draftMenuPhotos = {};

  const listEl = document.getElementById('settings-menu-photo-list');
  if (storeProducts.length === 0) {
    listEl.innerHTML = `<p class="empty-msg">Belum ada data produk dari Kasir POS. Pastikan URL Web App sudah terhubung.</p>`;
  } else {
    listEl.innerHTML = storeProducts.map(p => `
      <div class="photo-admin-row">
        <div style="display:flex; align-items:center; gap:10px;">
          <img id="adm-thumb-${p.id}" src="${p.image || ''}" alt="" />
          <div>
            <strong>${p.name}</strong><br>
            <small>${p.category} • ${formatRupiah(p.price)}</small>
          </div>
        </div>
        <div style="width:140px;">
          <input type="file" accept="image/*" onchange="handleMenuPhotoChange(event, '${p.id}')" />
        </div>
      </div>
    `).join('');
  }

  document.getElementById('view-order').classList.add('hidden');
  document.getElementById('floating-cart-bar').classList.add('hidden');
  document.getElementById('view-settings').classList.remove('hidden');
}

function closeCustomerSettings() {
  document.getElementById('view-settings').classList.add('hidden');
  document.getElementById('view-order').classList.remove('hidden');
  if (customerCart.length > 0) {
    document.getElementById('floating-cart-bar').classList.remove('hidden');
  }
}

async function handleQrisUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  draftQrisBase64 = await compressImageToBase64(file, 450, 0.7);
  const prev = document.getElementById('cfg-qris-preview');
  prev.src = draftQrisBase64;
  prev.classList.remove('hidden');
}

async function handleMenuPhotoChange(event, productId) {
  const file = event.target.files[0];
  if (!file) return;
  const compressed = await compressImageToBase64(file, 360, 0.65);
  draftMenuPhotos[productId] = compressed;
  const thumb = document.getElementById(`adm-thumb-${productId}`);
  if (thumb) thumb.src = compressed;
}

async function saveCustomerSettings() {
  const newUrl = document.getElementById('cfg-gsheet-url').value.trim();
  const newPin = document.getElementById('cfg-pin').value.trim() || '1234';

  customerConfig.gsheetUrl = newUrl;
  customerConfig.settingsPin = newPin;
  saveCustomerConfig();

  if (!newUrl) {
    alert('Pengaturan lokal disimpan. Isi URL Web App Google Apps Script untuk sinkronisasi cloud.');
    return;
  }

  const btn = document.getElementById('btn-save-assets');
  btn.disabled = true;
  btn.textContent = '⏳ Menyimpan ke Google Sheets...';

  try {
    if (draftQrisBase64 || Object.keys(draftMenuPhotos).length > 0) {
      await fetch(newUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'SAVE_CUSTOMER_ASSETS',
          qrisImage: draftQrisBase64 || null,
          menuPhotos: draftMenuPhotos
        })
      });
    }

    setTimeout(async () => {
      await loadStoreData(false);
      alert('Pengaturan, foto menu, dan QRIS berhasil disimpan ke Cloud!');
      closeCustomerSettings();
    }, 1200);
  } catch (err) {
    alert('Gagal menyimpan aset ke cloud. Periksa koneksi internet Anda.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan & Kirim Foto ke Cloud';
  }
}

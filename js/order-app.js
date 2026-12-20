let activeCategory = 'Semua';
let custCart = [];
let uploadedProofBase64 = '';
let lastSubmittedOrder = null;

function formatRp(num) {
  return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 3200);
}

function formatWaPhone(raw) {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

function buildWaLink(phoneRaw, messageText) {
  const phone = formatWaPhone(phoneRaw);
  if (!phone || phone.length < 10) return '#';
  const encoded = encodeURIComponent(messageText || '');
  return ['https://', 'whatsapp.com', '/send?phone=', phone, '&text=', encoded].join('');
}

// Mengisi opsi waktu pengambilan: paling atas "Ambil kurang dari 30 menit",
// diikuti jam bulat 08:00 - 21:00 yang waktunya minimal +30 menit dari jam sekarang
function populatePickupTimeOptions() {
  const selectEl = document.getElementById('cust-pickup-time');
  if (!selectEl) return;

  const prevValue = selectEl.value;
  const now = new Date();
  const minAllowedTime = new Date(now.getTime() + 30 * 60000);

  const optionsHtml = [
    '<option value="Ambil kurang dari 30 menit">Ambil kurang dari 30 menit</option>'
  ];

  for (let hour = 8; hour <= 21; hour++) {
    const slotDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
    if (slotDate.getTime() >= minAllowedTime.getTime()) {
      const label = String(hour).padStart(2, '0') + ':00 WIB';
      optionsHtml.push(`<option value="${label}">${label}</option>`);
    }
  }

  selectEl.innerHTML = optionsHtml.join('');

  if (prevValue && Array.from(selectEl.options).some(o => o.value === prevValue)) {
    selectEl.value = prevValue;
  }
}

function downloadOrderReceiptImage(tx) {
  if (!tx) return;
  const s = OrderCloudData.settings || {};
  const shopName = (s.shopName || 'IENO COFFEE').toUpperCase();
  const address = s.address || '';
  const shopWa = s.waNumber || '';

  const lineItems = tx.items || [];
  const canvasWidth = 420;
  const baseHeight = 360 + (lineItems.length * 44) + (tx.note ? 28 : 0);

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = baseHeight;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasWidth, baseHeight);

  ctx.fillStyle = '#2c4a3b';
  ctx.fillRect(0, 0, canvasWidth, 12);

  let y = 42;
  ctx.fillStyle = '#1b2821';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(shopName, canvasWidth / 2, y);

  y += 20;
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#53665b';
  if (address) {
    ctx.fillText(address.slice(0, 48), canvasWidth / 2, y);
    y += 17;
  }
  if (shopWa) {
    ctx.fillText('WhatsApp Kedai: ' + shopWa, canvasWidth / 2, y);
    y += 18;
  }

  ctx.strokeStyle = '#bfd0c5';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(canvasWidth - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 24;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1b2821';
  ctx.font = '13px monospace';
  ctx.fillText(`No. Order   : ${tx.id}`, 24, y); y += 20;
  ctx.fillText(`Waktu Pesan : ${tx.date}`, 24, y); y += 20;
  ctx.fillText(`Pelanggan   : ${tx.customerName}`, 24, y); y += 20;
  ctx.fillText(`No. WA      : ${tx.waNumber}`, 24, y); y += 20;
  ctx.fillText(`Waktu Ambil : ${tx.pickupTime}`, 24, y); y += 20;
  ctx.fillText(`Pembayaran  : QRIS (Bukti Terlampir)`, 24, y); y += 16;

  ctx.strokeStyle = '#bfd0c5';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(canvasWidth - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 24;
  lineItems.forEach(item => {
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(item.name, 24, y);
    y += 18;
    ctx.font = '12px monospace';
    ctx.fillText(`  ${item.qty} x ${formatRp(item.price)}`, 24, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatRp(item.qty * item.price), canvasWidth - 24, y);
    ctx.textAlign = 'left';
    y += 22;
  });

  ctx.strokeStyle = '#bfd0c5';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(24, y);
  ctx.lineTo(canvasWidth - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 22;
  ctx.font = '13px monospace';
  ctx.fillText('Subtotal', 24, y);
  ctx.textAlign = 'right';
  ctx.fillText(formatRp(tx.subtotal), canvasWidth - 24, y);
  ctx.textAlign = 'left';
  y += 20;

  if (tx.discount > 0) {
    ctx.fillStyle = '#2f7d4d';
    ctx.fillText('Diskon Promo', 24, y);
    ctx.textAlign = 'right';
    ctx.fillText('- ' + formatRp(tx.discount), canvasWidth - 24, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1b2821';
    y += 20;
  }

  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#2c4a3b';
  ctx.fillText('TOTAL BAYAR', 24, y);
  ctx.textAlign = 'right';
  ctx.fillText(formatRp(tx.total), canvasWidth - 24, y);
  ctx.textAlign = 'left';
  y += 24;

  if (tx.note) {
    ctx.font = '12px monospace';
    ctx.fillStyle = '#53665b';
    ctx.fillText(`Catatan: ${tx.note}`, 24, y);
    y += 20;
  }

  ctx.textAlign = 'center';
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#53665b';
  ctx.fillText('Terima kasih telah memesan di ' + shopName, canvasWidth / 2, y + 10);

  const link = document.createElement('a');
  link.download = `Struk_${tx.id}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function reDownloadLastReceipt() {
  if (lastSubmittedOrder) {
    downloadOrderReceiptImage(lastSubmittedOrder);
  }
}

function compressProofImage(file, maxWidth = 480) {
  return new Promise((resolve) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function previewPaymentProof(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    uploadedProofBase64 = '';
    document.getElementById('proof-preview-img').classList.add('hidden');
    return;
  }
  uploadedProofBase64 = await compressProofImage(file, 480);
  const imgEl = document.getElementById('proof-preview-img');
  if (uploadedProofBase64) {
    imgEl.src = uploadedProofBase64;
    imgEl.classList.remove('hidden');
  }
}

function getOnlinePromos() {
  return (OrderCloudData.promos || []).filter(p => p.active && (p.channel === 'all' || p.channel === 'online'));
}

function applyCustomerBranding() {
  const s = OrderCloudData.settings || {};
  document.getElementById('order-shop-name').textContent = s.shopName || 'IENO COFFEE';
  document.getElementById('order-shop-address').textContent = s.address || 'Pesan cepat dan ambil di kedai';

  if (s.logoBase64) {
    document.getElementById('order-shop-logo').src = s.logoBase64;
    document.getElementById('order-shop-logo').classList.remove('hidden');
    document.getElementById('order-logo-fallback').classList.add('hidden');
  }

  const sosmedEl = document.getElementById('order-shop-sosmed');
  if (s.socialMedia) {
    sosmedEl.textContent = 'Sosmed: ' + s.socialMedia;
    sosmedEl.classList.remove('hidden');
  } else {
    sosmedEl.classList.add('hidden');
  }

  const waLinkEl = document.getElementById('order-shop-wa-link');
  const cleanWa = formatWaPhone(s.waNumber);
  if (cleanWa) {
    waLinkEl.href = buildWaLink(
      s.waNumber,
      `Halo ${s.shopName || 'IENO COFFEE'}, saya ingin bertanya mengenai pesanan.`
    );
    waLinkEl.onclick = null;
    waLinkEl.textContent = `Chat WA Kedai: ${s.waNumber}`;
    waLinkEl.classList.remove('hidden');
  } else {
    waLinkEl.classList.add('hidden');
  }

  const qrisImg = document.getElementById('cust-qris-img');
  const qrisEmpty = document.getElementById('cust-qris-empty');
  if (s.qrisBase64) {
    qrisImg.src = s.qrisBase64;
    qrisImg.classList.remove('hidden');
    qrisEmpty.classList.add('hidden');
  } else {
    qrisImg.classList.add('hidden');
    qrisEmpty.classList.remove('hidden');
  }

  const promos = getOnlinePromos();
  const banner = document.getElementById('online-promo-banner');
  if (promos.length > 0) {
    banner.textContent = 'Promo Spesial: ' + promos.map(p => p.name).join(' | ');
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function renderOrderCategories() {
  const cats = ['Semua', ...(OrderCloudData.productCategories || [])];
  const wrap = document.getElementById('order-categories');
  wrap.innerHTML = cats.map(c => `
    <button class="cat-pill ${activeCategory === c ? 'active' : ''}" onclick="setOrderCategory('${c}')">${c}</button>
  `).join('');
}

function setOrderCategory(cat) {
  activeCategory = cat;
  renderOrderCategories();
  renderCustomerMenu();
}

function renderCustomerMenu() {
  const keyword = (document.getElementById('order-search').value || '').toLowerCase();
  const promos = getOnlinePromos();

  const visibleProducts = (OrderCloudData.products || []).filter(p => {
    const isOnline = p.availableOnline !== false;
    const matchCat = activeCategory === 'Semua' || p.category === activeCategory;
    const matchKey = p.name.toLowerCase().includes(keyword);
    return isOnline && matchCat && matchKey;
  });

  const container = document.getElementById('customer-menu-grid');
  if (visibleProducts.length === 0) {
    container.innerHTML = '<p class="muted" style="grid-column:1/-1;text-align:center;padding:24px;">Menu tidak ditemukan.</p>';
    return;
  }

  container.innerHTML = visibleProducts.map(p => {
    const inCart = custCart.find(c => c.productId === p.id);
    const promo = promos.find(pr => pr.type === 'all' || (pr.productIds || []).includes(p.id));
    return `
      <div class="square-card">
        <div class="square-photo-wrap">
          ${p.photoBase64
            ? `<img src="${p.photoBase64}" class="square-photo" alt="${p.name}" />`
            : `<div class="square-photo-placeholder">MENU</div>`
          }
          ${promo ? `<span class="square-promo-badge">${promo.name}</span>` : ''}
        </div>
        <div class="square-body">
          <div>
            <div class="square-name">${p.name}</div>
            <div class="square-cat">${p.category}</div>
          </div>
          <div class="square-footer">
            <div class="square-price">${formatRp(p.price)}</div>
            ${inCart
              ? `<div class="qty-action">
                  <button class="btn-qty" onclick="changeCustQty('${p.id}', -1)">-</button>
                  <strong>${inCart.qty}</strong>
                  <button class="btn-qty" onclick="changeCustQty('${p.id}', 1)">+</button>
                </div>`
              : `<button class="btn-add" onclick="addCustItem('${p.id}')">Tambah</button>`
            }
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function addCustItem(productId) {
  const prod = (OrderCloudData.products || []).find(p => p.id === productId);
  if (!prod) return;
  custCart.push({
    productId: prod.id,
    name: prod.name,
    price: Number(prod.price),
    hpp: Number(prod.hpp || 0),
    qty: 1
  });
  updateFloatingCart();
  renderCustomerMenu();
}

function changeCustQty(productId, delta) {
  const item = custCart.find(c => c.productId === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    custCart = custCart.filter(c => c.productId !== productId);
  }
  updateFloatingCart();
  renderCustomerMenu();
  if (!document.getElementById('checkout-modal').classList.contains('hidden')) {
    renderCheckoutItems();
  }
}

function computeOnlineOrderTotals() {
  let subtotal = 0;
  let discount = 0;
  let totalHpp = 0;
  const promos = getOnlinePromos();

  custCart.forEach(item => {
    const line = item.price * item.qty;
    subtotal += line;
    totalHpp += item.hpp * item.qty;

    const pMatch = promos.find(pr => pr.type === 'all' || (pr.type === 'single' && (pr.productIds || []).includes(item.productId)));
    if (pMatch) {
      discount += pMatch.discountType === 'percent'
        ? line * (Number(pMatch.discountValue) / 100)
        : Number(pMatch.discountValue) * item.qty;
    }
  });

  promos.filter(pr => pr.type === 'bundle' && Array.isArray(pr.productIds) && pr.productIds.length > 0).forEach(bundle => {
    const completeBundle = bundle.productIds.every(pid => custCart.some(c => c.productId === pid));
    if (completeBundle) {
      discount += bundle.discountType === 'percent'
        ? subtotal * (Number(bundle.discountValue) / 100)
        : Number(bundle.discountValue);
    }
  });

  discount = Math.min(subtotal, Math.round(discount));
  const total = Math.max(0, subtotal - discount);
  return { subtotal, discount, total, totalHpp };
}

function updateFloatingCart() {
  const bar = document.getElementById('floating-cart');
  const totalItems = custCart.reduce((s, i) => s + i.qty, 0);
  if (totalItems === 0) {
    bar.classList.add('hidden');
    return;
  }
  const { total } = computeOnlineOrderTotals();
  document.getElementById('float-count').textContent = totalItems + ' Item Dipilih';
  document.getElementById('float-total').textContent = formatRp(total);
  bar.classList.remove('hidden');
}

function openCheckoutModal() {
  if (custCart.length === 0) return;

  populatePickupTimeOptions();
  renderCheckoutItems();
  applyCustomerBranding();
  document.getElementById('checkout-modal').classList.remove('hidden');
}

function closeCheckoutModal() {
  document.getElementById('checkout-modal').classList.add('hidden');
}

function renderCheckoutItems() {
  const wrap = document.getElementById('checkout-items');
  wrap.innerHTML = custCart.map(c => `
    <div class="co-item">
      <span>${c.name} <b>(${c.qty}x)</b></span>
      <span>${formatRp(c.price * c.qty)}</span>
    </div>
  `).join('');

  const { subtotal, discount, total } = computeOnlineOrderTotals();
  document.getElementById('co-subtotal').textContent = formatRp(subtotal);
  document.getElementById('co-discount').textContent = '- ' + formatRp(discount);
  document.getElementById('co-total').textContent = formatRp(total);
}

async function submitCustomerOrder() {
  const custName = document.getElementById('cust-name').value.trim();
  const waNumber = document.getElementById('cust-wa').value.trim();
  const pickupTime = document.getElementById('cust-pickup-time').value.trim();
  const note = document.getElementById('cust-note').value.trim();

  if (!custName) {
    showToast('Wajib mengisi Nama Pemesan.');
    document.getElementById('cust-name').focus();
    return;
  }
  if (!waNumber) {
    showToast('Wajib mengisi Nomor WhatsApp aktif.');
    document.getElementById('cust-wa').focus();
    return;
  }
  if (!pickupTime) {
    showToast('Wajib memilih Waktu Pengambilan di kedai.');
    document.getElementById('cust-pickup-time').focus();
    return;
  }
  if (!uploadedProofBase64) {
    showToast('Wajib melampirkan foto bukti pembayaran QRIS.');
    return;
  }

  const { subtotal, discount, total, totalHpp } = computeOnlineOrderTotals();
  const orderId = 'WEB-' + Date.now().toString().slice(-7);

  const tx = {
    id: orderId,
    date: new Date().toLocaleString('id-ID'),
    channel: 'Pesan Cepat (QRIS)',
    cashier: 'Self-Order',
    customerName: custName,
    waNumber: waNumber,
    pickupTime: pickupTime,
    paymentProofBase64: uploadedProofBase64,
    note: note,
    items: custCart.map(c => ({ productId: c.productId, name: c.name, qty: c.qty, price: c.price })),
    subtotal,
    discount,
    totalHpp,
    total,
    stockDeducted: false
  };

  const btn = document.getElementById('btn-submit-order');
  btn.disabled = true;
  btn.textContent = 'Mengirim pesanan dan mengunduh struk...';

  try {
    await submitOrderToCloud(tx);
  } catch (e) {}

  lastSubmittedOrder = tx;
  downloadOrderReceiptImage(tx);

  btn.disabled = false;
  btn.textContent = 'Kirim Pesanan dan Download Struk';

  closeCheckoutModal();
  showOrderSuccess(tx);

  custCart = [];
  uploadedProofBase64 = '';
  document.getElementById('cust-payment-proof').value = '';
  document.getElementById('proof-preview-img').classList.add('hidden');
  updateFloatingCart();
  renderCustomerMenu();
}

function showOrderSuccess(tx) {
  const s = OrderCloudData.settings || {};
  const receiptBox = document.getElementById('order-receipt-box');
  receiptBox.innerHTML = `
    <div><strong>No. Pesanan:</strong> ${tx.id}</div>
    <div><strong>Nama:</strong> ${tx.customerName}</div>
    <div><strong>No. WhatsApp:</strong> ${tx.waNumber}</div>
    <div><strong>Waktu Ambil di Kedai:</strong> ${tx.pickupTime}</div>
    <div><strong>Pembayaran:</strong> QRIS (Bukti Terlampir)</div>
    ${tx.note ? `<div><strong>Catatan:</strong> ${tx.note}</div>` : ''}
    <hr style="margin:8px 0;border:none;border-top:1px dashed var(--border);" />
    ${tx.items.map(i => `<div>- ${i.name} (${i.qty}x) : ${formatRp(i.price * i.qty)}</div>`).join('')}
    <div style="margin-top:8px;"><strong>Total Bayar: ${formatRp(tx.total)}</strong></div>
  `;

  const messageBody =
    `Halo *${s.shopName || 'IENO COFFEE'}*, saya telah melakukan pemesanan dan pembayaran QRIS:\n` +
    `- No. Order: *${tx.id}*\n` +
    `- Nama: *${tx.customerName}*\n` +
    `- No. WA: *${tx.waNumber}*\n` +
    `- Waktu Ambil: *${tx.pickupTime}*\n` +
    tx.items.map(i => `  * ${i.name} (${i.qty}x)`).join('\n') +
    `\n- Total QRIS: *${formatRp(tx.total)}*` +
    (tx.note ? `\n- Catatan: ${tx.note}` : '');

  const waBtn = document.getElementById('btn-wa-confirm');
  const waPhone = formatWaPhone(s.waNumber);
  if (waPhone) {
    waBtn.href = buildWaLink(s.waNumber, messageBody);
    waBtn.onclick = null;
    waBtn.classList.remove('hidden');
  } else {
    waBtn.classList.add('hidden');
  }

  document.getElementById('success-modal').classList.remove('hidden');
}

function closeSuccessModal() {
  document.getElementById('success-modal').classList.add('hidden');
}

populatePickupTimeOptions();
applyCustomerBranding();
renderOrderCategories();
renderCustomerMenu();
if (getOrderScriptUrl()) {
  fetchMenuFromCloud();
}

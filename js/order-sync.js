// MASUKKAN URL WEB APP GOOGLE APPS SCRIPT ANDA DI SINI:
const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbw1A0ljnnvm4aEVErc_WfMvn3Ul3L239E_Mx-sgHUgsZpuwKtRVS1Z0jajEt2keyE9SYA/exec';

const ORDER_CACHE_KEY = 'ieno_customer_cloud_cache_v3';

let OrderCloudData = loadOrderCache();

function loadOrderCache() {
  try {
    const raw = localStorage.getItem(ORDER_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return {
    settings: {
      shopName: 'IENO COFFEE',
      address: 'Jl. Kopi Nusantara No. 12',
      waNumber: '6281234567890',
      socialMedia: '@ienocoffee',
      logoBase64: '',
      qrisBase64: ''
    },
    productCategories: ['Signature Coffee', 'Milk Based'],
    products: [
      { id: 'prod-1', name: 'Es Kopi Susu Aren 16oz', category: 'Signature Coffee', price: 20000, hpp: 5500, availableOnline: true, photoBase64: '' }
    ],
    promos: []
  };
}

function getOrderScriptUrl() {
  if (!WEB_APP_URL || WEB_APP_URL.includes('GANTI_DENGAN_ID_DEPLOYMENT_ANDA')) return '';
  return WEB_APP_URL.trim();
}

async function fetchMenuFromCloud() {
  const url = getOrderScriptUrl();
  if (!url) return;
  try {
    const res = await fetch(url + '?action=getAll&t=' + Date.now());
    const json = await res.json();
    if (json && json.status === 'ok' && json.data) {
      OrderCloudData = { ...OrderCloudData, ...json.data };
      localStorage.setItem(ORDER_CACHE_KEY, JSON.stringify(OrderCloudData));
      applyCustomerBranding();
      renderOrderCategories();
      renderCustomerMenu();
    }
  } catch (err) {
    console.warn('Menggunakan cache lokal sementara');
  }
}

async function submitOrderToCloud(tx) {
  const url = getOrderScriptUrl();
  if (!url) return;
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'addTransaction', transaction: tx })
  });
}

setInterval(() => {
  if (getOrderScriptUrl()) fetchMenuFromCloud();
}, 30000);

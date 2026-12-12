// Tempel URL Web App Google Apps Script (/exec) yang sama dengan aplikasi Kasir POS di sini:
const DEFAULT_GSHEET_URL = 'https://script.google.com/macros/s/AKfycbx2P79ujg4kmoO6kPQCkJdeoGsbUlO7roc_X4iOmQ3j0Sh3Y8zFXmoII_eJ2Be82F2b/exec';

const CUST_STORAGE_KEY = 'PESAN_CEPAT_CFG_V1';

let customerConfig = loadCustomerConfig();

function loadCustomerConfig() {
  try {
    const raw = localStorage.getItem(CUST_STORAGE_KEY);
    if (!raw) {
      return {
        gsheetUrl: DEFAULT_GSHEET_URL,
        settingsPin: '1234',
        cachedData: null
      };
    }
    const parsed = JSON.parse(raw);
    return {
      gsheetUrl: parsed.gsheetUrl || DEFAULT_GSHEET_URL,
      settingsPin: parsed.settingsPin || '1234',
      cachedData: parsed.cachedData || null
    };
  } catch (e) {
    return { gsheetUrl: DEFAULT_GSHEET_URL, settingsPin: '1420', cachedData: null };
  }
}

function saveCustomerConfig() {
  localStorage.setItem(CUST_STORAGE_KEY, JSON.stringify(customerConfig));
}

function formatRupiah(num) {
  return 'Rp ' + (Number(num) || 0).toLocaleString('id-ID');
}

// Kompresi gambar otomatis (Base64) agar ringan disimpan di Google Sheets (< 45.000 karakter)
function compressImageToBase64(file, maxWidth = 480, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function (event) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

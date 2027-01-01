// Barcode helpers: checking numbers and reading the camera. Lookups are in lookup.js.

// Returns a tidy product barcode, or null if the number can't be right.
export function cleanBarcode(text) {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(digits)) return null;
  // Short codes come in two kinds with different check rules, so they are accepted as they are.
  if (digits.length === 8) return digits;
  const code = digits.padStart(13, "0"); // a 12-digit code is a 13-digit one starting with 0
  // The last digit is a check digit: digits times 1, 3, 1, 3... must add up to a multiple of 10.
  const sum = [...code].reduce((total, d, i) => total + d * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? code : null;
}

// The camera reads the same package many times a second. This says yes only the
// first time, until the package has been out of view for two seconds.
export function onceUntilGone(gapMs = 2000) {
  let last = null, lastSeen = 0;
  return (code, now = Date.now()) => {
    const isNew = code !== last || now - lastSeen > gapMs;
    last = code;
    lastSeen = now;
    return isNew;
  };
}

// The reader is a big file, so it loads only when someone first scans.
let loading;
function loadReader() {
  loading ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: "vendor/barcode-reader.js", onload: resolve });
    script.onerror = () => { loading = null; reject(new Error("Scanner did not load")); };
    document.head.append(script);
  });
  return loading;
}

// Starts the back camera and calls onCode for each barcode seen. Returns { stop }.
export async function startCamera(video, onCode) {
  await loadReader();
  const { BrowserMultiFormatOneDReader, BarcodeFormat } = window.ZXingBrowser;
  const reader = new BrowserMultiFormatOneDReader();
  reader.possibleFormats = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E];
  return reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video, (result) => {
    const code = result && cleanBarcode(result.getText());
    if (code) onCode(code);
  });
}

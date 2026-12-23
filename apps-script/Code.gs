const SESSION_TTL_SECONDS = 21600;

function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents);
    const action = request.action;

    if (action === "login") {
      return jsonResponse(login(request.password));
    }

    const token = requireSession(request.token);

    if (action === "logout") {
      CacheService.getScriptCache().remove(sessionKey(token));
      return jsonResponse({ ok: true });
    }
    if (action === "list") {
      return jsonResponse({ ok: true, ...readSheet() });
    }
    if (action === "upsert") {
      return jsonResponse({ ok: true, ...upsertRow(request.row, request.values) });
    }
    if (action === "delete") {
      return jsonResponse({ ok: true, ...deleteRow(request.row) });
    }

    throw new Error("Aksi tidak dikenal.");
  } catch (error) {
    Logger.log(error.stack || error.message);
    return jsonResponse({ ok: false, error: error.message || "Terjadi kesalahan." });
  }
}

function doGet() {
  return ContentService.createTextOutput(
    "Spreadsheet Manager backend aktif. Gunakan aplikasi web untuk mengakses data."
  );
}

function login(password) {
  const config = getConfig();
  if (typeof password !== "string" || password.length < 12) {
    throw new Error("Password aplikasi tidak valid.");
  }
  if (password !== config.password) {
    throw new Error("Password aplikasi salah.");
  }

  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(sessionKey(token), "active", SESSION_TTL_SECONDS);
  return { ok: true, token: token };
}

function requireSession(token) {
  if (typeof token !== "string" || token.length < 40) {
    throw new Error("Sesi tidak valid. Silakan masuk kembali.");
  }
  const cached = CacheService.getScriptCache().get(sessionKey(token));
  if (cached !== "active") {
    throw new Error("Sesi berakhir. Silakan masuk kembali.");
  }
  return token;
}

function sessionKey(token) {
  const version = PropertiesService.getScriptProperties().getProperty("AUTH_VERSION") || "1";
  return "sheet-manager-session:" + version + ":" + token;
}

function getConfig() {
  const properties = PropertiesService.getScriptProperties();
  const spreadsheetId = properties.getProperty("SPREADSHEET_ID");
  const sheetName = properties.getProperty("SHEET_NAME") || "Data";
  const password = properties.getProperty("APP_PASSWORD");

  if (!spreadsheetId || !password) {
    throw new Error("Konfigurasi backend belum lengkap.");
  }
  if (password.length < 12) {
    throw new Error("APP_PASSWORD harus memiliki sedikitnya 12 karakter.");
  }
  return { spreadsheetId: spreadsheetId, sheetName: sheetName, password: password };
}

function getSheet() {
  const config = getConfig();
  const spreadsheet = SpreadsheetApp.openById(config.spreadsheetId);
  const sheet = spreadsheet.getSheetByName(config.sheetName);
  if (!sheet) {
    throw new Error("Sheet \"" + config.sheetName + "\" tidak ditemukan.");
  }
  return sheet;
}

function readSheet() {
  const sheet = getSheet();
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) {
    throw new Error("Sheet belum memiliki header pada baris pertama.");
  }

  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  if (headers.some((header) => String(header).trim() === "")) {
    throw new Error("Semua header pada baris pertama harus diisi.");
  }

  const rows = [];
  if (lastRow > 1) {
    const values = sheet.getRange(2, 1, lastRow - 1, lastColumn).getDisplayValues();
    values.forEach((rowValues, index) => {
      rows.push({ row: index + 2, values: rowValues });
    });
  }

  return { headers: headers, rows: rows };
}

function upsertRow(rowNumber, values) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
    if (!Array.isArray(values) || values.length !== headers.length) {
      throw new Error("Jumlah nilai tidak sesuai dengan jumlah kolom.");
    }

    const safeValues = values.map(safeCell);
    if (rowNumber === null || rowNumber === undefined) {
      const targetRow = sheet.getLastRow() + 1;
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([safeValues]);
      return { row: targetRow };
    }

    const targetRow = Number(rowNumber);
    if (!Number.isInteger(targetRow) || targetRow < 2 || targetRow > sheet.getLastRow()) {
      throw new Error("Baris yang akan diubah tidak ditemukan.");
    }
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([safeValues]);
    return { row: targetRow };
  } finally {
    lock.releaseLock();
  }
}

function deleteRow(rowNumber) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const targetRow = Number(rowNumber);
    if (!Number.isInteger(targetRow) || targetRow < 2 || targetRow > sheet.getLastRow()) {
      throw new Error("Baris yang akan dihapus tidak ditemukan.");
    }
    sheet.deleteRow(targetRow);
    return {};
  } finally {
    lock.releaseLock();
  }
}

function safeCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/^[\s=+\-@]/.test(text)) {
    return "'" + text;
  }
  return text;
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

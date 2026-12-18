/**
 * SIP-HAN — Sistem Informasi Persuratan Pertahanan
 * Backend Google Apps Script: Simpan Draft Buat Surat ke Google Spreadsheet.
 *
 * Spreadsheet "Database SIP-HAN", tab DrafSurat.
 * Tanpa login pengguna: browser membuat kode perangkat acak sebagai pemilik
 * draf. Kode draf (id) adalah kunci untuk membuka draf di perangkat lain —
 * siapa pun yang memegang kode draf dapat membuka/menghapus draf itu.
 * Jangan bagikan kode draf surat yang bersifat rahasia.
 *
 * Pasang: tempel berkas ini ke proyek Apps Script baru, jalankan
 * setupSipHan() sekali (membuat spreadsheet + tab, atau isi
 * SPREADSHEET_ID di bawah bila spreadsheet sudah ada), lalu
 * Deploy > New deployment > Web app, Execute as Me, akses Anyone.
 * Salin URL /exec ke SIP_HAN_API_URL di buat-surat.html.
 * Frontend mengirim POST JSON sebagai text/plain (tanpa CORS preflight).
 */

var SPREADSHEET_ID = ''; // kosong = dibuat otomatis oleh setupSipHan()
var TAB = 'DrafSurat';
var HEADERS = ['id', 'pemilik_hash', 'judul', 'jenis',
  'data_json', 'data_json_2', 'data_json_3', 'data_json_4',
  'data_json_5', 'data_json_6', 'tanggal_dibuat', 'tanggal_diubah'];
var MAX_DRAFTS_PER_DEVICE = 100;
var MAX_JSON = 240000;

var FIELDS = ['jenis', 'kopSurat1', 'kopSurat2', 'kopNota1', 'kopNota2', 'nomor', 'tanggal', 'klasifikasi', 'lampiran',
  'lampiranPilihan', 'lampiranManual', 'hal', 'kepada', 'kota', 'dari',
  'dasar', 'pembuka', 'hari', 'pukul', 'tempat', 'pakaian', 'penutup',
  'jabatan', 'nama', 'pangkat', 'tembusan', 'daftar', 'daftarParaf'];

function setupSipHan() {
  var ss = spreadsheet_();
  ensureTab_(ss);
  return 'Database SIP-HAN siap: ' + ss.getUrl();
}

function doGet() {
  return json_({ok: true, service: 'SIP-HAN', draft: true});
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || '');
    if (action === 'save_draft') return json_(saveDraft_(body));
    if (action === 'load_draft') return json_(loadDraft_(body));
    if (action === 'list_drafts') return json_(listDrafts_(body));
    if (action === 'delete_draft') return json_(deleteDraft_(body));
    return json_({ok: false, error: 'Aksi tidak dikenal.'});
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  }
}

function spreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = SPREADSHEET_ID || props.getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create('Database SIP-HAN');
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function ensureTab_(ss) {
  var sh = ss.getSheetByName(TAB) || ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) sh.appendRow(HEADERS);
  return sh;
}

function rows_() {
  var sh = ensureTab_(spreadsheet_());
  var values = sh.getDataRange().getValues();
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var o = {rowNumber: r + 1};
    HEADERS.forEach(function(h, i) { o[h] = values[r][i]; });
    if (o.id) out.push(o);
  }
  return {sheet: sh, rows: out};
}

function hash_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    String(text), Utilities.Charset.UTF_8);
  return bytes.map(function(b) {
    return ('0' + (b & 0xff).toString(16)).slice(-2);
  }).join('');
}

function clean_(v, max) { return String(v == null ? '' : v).slice(0, max || 20000); }

function sanitize_(raw) {
  var data = {};
  raw = (raw && typeof raw === 'object') ? raw : {};
  FIELDS.forEach(function(k) { if (raw[k] !== undefined) data[k] = clean_(raw[k]); });
  data.paraf = !!raw.paraf;
  var pg = (raw.parafGeser && typeof raw.parafGeser === 'object') ? raw.parafGeser : {};
  function clampGeser_(v) { v = Number(v) || 0; return Math.max(-120, Math.min(120, Math.round(v * 10) / 10)); }
  data.parafGeser = {x: clampGeser_(pg.x), y: clampGeser_(pg.y)};
  data.tampilLampiran = raw.tampilLampiran !== false;
  var items = Array.isArray(raw.lampiranItems) ? raw.lampiranItems : [];
  data.lampiranItems = items.slice(0, 20).map(function(it) {
    it = (it && typeof it === 'object') ? it : {};
    var jenis = ['daftar','personel','nama','jadwal','anggaran','bebas'].indexOf(it.jenis) > -1 ? it.jenis : 'daftar';
    var kepala = Array.isArray(it.kepala) ? it.kepala.slice(0, 8).map(function(x) { return clean_(x, 200); }) : undefined;
    return {jenis: jenis, judul: clean_(it.judul, 500), isi: clean_(it.isi, 60000), kepala: kepala};
  });
  return data;
}

function splitJson_(data) {
  var text = JSON.stringify(data);
  if (text.length > MAX_JSON) throw new Error('Draf terlalu besar.');
  var parts = [];
  for (var i = 0; i < 6; i++) parts.push(text.slice(i * 40000, (i + 1) * 40000));
  return parts;
}

function readData_(row) {
  var text = ['data_json', 'data_json_2', 'data_json_3', 'data_json_4',
    'data_json_5', 'data_json_6'].map(function(k) {
    return String(row[k] || '');
  }).join('');
  try { return sanitize_(JSON.parse(text || '{}')); } catch (e) { return {}; }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function requireDevice_(body) {
  var device = clean_(body.deviceCode, 200).trim();
  if (device.length < 16) throw new Error('Kode perangkat tidak valid.');
  return hash_(device);
}

function saveDraft_(body) {
  var owner = requireDevice_(body);
  var data = sanitize_(body.data);
  var parts = splitJson_(data);
  var judul = clean_(data.hal || 'Tanpa hal', 300);
  return withLock_(function() {
    var t = rows_();
    var id = clean_(body.id, 100).trim();
    var now = new Date();
    var found = null;
    t.rows.forEach(function(r) { if (String(r.id) === id) found = r; });
    if (found) {
      if (String(found.pemilik_hash) !== owner) {
        throw new Error('Draf ini milik perangkat lain. Simpan sebagai draf baru.');
      }
      var vals = [found.id, owner, judul, data.jenis || ''].concat(parts)
        .concat([found.tanggal_dibuat || now, now]);
      t.sheet.getRange(found.rowNumber, 1, 1, HEADERS.length).setValues([vals]);
      return {ok: true, id: String(found.id), judul: judul,
        tanggal_diubah: now.toISOString(),
        message: 'Draft tersimpan di Google Spreadsheet.'};
    }
    var mine = t.rows.filter(function(r) {
      return String(r.pemilik_hash) === owner;
    }).length;
    if (mine >= MAX_DRAFTS_PER_DEVICE) {
      throw new Error('Draf perangkat ini sudah ' + MAX_DRAFTS_PER_DEVICE +
        '. Hapus draf lama dulu.');
    }
    id = Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
    t.sheet.appendRow([id, owner, judul, data.jenis || ''].concat(parts)
      .concat([now, now]));
    return {ok: true, id: id, judul: judul,
      tanggal_diubah: now.toISOString(),
      message: 'Draft tersimpan di Google Spreadsheet.'};
  });
}

function loadDraft_(body) {
  var id = clean_(body.id, 100).trim().toUpperCase();
  if (!id) throw new Error('Kode draf wajib diisi.');
  var t = rows_();
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i].id).toUpperCase() === id) {
      return {ok: true, id: String(t.rows[i].id),
        judul: String(t.rows[i].judul || ''),
        tanggal_diubah: String(t.rows[i].tanggal_diubah || ''),
        data: readData_(t.rows[i])};
    }
  }
  throw new Error('Draf tidak ditemukan. Periksa kode drafnya.');
}

function listDrafts_(body) {
  var owner = requireDevice_(body);
  var t = rows_();
  var drafts = t.rows.filter(function(r) {
    return String(r.pemilik_hash) === owner;
  }).map(function(r) {
    return {id: String(r.id), judul: String(r.judul || ''),
      jenis: String(r.jenis || ''),
      tanggal_diubah: String(r.tanggal_diubah || '')};
  }).reverse();
  return {ok: true, drafts: drafts};
}

function deleteDraft_(body) {
  var id = clean_(body.id, 100).trim().toUpperCase();
  if (!id) throw new Error('Kode draf wajib diisi.');
  return withLock_(function() {
    var t = rows_();
    for (var i = 0; i < t.rows.length; i++) {
      if (String(t.rows[i].id).toUpperCase() === id) {
        t.sheet.deleteRow(t.rows[i].rowNumber);
        return {ok: true, message: 'Draf dihapus dari Google Spreadsheet.'};
      }
    }
    throw new Error('Draf tidak ditemukan.');
  });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

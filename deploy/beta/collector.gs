// ARS-175 (master plan §47.10): the beta's collector as a Google Apps Script web app writing to a Google Sheet: no server to run.
// Setup (owner, about 5 minutes; deploy/beta/README.md): create a Google Sheet, Extensions > Apps Script, paste this file, Deploy > New
// deployment > Web app, Execute as: Me, Who has access: Anyone; copy the /exec URL into the repository variable BETA_METRICS_URL.
// Each record becomes one row: the hour it arrived, its kind, the visit id (random per page load) and the record as JSON. Apps Script does
// not give the script the sender's IP address, and nothing else about the sender is stored.
// Export: File > Download > CSV of each tab, then: node scripts/beta/report.mjs visits.csv feedback.csv --out report.md
function doPost(e) {
  var body = (e && e.postData && e.postData.contents) || '';
  if (body.length > 65536) return ContentService.createTextOutput('too large');
  var rec;
  try { rec = JSON.parse(body); } catch (err) { return ContentService.createTextOutput('bad json'); }
  if (!rec || rec.v !== 1 || (rec.kind !== 'visit' && rec.kind !== 'feedback')) return ContentService.createTextOutput('ignored');
  var name = rec.kind === 'visit' ? 'visits' : 'feedback';
  var book = SpreadsheetApp.getActiveSpreadsheet(), sheet = book.getSheetByName(name);
  if (!sheet) { sheet = book.insertSheet(name); sheet.appendRow(['received', 'kind', 'visit', 'json']); }
  var lock = LockService.getScriptLock(); lock.waitLock(5000);
  try { sheet.appendRow([new Date().toISOString().slice(0, 13), rec.kind, rec.visit || '', body]); } finally { lock.releaseLock(); }
  return ContentService.createTextOutput('ok');
}

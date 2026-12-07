/**
 * CGZ Service Center — Google Apps Script Backend v3
 * Uses hardcoded Spreadsheet ID (no DriveApp scope needed)
 *
 * HOW TO DEPLOY:
 *  1. Go to https://script.google.com → New project (run as casualgamerz.co@gmail.com)
 *  2. Paste this entire file into the editor
 *  3. Click "Deploy" → "New deployment" → Type: Web App
 *     • Execute as: Me
 *     • Who has access: Anyone
 *  4. Click Deploy, copy the Web App URL
 *  5. Paste the URL into js/sheets-config.js
 *
 * Current deployment:
 *  Web App URL: https://script.google.com/macros/s/AKfycbzgLHXMDBQyXpe1zsL5bPXLtDJvgdiORT983F7d8O0NzA3W3I4bzXADTbiYEvnRzcfu/exec
 *  Spreadsheet: https://docs.google.com/spreadsheets/d/1zkpQ5XTQUEESehPofGt2cKrDRB8l02T1YTaz11v10sI/edit
 */
const SPREADSHEET_ID = '1zkpQ5XTQUEESehPofGt2cKrDRB8l02T1YTaz11v10sI';
const REPAIR_COLS = [
  'ticketId','createdAt','status','deviceType','brand','model',
  'issue','issueDetail','firstName','lastName','phone','email',
  'serviceType','preferredDate','techNotes','partsUsed',
  'laborCost','partsCost','totalCost','estimatedReady',
  'completedAt','warrantyExpiry','updatedAt',
];
const LOG_COLS = ['ticketId', 'timestamp', 'status', 'note', 'tech'];

function corsOutput(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getOrCreateSheet(name, headers) {
  const ss = getSpreadsheet();

  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1a2740')
      .setFontColor('#00f5ff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function repairSheet() { return getOrCreateSheet('Repairs', REPAIR_COLS); }
function logSheet()    { return getOrCreateSheet('Log', LOG_COLS); }

function sheetToObjects(sheet, cols) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  return data.slice(1).map(row => {
    const obj = {};
    cols.forEach((k, i) => { obj[k] = row[i] !== undefined ? String(row[i]) : ''; });
    return obj;
  });
}

function findRepairRow(sheet, ticketId) {
  const col = sheet.getRange('A:A').getValues();
  const target = String(ticketId || '').trim();
  if (!target) return -1;
  for (let i = 1; i < col.length; i++) {
    if (String(col[i][0]).trim() === target) return i + 1;
  }
  return -1;
}

function generateTicketId() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const datePart = now.getFullYear() + pad(now.getMonth()+1) + pad(now.getDate());
  const timePart = pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
  return 'CGZ-' + datePart + '-' + timePart;
}

function doGet(e) {
  try {
    const action = e.parameter.action || 'getAll';
    if (action === 'getAll') {
      const repairs = sheetToObjects(repairSheet(), REPAIR_COLS);
      return corsOutput({ ok: true, repairs });
    }
    if (action === 'getByTicket') {
      const ticketId = e.parameter.ticket || '';
      const repairs = sheetToObjects(repairSheet(), REPAIR_COLS);
      const repair = repairs.find(r => r.ticketId === ticketId) || null;
      const logs = repair
        ? sheetToObjects(logSheet(), LOG_COLS).filter(l => l.ticketId === ticketId)
        : [];
      return corsOutput({ ok: true, repair, logs });
    }
    if (action === 'getByPhone') {
      const phone = e.parameter.phone || '';
      const repairs = sheetToObjects(repairSheet(), REPAIR_COLS)
        .filter(r => r.phone === phone);
      return corsOutput({ ok: true, repairs });
    }
    if (action === 'getStats') {
      const repairs = sheetToObjects(repairSheet(), REPAIR_COLS);
      const stats = {
        total: repairs.length,
        active: repairs.filter(r => !['Completed','Cancelled'].includes(r.status)).length,
        completed: repairs.filter(r => r.status === 'Completed').length,
        cancelled: repairs.filter(r => r.status === 'Cancelled').length,
      };
      return corsOutput({ ok: true, stats });
    }
    if (action === 'getPsPlusDebug') {
      // ── Debug endpoint: returns raw diagnostic info, no cache ──
      var dbg = { steps: [] };
      var fetchOpts0 = { muteHttpExceptions: true, followRedirects: true,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'Accept': '*/*' } };
      try {
        var r1 = UrlFetchApp.fetch('https://blog.playstation.com/category/ps-plus/feed/', fetchOpts0);
        dbg.rssCode = r1.getResponseCode();
        var rssT = r1.getContentText();
        dbg.rssLength = rssT.length;
        var titles = [];
        var parts = rssT.split('<item>');
        dbg.itemCount = parts.length - 1;
        for (var d = 1; d < parts.length && d < 10; d++) {
          var tm = parts[d].match(/<title>([^<]+)<\/title>/);
          if (tm) titles.push(tm[1]);
        }
        dbg.titles = titles;
        // Also extract links from first item's content for debugging
        if (parts.length > 1) {
          var firstItem = parts[1];
          var ftRaw = firstItem.match(/<title>([^<]+)<\/title>/);
          var ftCdata = firstItem.match(/<title><!\[CDATA\[([^\]]+)\]\]><\/title>/);
          dbg.firstTitle = ftRaw ? ftRaw[1] : (ftCdata ? ftCdata[1] : 'none');
          var contentM = firstItem.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
          if (contentM) {
            var cnt = contentM[1];
            dbg.contentLength = cnt.length;
            // Find store links
            var storeLinks = [];
            var sre = /<a[^>]+href="(https:\/\/store\.playstation\.com\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var sm2;
            while ((sm2 = sre.exec(cnt)) !== null) storeLinks.push(sm2[2].trim());
            dbg.storeLinks = storeLinks.slice(0,10);
            // Find ps.com/games links
            var gameLinks = [];
            var gre2 = /<a[^>]+href="(https:\/\/www\.playstation\.com\/[^"]*\/games\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var gm2;
            while ((gm2 = gre2.exec(cnt)) !== null) gameLinks.push(gm2[2].trim());
            dbg.gameLinks = gameLinks.slice(0,10);
            // Find <strong> in <li>
            var strongs = [];
            var liRe2 = /<li[^>]*>([\s\S]*?)<\/li>/gi;
            var lim2;
            while ((lim2 = liRe2.exec(cnt)) !== null) {
              var sm3 = lim2[1].match(/<strong>([^<]{3,80})<\/strong>/);
              if (sm3) strongs.push(sm3[1].trim());
            }
            dbg.strongsInLi = strongs.slice(0,10);
            // Sample of raw content
            dbg.contentSample = cnt.substring(0, 500);
          } else {
            dbg.contentLength = 0;
            dbg.noContent = true;
          }
        }
      } catch(e) { dbg.rssError = e.message; }
      return corsOutput({ ok: true, debug: dbg });
    }
    if (action === 'getPsPlus') {
      var psCache = CacheService.getScriptCache();
      var psCached = psCache.get('psplus_v10');
      if (psCached) return corsOutput(JSON.parse(psCached));

      var fetchOpts = {
        muteHttpExceptions: true,
        followRedirects: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
          'Accept': 'application/rss+xml, text/xml, */*'
        }
      };

      var monthly = [];
      var catalog = [];
      var postTitle = '';
      var catalogTitle = '';

      // ── Approach 1: PlayStation Blog PS+ category RSS feed ──
      // This feed only contains PS+ posts and goes back further than the main feed
      try {
        var rssRes = UrlFetchApp.fetch(
          'https://blog.playstation.com/category/ps-plus/feed/',
          fetchOpts
        );

        if (rssRes.getResponseCode() === 200) {
          var rssText = rssRes.getContentText();

          // Split on <item> boundaries for reliable per-post parsing
          var rssItems = rssText.split('<item>');
          var targetContent = '';
          var catalogContent = '';

          for (var ri = 1; ri < rssItems.length; ri++) {
            var rssItem = rssItems[ri];

            // PS Blog uses plain-text <title>, not CDATA
            // Try two title formats: plain text and CDATA-wrapped
            var titleRaw = rssItem.match(/<title>([^<]+)<\/title>/);
            var titleCdata = rssItem.match(/<title><!\[CDATA\[([^\]]+)\]\]><\/title>/);
            var titleM = titleRaw || titleCdata;
            if (titleM) {
              var tl = titleM[1].toLowerCase();
              // Look for monthly games post
              var isMonthlyPost =
                (tl.indexOf('monthly') > -1) ||
                (tl.indexOf('free game') > -1) ||
                (tl.indexOf('free ps') > -1) ||
                (tl.indexOf('games for') > -1 && (tl.indexOf('ps') > -1 || tl.indexOf('plus') > -1));
              // Look for game catalog post
              var isCatalogPost =
                (tl.indexOf('game catalog') > -1) ||
                (tl.indexOf('game catalogue') > -1) ||
                (tl.indexOf('catalog for') > -1) ||
                (tl.indexOf('catalogue for') > -1);
              if (isMonthlyPost && !postTitle) {
                postTitle = titleM[1];
                var contentM = rssItem.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
                if (contentM) targetContent = contentM[1];
              }
              if (isCatalogPost && !catalogTitle) {
                catalogTitle = titleM[1];
                var contentC = rssItem.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
                if (contentC) catalogContent = contentC[1];
              }
              // Stop once we have both
              if (postTitle && catalogTitle) break;
            }
          }
          // Last-resort fallback: use the FIRST post in the PS+ category feed
          if (!targetContent && rssItems.length > 1) {
            var fi = rssItems[1];
            var ftRaw = fi.match(/<title>([^<]+)<\/title>/);
            var ftCdata = fi.match(/<title><!\[CDATA\[([^\]]+)\]\]><\/title>/);
            if (ftRaw || ftCdata) postTitle = (ftRaw || ftCdata)[1];
            var fcM = fi.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
            if (fcM) targetContent = fcM[1];
          }

          // Extract cover image URLs from post HTML (positional — skips GIFs and tracking pixels)
          var monthlyImgs = [];
          if (targetContent) {
            var miRe = /<img[^>]+>/gi, miM;
            while ((miM = miRe.exec(targetContent)) !== null) {
              var miTag = miM[0];
              var miSrc = (miTag.match(/src="(https?:\/\/[^"]+)"/) || [])[1];
              if (!miSrc || miSrc.indexOf('.gif') > -1 || miSrc.indexOf('pixel') > -1) continue;
              var miW = (miTag.match(/\bwidth=["\']?(\d+)/i)||[])[1];
              var miH = (miTag.match(/\bheight=["\']?(\d+)/i)||[])[1];
              if ((miW && parseInt(miW) < 150) || (miH && parseInt(miH) < 150)) continue;
              monthlyImgs.push(miSrc);
            }
          }
          var catalogImgs = [];
          if (catalogContent) {
            var ciRe = /<img[^>]+>/gi, ciM;
            while ((ciM = ciRe.exec(catalogContent)) !== null) {
              var ciTag = ciM[0];
              var ciSrc = (ciTag.match(/src="(https?:\/\/[^"]+)"/) || [])[1];
              if (!ciSrc || ciSrc.indexOf('.gif') > -1 || ciSrc.indexOf('pixel') > -1) continue;
              var ciW = (ciTag.match(/\bwidth=["\']?(\d+)/i)||[])[1];
              var ciH = (ciTag.match(/\bheight=["\']?(\d+)/i)||[])[1];
              if ((ciW && parseInt(ciW) < 150) || (ciH && parseInt(ciH) < 150)) continue;
              catalogImgs.push(ciSrc);
            }
          }

          if (targetContent) {
            var seen = {};

            // Extract PlayStation Store links — link text becomes game title
            var storeRe = /<a[^>]+href="(https:\/\/store\.playstation\.com\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var sm;
            while ((sm = storeRe.exec(targetContent)) !== null) {
              var t = sm[2].replace(/&amp;/g,'&').replace(/&#\d+;/g,'').replace(/&#8217;/g,"'").trim();
              if (t && !seen[t] && t.length > 2 && t.length < 100) {
                seen[t] = true;
                monthly.push({ title: t, desc: '', url: sm[1], img: '' });
              }
            }

            // Extract playstation.com/…/games/ links
            var gameRe = /<a[^>]+href="(https:\/\/www\.playstation\.com\/[^"]*\/games\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var gm;
            while ((gm = gameRe.exec(targetContent)) !== null) {
              var t2 = gm[2].replace(/&amp;/g,'&').replace(/&#\d+;/g,'').trim();
              if (t2 && !seen[t2] && t2.length > 2 && t2.length < 100) {
                seen[t2] = true;
                monthly.push({ title: t2, desc: '', url: gm[1], img: '' });
              }
            }

            // Fallback: <strong> inside <li> (PS Blog often bolds game titles in lists)
            if (monthly.length === 0) {
              var liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
              var lim;
              var seen2 = {};
              while ((lim = liRe.exec(targetContent)) !== null) {
                var strongM = lim[1].match(/<strong>([^<]{3,80})<\/strong>/);
                if (strongM) {
                  var gt = strongM[1].replace(/&amp;/g,'&').replace(/&#\d+;/g,'').replace(/&#8217;/g,"'").trim();
                  if (gt && !seen2[gt]) {
                    seen2[gt] = true;
                    var linkM = lim[1].match(/href="(https?:\/\/[^"]+)"/);
                    monthly.push({ title: gt, desc: '', url: linkM ? linkM[1] : '', img: '' });
                  }
                }
              }
            }
          }
        }
          // ── Last resort: extract monthly game names from the post title ──
          // PS Blog title format: "PS Plus Monthly Games for December: Game A, Game B, Game C"
          if (monthly.length === 0 && postTitle) {
            var colonIdx = postTitle.indexOf(':');
            if (colonIdx > -1) {
              var gamesPart = postTitle.substring(colonIdx + 1).trim();
              var gameNames = gamesPart.split(/,\s*/);
              gameNames.forEach(function(gn) {
                var cleanName = gn.trim()
                  .replace(/&amp;/g,'&').replace(/&#\d+;/g,'').replace(/&#8217;/g,"'").replace(/&#8211;/g,'–');
                if (cleanName.length > 1) monthly.push({ title: cleanName, desc: '', url: '', img: '' });
              });
            }
          }

          // Assign cover images to monthly games positionally
          monthly.forEach(function(g, i) { if (monthlyImgs[i]) g.img = monthlyImgs[i]; });

          // ── Extract catalog games from catalog post (HTML links then title fallback) ──
          if (catalogContent) {
            var seenCat = {};
            var catStoreRe = /<a[^>]+href="(https:\/\/store\.playstation\.com\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var csm;
            while ((csm = catStoreRe.exec(catalogContent)) !== null) {
              var ct = csm[2].replace(/&amp;/g,'&').replace(/&#\d+;/g,'').replace(/&#8217;/g,"'").trim();
              if (ct && !seenCat[ct] && ct.length > 2 && ct.length < 100) { seenCat[ct]=true; catalog.push({title:ct,desc:'',url:csm[1],img:''}); }
            }
            var catGameRe = /<a[^>]+href="(https:\/\/www\.playstation\.com\/[^"]*\/games\/[^"]+)"[^>]*>([^<]{2,100})<\/a>/gi;
            var cgm;
            while ((cgm = catGameRe.exec(catalogContent)) !== null) {
              var ct2 = cgm[2].replace(/&amp;/g,'&').replace(/&#\d+;/g,'').trim();
              if (ct2 && !seenCat[ct2] && ct2.length > 2 && ct2.length < 100) { seenCat[ct2]=true; catalog.push({title:ct2,desc:'',url:cgm[1],img:''}); }
            }
          }
          // Title-based catalog fallback
          // Format: "PS Plus Game Catalog for November: Game A, Game B, Game C and more"
          if (catalog.length === 0 && catalogTitle) {
            var catColonIdx = catalogTitle.indexOf(':');
            if (catColonIdx > -1) {
              var catPart = catalogTitle.substring(catColonIdx + 1).trim()
                .replace(/\s*(and|&)\s*more\s*$/i, '').trim();
              var catNames = catPart.split(/,\s*/);
              catNames.forEach(function(gn) {
                var cleanName = gn.trim()
                  .replace(/&amp;/g,'&').replace(/&#\d+;/g,'').replace(/&#8217;/g,"'").replace(/&#8211;/g,'–');
                if (cleanName.length > 1) catalog.push({ title: cleanName, desc: '', url: '', img: '' });
              });
            }
          }
          // Assign cover images to catalog games positionally
          catalog.forEach(function(g, i) { if (catalogImgs[i]) g.img = catalogImgs[i]; });

      } catch(rssErr) {
        // fall through to Approach 2
      }

      // ── Approach 2: PlayStation What's New page (JSON-LD fallback) ──
      if (monthly.length === 0) {
        try {
          var fetchOpts2 = { muteHttpExceptions: true, followRedirects: true,
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'Accept': 'text/html' } };
          var psRes = UrlFetchApp.fetch('https://www.playstation.com/en-us/ps-plus/whats-new/', fetchOpts2);
          var psHtml = psRes.getContentText();

          var jsonLdRe = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
          var jm;
          while ((jm = jsonLdRe.exec(psHtml)) !== null) {
            try {
              var ld = JSON.parse(jm[1]);
              var ldItems = ld.itemListElement || [];
              ldItems.forEach(function(it) {
                if (it.name) monthly.push({ title: it.name, desc: '', url: it.url || '', img: '' });
              });
            } catch(je) {}
          }
        } catch(pageErr) {}
      }

      var psResult = { ok: true, monthly: monthly, catalog: catalog, updated: new Date().toISOString(), source: postTitle };
      psCache.put('psplus_v10', JSON.stringify(psResult), 7200);
      return corsOutput(psResult);
    }
    return corsOutput({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return corsOutput({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const action = body.action;

    if (action === 'addRepair') {
      const d = body.data || {};
      const ticketId = generateTicketId();
      const now = new Date().toISOString();
      // Allow backdated entries: if data.createdAt supplied, use it; else use now
      const entryTime = (d.createdAt && d.createdAt.trim()) ? d.createdAt.trim() : now;
      const row = REPAIR_COLS.map(k => {
        if (k === 'ticketId')  return ticketId;
        if (k === 'createdAt') return entryTime;
        if (k === 'status')    return d.status || 'Received';
        if (k === 'updatedAt') return now;
        return d[k] || '';
      });
      repairSheet().appendRow(row);
      logSheet().appendRow([ticketId, entryTime, d.status || 'Received', 'Repair submitted (backdated)', '']);
      return corsOutput({ ok: true, ticketId });
    }

    if (action === 'updateStatus') {
      const ticketId = body.ticketId || body.ticket;
      const { status, note, tech } = body;
      const sheet = repairSheet();
      const rowNum = findRepairRow(sheet, ticketId);
      if (rowNum < 0) return corsOutput({ ok: false, error: 'Ticket not found' });
      const statusIdx = REPAIR_COLS.indexOf('status') + 1;
      const updatedIdx = REPAIR_COLS.indexOf('updatedAt') + 1;
      const now = new Date().toISOString();
      sheet.getRange(rowNum, statusIdx).setValue(status);
      sheet.getRange(rowNum, updatedIdx).setValue(now);
      if (status === 'Completed') {
        const compIdx = REPAIR_COLS.indexOf('completedAt') + 1;
        const warIdx  = REPAIR_COLS.indexOf('warrantyExpiry') + 1;
        const warDate = new Date(); warDate.setDate(warDate.getDate() + 90);
        sheet.getRange(rowNum, compIdx).setValue(now);
        sheet.getRange(rowNum, warIdx).setValue(warDate.toISOString());
      }
      logSheet().appendRow([ticketId, now, status, note || '', tech || '']);
      return corsOutput({ ok: true });
    }

    if (action === 'updateRepair') {
      const ticketId = body.ticketId || body.ticket;
      const data = body.data;
      const sheet = repairSheet();
      const rowNum = findRepairRow(sheet, ticketId);
      if (rowNum < 0) return corsOutput({ ok: false, error: 'Ticket not found' });
      const now = new Date().toISOString();
      REPAIR_COLS.forEach((k, i) => {
        if (data[k] !== undefined) {
          sheet.getRange(rowNum, i + 1).setValue(data[k]);
        }
      });
      const updatedIdx = REPAIR_COLS.indexOf('updatedAt') + 1;
      sheet.getRange(rowNum, updatedIdx).setValue(now);
      return corsOutput({ ok: true });
    }

    if (action === 'deleteRepair') {
      const ticketId = body.ticketId || body.ticket;
      const rSheet = repairSheet();
      const rowNum = findRepairRow(rSheet, ticketId);
      if (rowNum < 0) return corsOutput({ ok: false, error: 'Ticket not found' });
      rSheet.deleteRow(rowNum);
      const lSheet = logSheet();
      const logData = lSheet.getDataRange().getValues();
      for (let i = logData.length - 1; i >= 1; i--) {
        if (logData[i][0] === ticketId) lSheet.deleteRow(i + 1);
      }
      return corsOutput({ ok: true });
    }

    if (action === 'sendReceiptEmail') {
      const ticketId = body.ticketId || body.ticket;
      const repairs  = sheetToObjects(repairSheet(), REPAIR_COLS);
      const repair   = repairs.find(r => r.ticketId === ticketId);
      if (!repair)        return corsOutput({ ok: false, error: 'Ticket not found' });
      if (!repair.email)  return corsOutput({ ok: false, error: 'No email address on file for this customer' });
      const subject = 'Your Repair Receipt — ' + ticketId + ' | Casual Gamerz Service Center';
      MailApp.sendEmail({ to: repair.email, subject: subject, htmlBody: buildReceiptEmailHTML_(repair) });
      return corsOutput({ ok: true });
    }

    // ── PS+ Live Games (also handled via POST) ───────────────────────────
    if (action === 'getPsPlus') {
      var psCache2 = CacheService.getScriptCache();
      var psCached2 = psCache2.get('psplus_v3');
      if (psCached2) return corsOutput(JSON.parse(psCached2));
      // Delegate to doGet logic by re-using the same cache key path
      var fetchOpts2 = { muteHttpExceptions: true, followRedirects: true,
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html,*/*', 'Accept-Language': 'en-US,en;q=0.5' } };
      var psHtml2 = '';
      try { psHtml2 = UrlFetchApp.fetch('https://www.playstation.com/en-us/ps-plus/whats-new/', fetchOpts2).getContentText(); }
      catch(fe2) { return corsOutput({ ok: false, error: 'Fetch failed: ' + fe2.message }); }
      var getImg = function(u) { try { var p = UrlFetchApp.fetch(u, fetchOpts2).getContentText(); var m = p.match(/property="og:image"\s+content="([^"]+)"/)||p.match(/content="([^"]+)"\s+property="og:image"/); return m?m[1]:''; } catch(e){ return ''; } };
      var monthly2 = []; var mTxt = psHtml2;
      var gIdx = psHtml2.indexOf('Grow your library'), tIdx = psHtml2.search(/Game\s+Trials/);
      if (gIdx > -1) mTxt = psHtml2.slice(gIdx, tIdx > gIdx ? tIdx : psHtml2.length);
      var mRe2 = /###\s+([^\n\r]+)[\n\r]+([\s\S]*?)\[Find out more\]\((https:\/\/www\.playstation\.com\/en-us\/games\/[^)]+)\)/g, mM;
      while ((mM = mRe2.exec(mTxt)) !== null) monthly2.push({ title:mM[1].trim(), desc:mM[2].replace(/[\n\r]+/g,' ').replace(/\s{2,}/g,' ').trim().slice(0,280), url:mM[3].trim(), img:'' });
      monthly2.forEach(function(g){ g.img = getImg(g.url); });
      var catalog2 = []; var cTxt2 = '';
      var cS2 = psHtml2.search(/##\s+Game\s+Catalog/), cE2 = psHtml2.search(/##\s+Game\s+Trials/);
      if (cS2 > -1) cTxt2 = psHtml2.slice(cS2, cE2 > cS2 ? cE2 : psHtml2.length);
      var cRe2 = /###\s+([^\n\r]+)[\n\r]+([\s\S]*?)\[(?:Find out more|Learn more)\]\((https:\/\/www\.playstation\.com\/en-us\/games\/[^)]+)\)/g, cM2;
      while ((cM2 = cRe2.exec(cTxt2)) !== null) { var aM = cM2[2].match(/Available\s+([A-Z][a-z]+ \d+)/); catalog2.push({ title:cM2[1].trim(), desc:cM2[2].replace(/[\n\r]+/g,' ').replace(/\s{2,}/g,' ').trim().slice(0,240), avail:aM?aM[0]:'', url:cM2[3].trim(), img:'' }); }
      var r2 = { ok:true, monthly:monthly2, catalog:catalog2, updated:new Date().toISOString() };
      psCache2.put('psplus_v3', JSON.stringify(r2), 7200);
      return corsOutput(r2);
    }
    return corsOutput({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return corsOutput({ ok: false, error: err.message });
  }
}

// ── Email receipt HTML builder ──────────────────────────────────────────────
function buildReceiptEmailHTML_(r) {
  var fmtDate = function(s) {
    if (!s) return '—';
    try { return new Date(s).toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'}); }
    catch(e) { return s; }
  };
  var labor = parseFloat(r.laborCost) || 0;
  var parts = parseFloat(r.partsCost) || 0;
  var total = parseFloat(r.totalCost) || (labor + parts);
  var sc = {Received:'#0ea5e9',Diagnosing:'#8b5cf6',Repairing:'#f97316',Testing:'#eab308',Ready:'#22c55e',Completed:'#16a34a',Cancelled:'#9ca3af'}[r.status] || '#6b7280';
  var deviceLine = [r.brand, r.model].filter(Boolean).join(' · ');
  var datesHtml = '';
  if (r.estimatedReady) datesHtml += '<td width="8"></td><td style="padding:10px 12px;background:#f8fafc;border-radius:6px;font-size:12px;"><div style="color:#94a3b8;font-size:10px;text-transform:uppercase;">Est. Ready</div><div style="font-weight:600;color:#0f172a;">' + fmtDate(r.estimatedReady) + '</div></td>';
  if (r.completedAt)    datesHtml += '<td width="8"></td><td style="padding:10px 12px;background:#f8fafc;border-radius:6px;font-size:12px;"><div style="color:#94a3b8;font-size:10px;text-transform:uppercase;">Completed</div><div style="font-weight:600;color:#0f172a;">' + fmtDate(r.completedAt) + '</div></td>';
  if (r.warrantyExpiry) datesHtml += '<td width="8"></td><td style="padding:10px 12px;background:#dcfce7;border-radius:6px;font-size:12px;"><div style="color:#16a34a;font-size:10px;text-transform:uppercase;font-weight:700;">Warranty Until</div><div style="font-weight:700;color:#15803d;">' + fmtDate(r.warrantyExpiry) + '</div></td>';

  return '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>'
    +'<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">'
    +'<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0;"><tr><td align="center">'
    +'<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:12px;overflow:hidden;">'
    // Header
    +'<tr><td style="background:#0f172a;padding:28px 32px;text-align:center;">'
    +'<div style="font-size:32px;">🎮</div>'
    +'<div style="color:#00f5ff;font-size:20px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;">CASUAL GAMERZ</div>'
    +'<div style="color:#94a3b8;font-size:12px;margin-top:4px;">CGZ Service Center — Brunei Darussalam</div></td></tr>'
    // Ticket
    +'<tr><td style="background:#1e293b;padding:14px 32px;text-align:center;">'
    +'<div style="color:#94a3b8;font-size:10px;text-transform:uppercase;letter-spacing:0.12em;">REPAIR RECEIPT</div>'
    +'<div style="color:#fff;font-size:26px;font-weight:900;letter-spacing:0.06em;">' + r.ticketId + '</div></td></tr>'
    // Status
    +'<tr><td style="padding:20px 32px 0;"><table width="100%" cellpadding="0" cellspacing="0" style="background:' + sc + '18;border-left:4px solid ' + sc + ';border-radius:4px;">'
    +'<tr><td style="padding:12px 16px;"><span style="color:' + sc + ';font-weight:700;font-size:13px;text-transform:uppercase;">Status: ' + r.status + '</span>'
    +(r.serviceType ? '<span style="color:#64748b;font-size:12px;float:right;">' + r.serviceType + '</span>' : '')
    +'</td></tr></table></td></tr>'
    // Customer & Device
    +'<tr><td style="padding:16px 32px 0;"><table width="100%" cellpadding="0" cellspacing="0"><tr>'
    +'<td width="48%" valign="top" style="background:#f8fafc;border-radius:8px;padding:14px;">'
    +'<div style="color:#94a3b8;font-size:10px;text-transform:uppercase;font-weight:700;margin-bottom:6px;">Customer</div>'
    +'<div style="font-weight:700;font-size:15px;color:#0f172a;">' + r.firstName + ' ' + r.lastName + '</div>'
    +'<div style="color:#475569;font-size:13px;">' + r.phone + '</div>'
    +(r.email ? '<div style="color:#475569;font-size:12px;">' + r.email + '</div>' : '')
    +'</td><td width="4%"></td>'
    +'<td width="48%" valign="top" style="background:#f8fafc;border-radius:8px;padding:14px;">'
    +'<div style="color:#94a3b8;font-size:10px;text-transform:uppercase;font-weight:700;margin-bottom:6px;">Device</div>'
    +'<div style="font-weight:700;font-size:15px;color:#0f172a;">' + r.deviceType + '</div>'
    +(deviceLine ? '<div style="color:#475569;font-size:13px;">' + deviceLine + '</div>' : '')
    +'</td></tr></table></td></tr>'
    // Issue
    +'<tr><td style="padding:16px 32px 0;"><table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;">'
    +'<tr><td style="padding:14px;">'
    +'<div style="color:#94a3b8;font-size:10px;text-transform:uppercase;font-weight:700;margin-bottom:6px;">Issue Reported</div>'
    +'<div style="font-weight:600;color:#0f172a;">' + r.issue + '</div>'
    +(r.issueDetail ? '<div style="color:#475569;font-size:12px;margin-top:4px;">' + r.issueDetail + '</div>' : '')
    +'</td></tr></table></td></tr>'
    // Costs
    +'<tr><td style="padding:16px 32px 0;"><table width="100%" cellpadding="0" cellspacing="0" style="border:2px solid #0f172a;border-radius:8px;overflow:hidden;">'
    +'<tr><td colspan="2" style="background:#0f172a;color:#fff;padding:10px 16px;font-size:11px;text-transform:uppercase;font-weight:700;">Cost Breakdown</td></tr>'
    +'<tr><td style="padding:10px 16px;color:#475569;font-size:13px;border-bottom:1px solid #f1f5f9;">Labour</td><td style="padding:10px 16px;text-align:right;font-weight:600;font-size:13px;border-bottom:1px solid #f1f5f9;">BND$ ' + labor.toFixed(2) + '</td></tr>'
    +'<tr><td style="padding:10px 16px;color:#475569;font-size:13px;border-bottom:1px solid #f1f5f9;">Parts</td><td style="padding:10px 16px;text-align:right;font-weight:600;font-size:13px;border-bottom:1px solid #f1f5f9;">BND$ ' + parts.toFixed(2) + '</td></tr>'
    +'<tr><td style="padding:12px 16px;font-weight:900;font-size:16px;color:#0f172a;">TOTAL</td><td style="padding:12px 16px;text-align:right;font-weight:900;font-size:16px;color:#0f172a;">BND$ ' + total.toFixed(2) + '</td></tr>'
    +'</table></td></tr>'
    // Dates
    +'<tr><td style="padding:16px 32px 0;"><table width="100%" cellpadding="0" cellspacing="0"><tr>'
    +'<td style="padding:10px 12px;background:#f8fafc;border-radius:6px;font-size:12px;"><div style="color:#94a3b8;font-size:10px;text-transform:uppercase;">Date In</div><div style="font-weight:600;color:#0f172a;">' + fmtDate(r.createdAt) + '</div></td>'
    + datesHtml
    +'</tr></table></td></tr>'
    // Footer
    +'<tr><td style="background:#f8fafc;border-top:2px solid #e2e8f0;padding:24px 32px;margin-top:16px;">'
    +'<table width="100%" cellpadding="0" cellspacing="0"><tr>'
    +'<td valign="top"><div style="font-size:12px;color:#475569;line-height:1.7;">'
    +'<strong style="color:#0f172a;">Warranty Terms</strong><br>'
    +'• 30-day warranty on all completed repairs<br>'
    +'• Keep this email for warranty claims<br>'
    +'• Uncollected devices after 30 days may be disposed</div></td>'
    +'<td valign="top" align="right">'
    +'<div style="font-size:13px;font-weight:700;color:#0f172a;">Thank you! 🎮</div>'
    +'<div style="font-size:11px;color:#94a3b8;margin-top:4px;">Casual Gamerz Service Center</div>'
    +'</td></tr></table></td></tr>'
    +'</table></td></tr></table></body></html>';
}

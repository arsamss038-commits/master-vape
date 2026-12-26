/**
 * MASTER VAPE - Google Apps Script Backend
 * Clean rewrite for secure read/write synchronization.
 */

var MV = {
  SPREADSHEET_ID: '1o4nMhpo6pgntmGttoz9Tvrn_8oU3vQFSLS_z6LiBaJc',
  DEFAULT_SYNC_TOKEN: '2202ar',
  SESSION_TTL_SECONDS: 14400,
  AUDIT_LIMIT: 500,
  SHEETS: {
    ARCHIVE: 'ARCHIVE',
    STANDARDS: 'STANDARDS',
    TRANSFERS: 'TRANSFERS',
    INVENTORY: 'INVENTORY',
    USERS: 'USERS',
    AUDIT_LOG: 'AUDIT_LOG'
  }
};

var MV_MATERIALS = [
  { key: 'liquid', nameAr: 'السائل', unit: 'kg', minStock: 50 },
  { key: 'bottle', nameAr: 'العبوة', unit: 'pcs', minStock: 500 },
  { key: 'cap', nameAr: 'الغطاء', unit: 'pcs', minStock: 500 },
  { key: 'sticker', nameAr: 'الملصق', unit: 'pcs', minStock: 500 },
  { key: 'dropper', nameAr: 'القطارة', unit: 'pcs', minStock: 500 },
  { key: 'carton', nameAr: 'كرتون رئيسي', unit: 'pcs', minStock: 50 }
];

var MV_DEFAULT_STANDARDS = {
  liquidTargetG: 1112.5,
  items: {
    liquid: { qtyPerCase: 11.125, maxWastePct: 2.0 },
    bottle: { qtyPerCase: 10, maxWastePct: 1.5 },
    cap: { qtyPerCase: 10, maxWastePct: 1.5 },
    sticker: { qtyPerCase: 10, maxWastePct: 2.0 },
    dropper: { qtyPerCase: 10, maxWastePct: 1.5 },
    carton: { qtyPerCase: 1, maxWastePct: 1.0 }
  },
  updatedAt: ''
};

var MV_DEFAULT_USERS = [
  { username: 'GDS', pin: '1101', role: 'warehouse' },
  { username: 'shiftleader', pin: '3303', role: 'shift_leader' },
  { username: 'Planing', pin: '4404', role: 'planning' }
];

function doGet(e) {
  var params = e && e.parameter ? e.parameter : {};
  var action = mvText(params.action || 'all').toLowerCase();
  var callback = mvText(params.callback);
  var token = mvText(params.token);
  var sessionToken = mvText(params.sessionToken);

  try {
    if (!mvValidToken(token)) {
      return mvRespond({ ok: false, error: 'رمز الحماية (SYNC_TOKEN) غير صحيح' }, callback);
    }

    mvEnsureSchema();
    var session = mvGetSession(sessionToken);
    var isAdmin = !!(session && session.role === 'admin');

    if (action === 'reports') {
      return mvRespond({
        ok: true,
        action: 'reports',
        reports: mvReadReports(),
        standards: mvReadStandards(),
        serverTime: mvNowIso()
      }, callback);
    }

    if (action === 'transfers') {
      return mvRespond({
        ok: true,
        action: 'transfers',
        transfers: mvReadTransfers(),
        serverTime: mvNowIso()
      }, callback);
    }

    if (action === 'inventory') {
      return mvRespond({
        ok: true,
        action: 'inventory',
        inventory: mvReadInventory(),
        serverTime: mvNowIso()
      }, callback);
    }

    if (action === 'audit') {
      if (!isAdmin) {
        return mvRespond({ ok: false, error: 'صلاحيات المدير مطلوبة لقراءة سجل النشاط' }, callback);
      }
      return mvRespond({
        ok: true,
        action: 'audit',
        audit: mvReadAudit(),
        serverTime: mvNowIso()
      }, callback);
    }

    return mvRespond({
      ok: true,
      action: 'all',
      reports: mvReadReports(),
      standards: mvReadStandards(),
      transfers: mvReadTransfers(),
      inventory: mvReadInventory(),
      audit: isAdmin ? mvReadAudit() : [],
      serverTime: mvNowIso()
    }, callback);
  } catch (err) {
    return mvRespond({
      ok: false,
      error: 'خطأ في القراءة من الشيت: ' + mvErrorMessage(err)
    }, callback);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    var body = raw ? JSON.parse(raw) : {};
    var action = mvText(body.action);
    var token = mvText(body.token);

    if (!mvValidToken(token)) {
      return mvJson({ ok: false, error: 'رمز الحماية (SYNC_TOKEN) غير صحيح' });
    }

    if (action === 'login') {
      mvEnsureSchema();
      return mvJson(mvHandleLogin(body));
    }

    locked = lock.tryLock(10000);
    if (!locked) {
      return mvJson({ ok: false, error: 'الشيت مشغول بعملية أخرى، أعد المحاولة' });
    }

    mvEnsureSchema();

    switch (action) {
      case 'saveReport': {
        var reportAuth = mvRequireSession(body, ['admin', 'shift_leader']);
        if (!reportAuth.ok) return mvJson(reportAuth);
        return mvJson(mvSaveReport(body, reportAuth.username));
      }
      case 'deleteReport': {
        var deleteReportAuth = mvRequireSession(body, ['admin', 'shift_leader']);
        if (!deleteReportAuth.ok) return mvJson(deleteReportAuth);
        return mvJson(mvDeleteReport(body, deleteReportAuth.username));
      }
      case 'saveStandards': {
        var standardsAuth = mvRequireSession(body, ['admin']);
        if (!standardsAuth.ok) return mvJson(standardsAuth);
        return mvJson(mvSaveStandards(body, standardsAuth.username));
      }
      case 'addTransfer': {
        var addTransferAuth = mvRequireSession(body, ['admin', 'warehouse', 'shift_leader', 'planning']);
        if (!addTransferAuth.ok) return mvJson(addTransferAuth);
        return mvJson(mvAddTransfer(body, addTransferAuth.username));
      }
      case 'confirmTransfer': {
        var confirmAuth = mvRequireSession(body, ['admin', 'warehouse', 'shift_leader', 'planning']);
        if (!confirmAuth.ok) return mvJson(confirmAuth);
        return mvJson(mvConfirmTransfer(body, confirmAuth.username));
      }
      case 'deleteTransfer': {
        var deleteTransferAuth = mvRequireSession(body, ['admin', 'warehouse', 'planning']);
        if (!deleteTransferAuth.ok) return mvJson(deleteTransferAuth);
        return mvJson(mvDeleteTransfer(body, deleteTransferAuth.username));
      }
      case 'updateOpeningStock': {
        var stockAuth = mvRequireSession(body, ['admin', 'warehouse', 'planning']);
        if (!stockAuth.ok) return mvJson(stockAuth);
        return mvJson(mvUpdateOpeningStock(body, stockAuth.username));
      }
        case 'changePin': {
          var pinAuth = mvRequireSession(body, ['admin', 'warehouse', 'shift_leader', 'planning']);
          if (!pinAuth.ok) return mvJson(pinAuth);
          return mvJson(mvChangePin(body, pinAuth.username));
        }
      default:
        return mvJson({ ok: false, error: 'عملية غير معروفة: ' + action });
    }
  } catch (err) {
    return mvJson({
      ok: false,
      error: 'خطأ أثناء تنفيذ العملية: ' + mvErrorMessage(err)
    });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (_) {}
    }
  }
}

function mvHandleLogin(body) {
  var username = mvText(body.username);
  var pin = mvText(body.pin);

  if (!username || !pin) {
    return { ok: false, error: 'يرجى إدخال اسم المستخدم ورمز PIN' };
  }
  if (username.toLowerCase() === 'admin') {
    return { ok: false, error: 'حساب المدير متاح للدخول المحلي الطارئ فقط ولا يسجل في الشيت' };
  }

  var sheet = mvGetSheet(MV.SHEETS.USERS);
  mvEnsureDefaultUsers(sheet);
  var lastRow = sheet.getLastRow();

  if (lastRow >= 2) {
    var rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rowUsername = mvText(rows[i][0]);
      var rowPin = mvText(rows[i][1]);
      var rowRole = mvText(rows[i][2]) || 'operator';
      var rowActive = rows[i][3];
      var active = !(rowActive === false ||
        mvText(rowActive).toLowerCase() === 'false' ||
        mvText(rowActive) === '0');

      if (rowUsername.toLowerCase() === username.toLowerCase() && rowPin === pin) {
        if (!active) {
          mvAppendAudit(rowUsername, 'login_blocked', rowUsername, 'محاولة دخول بحساب معطّل');
          return { ok: false, error: 'هذا الحساب معطّل، راجع المدير' };
        }

        var sessionToken = Utilities.getUuid();
        CacheService.getScriptCache().put(
          'mv_session:' + sessionToken,
          JSON.stringify({ username: rowUsername, role: rowRole }),
          MV.SESSION_TTL_SECONDS
        );
        mvAppendAudit(rowUsername, 'login', rowUsername, 'تسجيل دخول ناجح (' + rowRole + ')');
        return {
          ok: true,
          user: { username: rowUsername, role: rowRole },
          sessionToken: sessionToken,
          serverTime: mvNowIso()
        };
      }
    }
  }

  mvAppendAudit(username, 'login_failed', username, 'بيانات دخول غير صحيحة');
  return { ok: false, error: 'اسم المستخدم أو رمز PIN غير صحيح' };
}

function mvSaveReport(body, actor) {
  var report = body.report;
  if (!report || typeof report !== 'object') {
    return { ok: false, error: 'بيانات التقرير مفقودة' };
  }

  var id = mvText(report.id);
  var date = mvText(report.date);
  var batchNo = mvText(report.batchNo);
  var goodCases = mvNumber(report.goodCases);

  if (!id) return { ok: false, error: 'معرّف التقرير مطلوب' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'تاريخ التقرير غير صالح' };
  if (!batchNo) return { ok: false, error: 'رقم الدفعة مطلوب' };
  if (goodCases <= 0) return { ok: false, error: 'عدد الكراتين الجيدة يجب أن يكون أكبر من صفر' };
  if (!report.materials || typeof report.materials !== 'object') {
    return { ok: false, error: 'بيانات مواد التقرير مفقودة' };
  }

  for (var materialKey in report.materials) {
    if (!mvIsValidMaterial(materialKey)) {
      return { ok: false, error: 'نوع مادة غير صالح: ' + materialKey };
    }
    var row = report.materials[materialKey];
    if (!row || typeof row !== 'object') {
      return { ok: false, error: 'بيانات مادة غير صالحة' };
    }
    if (mvNumber(row.issued) < 0 ||
        mvNumber(row.returned) < 0 ||
        mvNumber(row.ground) < 0) {
      return { ok: false, error: 'كميات مواد التقرير لا يمكن أن تكون سالبة' };
    }
  }

  var reports = mvReadReports();
  for (var i = 0; i < reports.length; i++) {
    if (reports[i].id !== id &&
        mvText(reports[i].date) === date &&
        mvText(reports[i].batchNo).toLowerCase() === batchNo.toLowerCase()) {
      return { ok: false, error: 'يوجد تقرير مسجل مسبقًا لنفس التاريخ ورقم الدفعة' };
    }
  }

  var now = mvNowIso();
  report.id = id;
  report.updatedAt = mvText(report.updatedAt) || now;

  var sheet = mvGetSheet(MV.SHEETS.ARCHIVE);
  var rowIndex = mvFindRowByFirstColumn(sheet, id);
  var values = [id, JSON.stringify(report), report.updatedAt];

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, 3).setValues([values]);
  } else {
    sheet.appendRow(values);
  }

  mvAppendAudit(
    actor,
    'saveReport',
    id,
    'حفظ تقرير ' + date + ' دفعة ' + batchNo
  );

  return { ok: true, id: id, updatedAt: report.updatedAt, report: report };
}

function mvDeleteReport(body, actor) {
  var id = mvText(body.id);
  if (!id) return { ok: false, error: 'معرّف التقرير مطلوب للحذف' };

  var sheet = mvGetSheet(MV.SHEETS.ARCHIVE);
  var rowIndex = mvFindRowByFirstColumn(sheet, id);
  if (rowIndex > 0) {
    sheet.deleteRow(rowIndex);
    mvAppendAudit(actor, 'deleteReport', id, 'حذف تقرير من السجل');
    return { ok: true, id: id, deleted: true };
  }

  return { ok: true, id: id, deleted: false };
}

function mvSaveStandards(body, actor) {
  var standards = body.standards;
  if (!standards || typeof standards !== 'object') {
    return { ok: false, error: 'بيانات المعايير غير صالحة' };
  }

  var target = mvNumber(standards.liquidTargetG);
  if (target <= 0 || target > 100000) {
    return { ok: false, error: 'وزن السائل المستهدف خارج النطاق المسموح' };
  }
  if (!standards.items || typeof standards.items !== 'object') {
    return { ok: false, error: 'عناصر المعايير مفقودة' };
  }

  for (var key in standards.items) {
    if (!mvIsValidMaterial(key)) {
      return { ok: false, error: 'نوع مادة غير صالح في المعايير: ' + key };
    }
    var item = standards.items[key];
    var qty = mvNumber(item && item.qtyPerCase);
    var waste = mvNumber(item && item.maxWastePct);
    if (qty <= 0 || qty > 100000) {
      return { ok: false, error: 'كمية الكرتون للمادة غير صالحة: ' + key };
    }
    if (waste < 0 || waste > 100) {
      return { ok: false, error: 'نسبة الهدر غير صالحة للمادة: ' + key };
    }
  }

  standards.updatedAt = mvNowIso();
  mvGetSheet(MV.SHEETS.STANDARDS)
    .getRange('A1')
    .setValue(JSON.stringify(standards));

  mvAppendAudit(
    actor,
    'saveStandards',
    'STANDARDS',
    'تحديث المعايير (liquidTargetG=' + target + ')'
  );
  return { ok: true, standards: standards };
}

function mvAddTransfer(body, actor) {
  var transfer = body.transfer;
  if (!transfer || typeof transfer !== 'object') {
    return { ok: false, error: 'بيانات الحركة مفقودة' };
  }

  var id = mvText(transfer.id) || 'TR-' + mvNowIso().replace(/[^0-9]/g, '');
  var quantity = mvNumber(transfer.qty);
  var type = mvText(transfer.type).toUpperCase() === 'RETURN' ? 'RETURN' : 'ISSUE';
  var material = mvText(transfer.material);

  if (quantity <= 0) return { ok: false, error: 'يجب أن تكون الكمية أكبر من صفر' };
  if (!mvIsValidMaterial(material)) return { ok: false, error: 'نوع المادة غير صالح: ' + material };

  var now = mvNowIso();
  var status = mvText(transfer.status).toUpperCase() === 'CONFIRMED'
    ? 'CONFIRMED'
    : 'PENDING';

  var record = {
    id: id,
    date: mvText(transfer.date),
    shift: mvText(transfer.shift),
    batchNo: mvText(transfer.batchNo),
    type: type,
    material: material,
    qty: mvRound(quantity, 4),
    status: status,
    handedBy: mvText(transfer.handedBy) || actor,
    receivedBy: mvText(transfer.receivedBy),
    notes: mvText(transfer.notes),
    createdAt: mvText(transfer.createdAt) || now,
    confirmedAt: status === 'CONFIRMED' ? mvText(transfer.confirmedAt) || now : '',
    updatedAt: now
  };

  var sheet = mvGetSheet(MV.SHEETS.TRANSFERS);
  var row = [
    record.id, record.date, record.shift, record.batchNo, record.type,
    record.material, record.qty, record.status, record.handedBy,
    record.receivedBy, record.notes, record.createdAt,
    record.confirmedAt, record.updatedAt
  ];
  var rowIndex = mvFindRowByFirstColumn(sheet, id);

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, 14).setValues([row]);
  } else {
    sheet.appendRow(row);
  }

  var inventory = status === 'CONFIRMED'
    ? mvRecalculateInventory()
    : mvReadInventory();

  mvAppendAudit(
    actor,
    'addTransfer',
    id,
    type + ' ' + material + ' × ' + record.qty + ' (دفعة ' + record.batchNo + ')'
  );

  return { ok: true, transfer: record, inventory: inventory };
}

function mvConfirmTransfer(body, actor) {
  var id = mvText(body.id);
  var receivedBy = mvText(body.receivedBy) || actor;
  if (!id) return { ok: false, error: 'معرّف الحركة مطلوب' };

  var sheet = mvGetSheet(MV.SHEETS.TRANSFERS);
  var rowIndex = mvFindRowByFirstColumn(sheet, id);
  if (rowIndex < 0) return { ok: false, error: 'لم يتم العثور على الحركة: ' + id };

  var now = mvNowIso();
  sheet.getRange(rowIndex, 8).setValue('CONFIRMED');
  sheet.getRange(rowIndex, 10).setValue(receivedBy);
  sheet.getRange(rowIndex, 13).setValue(now);
  sheet.getRange(rowIndex, 14).setValue(now);

  var row = sheet.getRange(rowIndex, 1, 1, 14).getValues()[0];
  var transfer = mvMapTransfer(row);
  var inventory = mvRecalculateInventory();

  mvAppendAudit(
    actor,
    'confirmTransfer',
    id,
    'تأكيد استلام ' + transfer.type + ' ' + transfer.material +
      ' × ' + transfer.qty + ' بواسطة ' + receivedBy
  );

  return { ok: true, transfer: transfer, inventory: inventory };
}

function mvDeleteTransfer(body, actor) {
  var id = mvText(body.id);
  if (!id) return { ok: false, error: 'معرّف الحركة مطلوب للحذف' };

  var sheet = mvGetSheet(MV.SHEETS.TRANSFERS);
  var rowIndex = mvFindRowByFirstColumn(sheet, id);
  if (rowIndex > 0) {
    var row = sheet.getRange(rowIndex, 1, 1, 14).getValues()[0];
    sheet.deleteRow(rowIndex);
    var inventory = mvRecalculateInventory();
    mvAppendAudit(actor, 'deleteTransfer', id,
      'حذف حركة ' + mvText(row[4]) + ' ' + mvText(row[5]) + ' × ' + mvNumber(row[6]));
    return { ok: true, id: id, deleted: true, inventory: inventory };
  }

  return { ok: true, id: id, deleted: false, inventory: mvReadInventory() };
}

function mvUpdateOpeningStock(body, actor) {
  var material = mvText(body.material);
  if (!mvIsValidMaterial(material)) {
    return { ok: false, error: 'نوع المادة غير صالح: ' + material };
  }

  var openingStock = mvRound(mvNumber(body.openingStock), 4);
  if (openingStock < 0) {
    return { ok: false, error: 'الرصيد الافتتاحي لا يمكن أن يكون سالبًا' };
  }

  var hasMinStock = body.minStock !== undefined && body.minStock !== null && body.minStock !== '';
  var minStock = hasMinStock ? mvRound(mvNumber(body.minStock), 4) : null;
  if (minStock !== null && minStock < 0) {
    return { ok: false, error: 'الحد الأدنى للمخزون لا يمكن أن يكون سالبًا' };
  }

  var sheet = mvGetSheet(MV.SHEETS.INVENTORY);
  var rowIndex = mvFindRowByFirstColumn(sheet, material);
  var now = mvNowIso();

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 4).setValue(openingStock);
    if (minStock !== null) sheet.getRange(rowIndex, 8).setValue(minStock);
    sheet.getRange(rowIndex, 9).setValue(now);
  } else {
    var meta = mvGetMaterialMeta(material);
    sheet.appendRow([
      material,
      meta.nameAr,
      meta.unit,
      openingStock,
      0,
      0,
      openingStock,
      minStock !== null ? minStock : meta.minStock,
      now
    ]);
  }

  var inventory = mvRecalculateInventory();
  mvAppendAudit(
    actor,
    'updateOpeningStock',
    material,
    'تعديل الرصيد الافتتاحي للمادة ' + material + ' إلى ' + openingStock
  );
  return { ok: true, inventory: inventory };
}

function mvReadReports() {
  var sheet = mvGetSheet(MV.SHEETS.ARCHIVE);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  var output = [];
  for (var i = 0; i < rows.length; i++) {
    var id = mvText(rows[i][0]);
    var raw = mvText(rows[i][1]);
    var updatedAt = mvFormatDate(rows[i][2]);
    if (!id && !raw) continue;
    try {
      var report = JSON.parse(raw);
      if (report && typeof report === 'object') {
        if (!report.id) report.id = id;
        if (!report.updatedAt && updatedAt) report.updatedAt = updatedAt;
        output.push(report);
      }
    } catch (_) {}
  }
  return output;
}

function mvReadStandards() {
  var sheet = mvGetSheet(MV.SHEETS.STANDARDS);
  var raw = mvText(sheet.getRange('A1').getValue());
  if (!raw) return MV_DEFAULT_STANDARDS;
  try {
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : MV_DEFAULT_STANDARDS;
  } catch (_) {
    return MV_DEFAULT_STANDARDS;
  }
}

function mvReadTransfers() {
  var sheet = mvGetSheet(MV.SHEETS.TRANSFERS);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var rows = sheet.getRange(2, 1, lastRow - 1, 14).getValues();
  var output = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0]) output.push(mvMapTransfer(rows[i]));
  }
  return output;
}

function mvMapTransfer(row) {
  return {
    id: mvText(row[0]),
    date: mvFormatDateOnly(row[1]),
    shift: mvText(row[2]),
    batchNo: mvText(row[3]),
    type: mvText(row[4] || 'ISSUE').toUpperCase(),
    material: mvText(row[5]),
    qty: mvRound(mvNumber(row[6]), 4),
    status: mvText(row[7] || 'PENDING').toUpperCase(),
    handedBy: mvText(row[8]),
    receivedBy: mvText(row[9]),
    notes: mvText(row[10]),
    createdAt: mvFormatDate(row[11]),
    confirmedAt: mvFormatDate(row[12]),
    updatedAt: mvFormatDate(row[13])
  };
}

function mvReadInventory() {
  var sheet = mvGetSheet(MV.SHEETS.INVENTORY);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return mvRecalculateInventory();

  var rows = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
  var output = [];
  for (var i = 0; i < rows.length; i++) {
    if (!rows[i][0]) continue;
    output.push({
      material: mvText(rows[i][0]),
      nameAr: mvText(rows[i][1]),
      unit: mvText(rows[i][2]),
      openingStock: mvRound(mvNumber(rows[i][3]), 4),
      totalIssued: mvRound(mvNumber(rows[i][4]), 4),
      totalReturned: mvRound(mvNumber(rows[i][5]), 4),
      currentStock: mvRound(mvNumber(rows[i][6]), 4),
      minStock: mvRound(mvNumber(rows[i][7]), 4),
      updatedAt: mvFormatDate(rows[i][8])
    });
  }
  return output;
}

function mvRecalculateInventory() {
  var inventorySheet = mvGetSheet(MV.SHEETS.INVENTORY);
  var openingMap = {};
  var minimumMap = {};
  var lastInventoryRow = inventorySheet.getLastRow();

  if (lastInventoryRow >= 2) {
    var existing = inventorySheet.getRange(2, 1, lastInventoryRow - 1, 9).getValues();
    for (var i = 0; i < existing.length; i++) {
      var existingKey = mvText(existing[i][0]);
      if (!existingKey) continue;
      openingMap[existingKey] = mvNumber(existing[i][3]);
      minimumMap[existingKey] = mvNumber(existing[i][7]);
    }
  }

  var issuedMap = {};
  var returnedMap = {};
  for (var m = 0; m < MV_MATERIALS.length; m++) {
    issuedMap[MV_MATERIALS[m].key] = 0;
    returnedMap[MV_MATERIALS[m].key] = 0;
  }

  var transfers = mvReadTransfers();
  for (var t = 0; t < transfers.length; t++) {
    var transfer = transfers[t];
    if (transfer.status !== 'CONFIRMED') continue;
    if (transfer.type === 'ISSUE') {
      issuedMap[transfer.material] = mvNumber(issuedMap[transfer.material]) + mvNumber(transfer.qty);
    } else if (transfer.type === 'RETURN') {
      returnedMap[transfer.material] = mvNumber(returnedMap[transfer.material]) + mvNumber(transfer.qty);
    }
  }

  var now = mvNowIso();
  var rows = [];
  var output = [];

  for (var j = 0; j < MV_MATERIALS.length; j++) {
    var meta = MV_MATERIALS[j];
    var opening = mvRound(openingMap[meta.key] !== undefined ? openingMap[meta.key] : 0, 4);
    var minimum = mvRound(minimumMap[meta.key] !== undefined ? minimumMap[meta.key] : meta.minStock, 4);
    var issued = mvRound(issuedMap[meta.key] || 0, 4);
    var returned = mvRound(returnedMap[meta.key] || 0, 4);
    var current = mvRound(opening - issued + returned, 4);

    rows.push([meta.key, meta.nameAr, meta.unit, opening, issued, returned, current, minimum, now]);
    output.push({
      material: meta.key,
      nameAr: meta.nameAr,
      unit: meta.unit,
      openingStock: opening,
      totalIssued: issued,
      totalReturned: returned,
      currentStock: current,
      minStock: minimum,
      updatedAt: now
    });
  }

  if (lastInventoryRow >= 2) {
    inventorySheet.getRange(2, 1, lastInventoryRow - 1, 9).clearContent();
  }
  inventorySheet.getRange(2, 1, rows.length, 9).setValues(rows);
  return output;
}

function mvReadAudit() {
  var sheet = mvGetSheet(MV.SHEETS.AUDIT_LOG);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var startRow = Math.max(2, lastRow - MV.AUDIT_LIMIT + 1);
  var rows = sheet.getRange(startRow, 1, lastRow - startRow + 1, 6).getValues();
  var output = [];

  for (var i = rows.length - 1; i >= 0; i--) {
    if (!rows[i][0] && !rows[i][1]) continue;
    output.push({
      id: mvText(rows[i][0]),
      timestamp: mvFormatDate(rows[i][1]),
      actor: mvText(rows[i][2]),
      action: mvText(rows[i][3]),
      targetId: mvText(rows[i][4]),
      details: mvText(rows[i][5])
    });
  }
  return output;
}

function mvAppendAudit(actor, action, targetId, details) {
  try {
    var sheet = mvGetSheet(MV.SHEETS.AUDIT_LOG);
    var id = 'AUD-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1000);
    sheet.appendRow([
      id,
      mvNowIso(),
      mvText(actor) || 'system',
      mvText(action),
      mvText(targetId),
      mvText(details)
    ]);
  } catch (_) {}
}

function mvEnsureSchema() {
  var ss = mvGetSpreadsheet();

  var archive = ss.getSheetByName(MV.SHEETS.ARCHIVE) || ss.insertSheet(MV.SHEETS.ARCHIVE);
  if (archive.getLastRow() === 0) {
    archive.getRange(1, 1, 1, 3).setValues([['id', 'json', 'updatedAt']]);
    archive.setFrozenRows(1);
  }

  var standards = ss.getSheetByName(MV.SHEETS.STANDARDS) || ss.insertSheet(MV.SHEETS.STANDARDS);
  if (!mvText(standards.getRange('A1').getValue())) {
    var initialStandards = JSON.parse(JSON.stringify(MV_DEFAULT_STANDARDS));
    initialStandards.updatedAt = mvNowIso();
    standards.getRange('A1').setValue(JSON.stringify(initialStandards));
  }

  var transfers = ss.getSheetByName(MV.SHEETS.TRANSFERS) || ss.insertSheet(MV.SHEETS.TRANSFERS);
  if (transfers.getLastRow() === 0) {
    transfers.getRange(1, 1, 1, 14).setValues([[
      'id', 'date', 'shift', 'batchNo', 'type', 'material', 'qty', 'status',
      'handedBy', 'receivedBy', 'notes', 'createdAt', 'confirmedAt', 'updatedAt'
    ]]);
    transfers.setFrozenRows(1);
  }

  var inventory = ss.getSheetByName(MV.SHEETS.INVENTORY) || ss.insertSheet(MV.SHEETS.INVENTORY);
  if (inventory.getLastRow() === 0) {
    inventory.getRange(1, 1, 1, 9).setValues([[
      'material', 'nameAr', 'unit', 'openingStock', 'totalIssued',
      'totalReturned', 'currentStock', 'minStock', 'updatedAt'
    ]]);
    inventory.setFrozenRows(1);
  }

  var users = ss.getSheetByName(MV.SHEETS.USERS) || ss.insertSheet(MV.SHEETS.USERS);
  if (users.getLastRow() === 0) {
    users.getRange(1, 1, 1, 5).setValues([[
      'username', 'pin', 'role', 'active', 'updatedAt'
    ]]);
    users.setFrozenRows(1);
  }
  mvEnsureDefaultUsers(users);

  var audit = ss.getSheetByName(MV.SHEETS.AUDIT_LOG) || ss.insertSheet(MV.SHEETS.AUDIT_LOG);
  if (audit.getLastRow() === 0) {
    audit.getRange(1, 1, 1, 6).setValues([[
      'id', 'timestamp', 'actor', 'action', 'targetId', 'details'
    ]]);
    audit.setFrozenRows(1);
  }
}

function mvEnsureDefaultUsers(usersSheet) {
  var existing = {};
  var lastRow = usersSheet.getLastRow();
  if (lastRow >= 2) {
    var names = usersSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = names.length - 1; i >= 0; i--) {
      var username = mvText(names[i][0]).toLowerCase();
      if (username === 'admin') {
        usersSheet.deleteRow(i + 2);
      } else if (username) {
        existing[username] = true;
      }
    }
  }

  var now = mvNowIso();
  for (var j = 0; j < MV_DEFAULT_USERS.length; j++) {
    var user = MV_DEFAULT_USERS[j];
    if (!existing[user.username.toLowerCase()]) {
      usersSheet.appendRow([user.username, user.pin, user.role, true, now]);
    }
  }
}

function testSetup() {
  mvEnsureSchema();
  mvRecalculateInventory();
  mvAppendAudit('system', 'testSetup', 'SCHEMA', 'تمت تهيئة الجداول بنجاح');
  Logger.log(JSON.stringify({
    ok: true,
    sheets: Object.keys(MV.SHEETS).map(function (key) { return MV.SHEETS[key]; }),
    checkedAt: mvNowIso()
  }, null, 2));
}

function mvGetSpreadsheet() {
  return SpreadsheetApp.openById(MV.SPREADSHEET_ID);
}

function mvGetSheet(name) {
  var ss = mvGetSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  return sheet;
}

function mvGetExpectedToken() {
  var stored = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
  if (stored === null) return MV.DEFAULT_SYNC_TOKEN;
  return mvText(stored);
}

function mvValidToken(provided) {
  var expected = mvGetExpectedToken();
  if (!expected) return true;
  return mvText(provided) === expected;
}

function mvGetSession(sessionToken) {
  var token = mvText(sessionToken);
  if (!token) return null;
  var raw = CacheService.getScriptCache().get('mv_session:' + token);
  if (!raw) return null;
  try {
    var session = JSON.parse(raw);
    return session && session.username && session.role ? session : null;
  } catch (_) {
    return null;
  }
}

function mvChangePin(body, username) {
  var currentPin = mvText(body.currentPin);
  var newPin = mvText(body.newPin);

  if (!/^[0-9]{4}$/.test(newPin)) {
    return { ok: false, error: 'يجب أن يتكون الرقم السري الجديد من 4 أرقام' };
  }
  if (!currentPin) {
    return { ok: false, error: 'أدخل الرقم السري الحالي' };
  }
  if (username.toLowerCase() === 'admin') {
    return { ok: false, error: 'حساب المدير لا يغير رقم PIN من الشيت' };
  }

  var sheet = mvGetSheet(MV.SHEETS.USERS);
  var row = mvFindRowByFirstColumn(sheet, username);
  if (row < 2) {
    return { ok: false, error: 'لم يتم العثور على حسابك في الشيت' };
  }

  var storedPin = mvText(sheet.getRange(row, 2).getValue());
  if (storedPin !== currentPin) {
    return { ok: false, error: 'الرقم السري الحالي غير صحيح' };
  }

  sheet.getRange(row, 2).setValue(newPin);
  sheet.getRange(row, 5).setValue(mvNowIso());
  mvAppendAudit(username, 'changePin', username, 'تم تغيير الرقم السري للحساب');
  return { ok: true, message: 'تم تغيير الرقم السري بنجاح' };
}

function mvRequireSession(body, allowedRoles) {
  var session = mvGetSession(body && body.sessionToken);
  if (!session) {
    return { ok: false, error: 'انتهت الجلسة أو لم يتم التحقق منها. سجّل الدخول مرة أخرى عبر الشيت.' };
  }

  for (var i = 0; i < allowedRoles.length; i++) {
    if (session.role === allowedRoles[i]) {
      return { ok: true, username: session.username, role: session.role };
    }
  }

  return { ok: false, error: 'ليس لديك صلاحية تنفيذ هذه العملية' };
}

function mvFindRowByFirstColumn(sheet, value) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    if (mvText(values[i][0]) === value) return i + 2;
  }
  return -1;
}

function mvIsValidMaterial(key) {
  for (var i = 0; i < MV_MATERIALS.length; i++) {
    if (MV_MATERIALS[i].key === key) return true;
  }
  return false;
}

function mvGetMaterialMeta(key) {
  for (var i = 0; i < MV_MATERIALS.length; i++) {
    if (MV_MATERIALS[i].key === key) return MV_MATERIALS[i];
  }
  return { key: key, nameAr: key, unit: 'pcs', minStock: 0 };
}

function mvText(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

function mvNumber(value) {
  var number = parseFloat(value);
  return isNaN(number) ? 0 : number;
}

function mvRound(value, decimals) {
  var factor = Math.pow(10, decimals || 4);
  return Math.round(mvNumber(value) * factor) / factor;
}

function mvNowIso() {
  return new Date().toISOString();
}

function mvFormatDate(value) {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  return mvText(value);
}

function mvFormatDateOnly(value) {
  if (!value) return '';
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var text = mvText(value);
  var match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : text;
}

function mvErrorMessage(err) {
  return err && err.message ? err.message : String(err);
}

function mvRespond(payload, callback) {
  var json = JSON.stringify(payload);
  if (callback && /^[a-zA-Z0-9_.$]+$/.test(callback)) {
    return ContentService
      .createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return mvJson(payload);
}

function mvJson(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

(function () {
  'use strict';

  var CATALOG = window.CATALOG || { sample: true, currency: 'ج.م', types: [] };
  var CUR = CATALOG.currency || 'ج.م';
  var KEY = 'mattress-invoice-v1';
  var nf = new Intl.NumberFormat('en-US');

  var linesEl = document.getElementById('lines');
  var tpl = document.getElementById('line-tpl');
  var lineCountEl = document.getElementById('line-count');
  var linesEmptyEl = document.getElementById('lines-empty');
  var piecesEl = document.getElementById('t-pieces');
  var linesNumEl = document.getElementById('t-lines');
  var grandEl = document.getElementById('t-total');
  var summaryEl = document.getElementById('summary');
  var waEl = document.getElementById('wa');
  var printSheet = document.getElementById('print-sheet');
  var toastEl = document.getElementById('toast');

  var factoryEl = document.getElementById('f-factory');
  var phoneEl = document.getElementById('f-phone');
  var dateEl = document.getElementById('f-date');
  var custEl = document.getElementById('f-cust');
  var depositEl = document.getElementById('f-deposit');
  var iTotalEl = document.getElementById('i-total');
  var iPaidEl = document.getElementById('i-paid');
  var iDueEl = document.getElementById('i-due');

  var qType = document.getElementById('q-type');
  var qSize = document.getElementById('q-size');
  var qQty = document.getElementById('q-qty');
  var qPrice = document.getElementById('q-price');
  var qDims = document.getElementById('q-dims');
  var qW = document.getElementById('q-w');
  var qL = document.getElementById('q-l');
  var qH = document.getElementById('q-h');
  var qAdd = document.getElementById('q-add');

  var lines = [];

  /* ---------- helpers ---------- */

  function money(n) { return nf.format(Math.round(n)); }
  function num(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }
  function intOf(v) { return Math.max(0, Math.floor(num(v))); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function dateLabel(v) {
    if (!v) return '';
    var p = String(v).split('-');
    if (p.length !== 3) return v;
    return pad(p[2]) + '/' + pad(p[1]) + '/' + p[0];
  }
  function typeById(id) {
    for (var i = 0; i < CATALOG.types.length; i++) {
      if (CATALOG.types[i].id === id) return CATALOG.types[i];
    }
    return null;
  }
  function sizeLabel(s) {
    if (!s) return '';
    return s.w + '×' + s.l + (s.h ? '×' + s.h : '') + ' سم';
  }
  function dims(r) {
    var d = (r.w || 0) + '×' + (r.l || 0);
    if (r.h) d += '×' + r.h;
    return d + ' سم';
  }
  /* السعر من القايمة: نفس النوع ونفس العرض والطول، ونفس الارتفاع لو موجود */
  function matchPrice(typeId, w, l, h) {
    var t = typeById(typeId);
    if (!t) return null;
    var loose = null;
    for (var i = 0; i < (t.sizes || []).length; i++) {
      var s = t.sizes[i];
      if (s.w !== w || s.l !== l) continue;
      if (h && s.h === h) return s;
      if (loose === null) loose = s;
    }
    return loose;
  }

  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
  }

  /* ---------- line cards ---------- */

  function buildLine(data) {
    var node = tpl.content.firstElementChild.cloneNode(true);
    var L = {
      el: node,
      type: node.querySelector('.type'),
      w: node.querySelector('[data-k="w"]'),
      l: node.querySelector('[data-k="l"]'),
      h: node.querySelector('[data-k="h"]'),
      qty: node.querySelector('[data-k="qty"]'),
      price: node.querySelector('[data-k="price"]'),
      meta: node.querySelector('.meta'),
      total: node.querySelector('.total'),
      idx: node.querySelector('.idx')
    };

    CATALOG.types.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.id;
      o.textContent = t.name;
      L.type.appendChild(o);
    });

    var first = CATALOG.types[0];
    var d = data || {};
    L.type.value = d.type || (first ? first.id : '');
    L.w.value = d.w != null ? d.w : (first && first.sizes[0] ? first.sizes[0].w : '');
    L.l.value = d.l != null ? d.l : (first && first.sizes[0] ? first.sizes[0].l : '');
    L.h.value = d.h != null ? d.h : (first && first.sizes[0] ? first.sizes[0].h : '');
    L.qty.value = d.qty != null ? d.qty : 1;
    L.price.value = d.price != null ? d.price : (first && first.sizes[0] ? first.sizes[0].price : '');

    function autoPrice() {
      var m = matchPrice(L.type.value, intOf(L.w.value), intOf(L.l.value), intOf(L.h.value));
      if (m) {
        L.price.value = String(m.price);
        L.price.classList.add('auto');
      } else {
        L.price.classList.remove('auto');
      }
    }

    L.type.addEventListener('change', function () {
      var t = typeById(L.type.value);
      var m = matchPrice(L.type.value, intOf(L.w.value), intOf(L.l.value), intOf(L.h.value));
      if (!m && t && t.sizes[0]) {
        L.w.value = String(t.sizes[0].w);
        L.l.value = String(t.sizes[0].l);
        L.h.value = String(t.sizes[0].h || '');
      }
      autoPrice();
      recompute();
    });
    [L.w, L.l, L.h].forEach(function (input) {
      input.addEventListener('input', function () {
        autoPrice();
        recompute();
      });
    });
    [L.qty, L.price].forEach(function (input) {
      input.addEventListener('input', function () {
        L.price.classList.remove('auto');
        recompute();
      });
    });

    node.querySelector('.dup').addEventListener('click', function () {
      var at = lines.indexOf(L);
      var copy = collectLine(L);
      var newL = insertLine(copy, at + 1);
      recompute();
      if (newL.el.scrollIntoView) newL.el.scrollIntoView({ block: 'nearest' });
      toast('اتنسخ — غيّر المقاس بس');
    });
    node.querySelector('.del').addEventListener('click', function () {
      lines = lines.filter(function (x) { return x !== L; });
      node.remove();
      recompute();
    });

    return L;
  }

  function insertLine(data, at) {
    var L = buildLine(data);
    if (at == null || at >= lines.length) {
      linesEl.appendChild(L.el);
      lines.push(L);
    } else {
      lines.splice(at, 0, L);
      linesEl.insertBefore(L.el, linesEl.children[at]);
    }
    return L;
  }

  function collectLine(L) {
    return {
      type: L.type.value,
      w: intOf(L.w.value),
      l: intOf(L.l.value),
      h: intOf(L.h.value),
      qty: intOf(L.qty.value),
      price: num(L.price.value)
    };
  }

  function collect() { return lines.map(collectLine); }

  /* ---------- quick add bar ---------- */

  function fillQuickTypes() {
    qType.innerHTML = '';
    CATALOG.types.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.id;
      o.textContent = t.name;
      qType.appendChild(o);
    });
  }

  function fillQuickSizes() {
    var t = typeById(qType.value);
    qSize.innerHTML = '';
    (t ? t.sizes : []).forEach(function (s, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = sizeLabel(s);
      qSize.appendChild(o);
    });
    var c = document.createElement('option');
    c.value = 'custom';
    c.textContent = 'مقاس مخصص';
    qSize.appendChild(c);
    qSize.value = '0';
    syncQuick();
  }

  function syncQuick() {
    var custom = qSize.value === 'custom';
    qDims.hidden = !custom;
    if (custom) {
      var m = matchPrice(qType.value, intOf(qW.value), intOf(qL.value), intOf(qH.value));
      if (m) qPrice.value = String(m.price);
      return;
    }
    var t = typeById(qType.value);
    var s = t && t.sizes[parseInt(qSize.value, 10)];
    if (s) qPrice.value = String(s.price);
  }

  qType.addEventListener('change', function () { fillQuickSizes(); });
  qSize.addEventListener('change', syncQuick);
  [qW, qL, qH].forEach(function (input) {
    input.addEventListener('input', syncQuick);
  });

  function quickLine() {
    var custom = qSize.value === 'custom';
    if (custom) {
      return {
        type: qType.value,
        w: intOf(qW.value),
        l: intOf(qL.value),
        h: intOf(qH.value),
        qty: Math.max(1, intOf(qQty.value)),
        price: num(qPrice.value)
      };
    }
    var t = typeById(qType.value);
    var s = t && t.sizes[parseInt(qSize.value, 10)];
    return {
      type: qType.value,
      w: s ? s.w : 0,
      l: s ? s.l : 0,
      h: s ? s.h : 0,
      qty: Math.max(1, intOf(qQty.value)),
      price: num(qPrice.value)
    };
  }

  qAdd.addEventListener('click', function () {
    var data = quickLine();
    if (!data.w || !data.l) {
      toast('اكتب العرض والطول الأول');
      return;
    }
    insertLine(data);
    recompute();
    toast('اتضاف بند ' + lines.length);
  });

  qQty.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); qAdd.click(); }
  });
  qPrice.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); qAdd.click(); }
  });

  /* ---------- totals, invoice, persistence ---------- */

  function recompute() {
    var rows = collect();
    var pieces = 0, grand = 0;
    rows.forEach(function (r) { pieces += r.qty; grand += Math.round(r.qty * r.price); });

    lines.forEach(function (L, i) {
      var r = rows[i];
      L.idx.textContent = String(i + 1);
      L.meta.textContent = r.qty + ' × ' + money(r.price) + ' ' + CUR;
      L.total.textContent = money(r.qty * r.price) + ' ' + CUR;
    });

    lineCountEl.textContent = rows.length + (rows.length === 1 ? ' بند' : ' بنود');
    linesNumEl.textContent = nf.format(rows.length);
    piecesEl.textContent = nf.format(pieces);
    grandEl.textContent = money(grand);
    linesEmptyEl.hidden = rows.length > 0;

    var paid = num(depositEl.value);
    var due = grand - paid;
    iTotalEl.textContent = money(grand) + ' ' + CUR;
    iPaidEl.textContent = money(paid) + ' ' + CUR;
    iDueEl.textContent = (due < 0 ? '−' : '') + money(Math.abs(due)) + ' ' + CUR;

    var text = invoiceText(rows, pieces, grand, paid, due);
    summaryEl.value = text;
    waEl.href = 'https://wa.me/?text=' + encodeURIComponent(text);
    printSheet.innerHTML = invoiceHTML(rows, pieces, grand, paid, due);
    save();
  }

  function invoiceText(rows, pieces, grand, paid, due) {
    var out = [];
    var factory = factoryEl.value.trim();
    var phone = phoneEl.value.trim();
    var cust = custEl.value.trim();
    var del = dateLabel(dateEl.value);

    out.push('فاتورة أوردر مراتب');
    if (factory) out.push(factory + (phone ? ' — تليفون ' + phone : ''));
    else if (phone) out.push('تليفون: ' + phone);
    if (del) out.push('التاريخ: ' + del);
    if (cust) out.push('العميل: ' + cust);
    out.push('');

    if (!rows.length) {
      out.push('مفيش بنود في الأوردر لسه.');
    } else {
      rows.forEach(function (r, i) {
        var t = typeById(r.type);
        out.push((i + 1) + ') ' + (t ? t.name : '') + ' — ' + dims(r) +
          ' — ' + r.qty + ' × ' + money(r.price) + ' = ' + money(r.qty * r.price) + ' ' + CUR);
      });
      out.push('');
      out.push('عدد القطع: ' + nf.format(pieces));
      out.push('الإجمالي: ' + money(grand) + ' ' + CUR);
      if (paid > 0) {
        out.push('المدفوع مقدم: ' + money(paid) + ' ' + CUR);
        out.push('المتبقي: ' + (due < 0 ? '−' : '') + money(Math.abs(due)) + ' ' + CUR);
      }
    }

    if (CATALOG.sample) {
      out.push('');
      out.push('(أسعار تجريبية — مش قايمة أسعار نهائية)');
    }
    return out.join('\n');
  }

  function invoiceHTML(rows, pieces, grand, paid, due) {
    var factory = factoryEl.value.trim();
    var phone = phoneEl.value.trim();
    var cust = custEl.value.trim();
    var del = dateLabel(dateEl.value);

    var h = '<h2 class="p-title">فاتورة أوردر مراتب</h2>';
    if (factory) h += '<p class="p-factory">' + esc(factory) + '</p>';
    h += '<p class="p-meta">';
    if (phone) h += 'تليفون: ' + esc(phone) + ' · ';
    if (del) h += 'التاريخ: ' + esc(del);
    h += '</p>';
    if (cust) h += '<p class="p-meta">العميل: ' + esc(cust) + '</p>';

    h += '<table class="p-table"><thead><tr><th>#</th><th>النوع</th><th>المقاس</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var t = typeById(r.type);
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(t ? t.name : '') + '</td><td>' + esc(dims(r)) +
        '</td><td>' + r.qty + '</td><td>' + money(r.price) + '</td><td>' + money(r.qty * r.price) + '</td></tr>';
    });
    h += '</tbody></table>';

    h += '<p class="p-sum"><span>عدد القطع: ' + nf.format(pieces) + '</span><span>الإجمالي: ' + money(grand) + ' ' + esc(CUR) + '</span></p>';
    if (paid > 0) {
      h += '<p class="p-sum"><span>المدفوع مقدم: ' + money(paid) + ' ' + esc(CUR) + '</span><span>المتبقي: ' +
        (due < 0 ? '−' : '') + money(Math.abs(due)) + ' ' + esc(CUR) + '</span></p>';
    }
    if (CATALOG.sample) h += '<p class="p-note">أسعار تجريبية — مش قايمة أسعار نهائية.</p>';
    return h;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        factory: factoryEl.value,
        phone: phoneEl.value,
        date: dateEl.value,
        deposit: depositEl.value,
        lines: collect()
      }));
    } catch (e) { /* التخزين مش متاح — الأداة بتشتغل عادي */ }
  }

  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return false;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return false; }
    if (!d || typeof d !== 'object') return false;
    factoryEl.value = d.factory || '';
    phoneEl.value = d.phone || '';
    dateEl.value = d.date || '';
    depositEl.value = d.deposit != null ? d.deposit : '0';
    (d.lines || []).forEach(function (row) { insertLine(row); });
    return (d.lines || []).length > 0;
  }

  /* ---------- actions ---------- */

  function copyInvoice() {
    var text = summaryEl.value;
    function done() { toast('الفاتورة اتنسخت'); }
    function fallback() {
      try {
        summaryEl.removeAttribute('readonly');
        summaryEl.select();
        summaryEl.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy');
        summaryEl.setAttribute('readonly', 'readonly');
        ok ? done() : toast('مقدرتش أنسخ — حدد النص وانسخه بإيدك');
      } catch (e) {
        summaryEl.setAttribute('readonly', 'readonly');
        toast('مقدرتش أنسخ — حدد النص وانسخه بإيدك');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  document.getElementById('copy').addEventListener('click', copyInvoice);
  document.getElementById('print').addEventListener('click', function () {
    recompute();
    window.print();
  });
  [factoryEl, phoneEl, dateEl, custEl, depositEl].forEach(function (el) {
    el.addEventListener('input', function () { recompute(); });
  });
  document.getElementById('new').addEventListener('click', function () {
    lines.forEach(function (L) { L.el.remove(); });
    lines = [];
    factoryEl.value = '';
    phoneEl.value = '';
    custEl.value = '';
    depositEl.value = '0';
    dateEl.value = todayISO();
    try { localStorage.removeItem(KEY); } catch (e) {}
    recompute();
    toast('أوردر جديد');
  });

  window.addEventListener('beforeprint', function () { recompute(); });

  /* ---------- start ---------- */

  fillQuickTypes();
  fillQuickSizes();
  if (!dateEl.value) dateEl.value = todayISO();
  if (!restore()) {
    qQty.value = '1';
  }
  recompute();
})();

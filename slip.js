// 給与明細のファイル出力(PDF・Excel)。名前や時給はここに書かない。
// 明細を「列の区切り(px)」と「行ごとのセル」で表して、PDFとExcelの両方に使う。
(function (root) {
  var W = 828;
  var HEAD = '#969696', CALC = '#c0c0c0', FOOT = '#808080', DAY = '#ffff99';
  var DAYS = [0, 46, 92, 161, 230, 299, 368, 437, 483, 529, 575, 621, 690, 759, 828]; // 日ごとの表
  var SUM = [0, 184, 368, 506, 644, 828];               // 集計の表
  var INFO = [0, 69, 138, 230, 391, 460, 644];          // 社員ID・氏名・所属
  var WEEK = '日月火水木金土';

  // o: {year, month, name, shop, address, rows, total, memo, holiday(date)}
  function model(o) {
    var rows = [], t = o.total;
    function row(h) { var r = { h: h, cells: [] }; rows.push(r); return r; }
    // x0..x1 のセル。kind: 's' 文字 / 'n' 数 / 'clock' 時刻 / 'dur' 時間
    function put(r, x0, x1, v, st, rs) {
      var c = { x0: x0, x1: x1, rs: rs || 1, v: v == null ? '' : v, kind: 's', size: 13, align: 'center', border: true };
      for (var k in st) c[k] = st[k];
      r.cells.push(c);
    }
    var B = { bold: true }, H = { bg: HEAD, bold: true }, PLAIN = { border: false };
    function n(v, extra) { var s = { kind: 'n' }; for (var k in extra) s[k] = extra[k]; return [v, s]; }
    function dur(v, extra) { var s = { kind: 'dur' }; for (var k in extra) s[k] = extra[k]; return [v, s]; }

    var r = row(34);
    put(r, 0, 92, o.year + ' 年', { bold: true, border: false, under: true });
    put(r, 92, 161, o.month, { bold: true, border: false, under: true, kind: 'n' });
    put(r, 184, 644, '支払明細', { size: 24, border: false });
    row(18);
    r = row(28);
    ['社員ID', '', '氏名', o.name, '所属', o.shop].forEach(function (v, i) { put(r, INFO[i], INFO[i + 1], v, i % 2 ? {} : H); });
    row(24);

    function summary(labels, values) {
      var a = row(24), b = row(24);
      labels.forEach(function (l, i) { put(a, SUM[i], SUM[i + 1], l, H); });
      values.forEach(function (v, i) { var st = v[1]; st.bg = CALC; put(b, SUM[i], SUM[i + 1], v[0], st); });
    }
    summary(['総就業時間', '早朝割増時間', '深夜割増時間', '残業割増時間', '残業割増時間'], [dur(t.work), dur(t.early), dur(t.night), dur(t.over), ['', {}]]);
    summary(['基本給', '早朝割増', '深夜割増', '残業割増', '消費税'], [n(t.basePay), n(t.earlyPay), n(t.nightPay), n(t.overPay), n(t.tax)]);
    summary(['その他手当', '交通費', '出勤日数', '支払総額', '税込支払総額'], [n(t.other), n(t.transport), n(t.days), n(t.total), n(t.totalWithTax)]);
    row(24);

    var h1 = row(24), h2 = row(24), h3 = row(24);
    function d(i, j) { return [DAYS[i], DAYS[j]]; }
    function head(r, i, j, v, rs) { var x = d(i, j); put(r, x[0], x[1], v, H, rs); }
    head(h1, 0, 1, '日', 3); head(h1, 1, 2, '曜日', 3);
    head(h1, 2, 4, 'タイムカード時刻'); head(h1, 4, 5, '休憩'); head(h1, 5, 7, '就業時刻'); head(h1, 7, 11, '就業時間');
    [1, 2, 3].forEach(function (k) { head(h1, 10 + k, 11 + k, 'その他\n手当' + k + '\n(金額)', 3); });
    head(h2, 2, 3, '出社', 2); head(h2, 3, 4, '退社', 2); head(h2, 4, 5, '休憩取得\n時間\n(H:MM)', 2);
    head(h2, 5, 6, '開始時刻', 2); head(h2, 6, 7, '終了時刻', 2); head(h2, 7, 8, '基本', 2);
    head(h2, 8, 9, '早朝'); head(h2, 9, 10, '深夜'); head(h2, 10, 11, '残業');
    head(h3, 8, 9, '割増'); head(h3, 9, 10, '割増'); head(h3, 10, 11, '割増');

    o.rows.forEach(function (x) {
      var p = x.date.split('/'), w = new Date(Date.UTC(+p[0], p[1] - 1, +p[2])).getUTCDay(), worked = x.start != null;
      var color = w === 0 || o.holiday(x.date) ? '#ee0000' : (w === 6 ? '#0000ff' : '#000000');
      var r = row(24);
      var vals = [[+p[2], 'n', DAY], [WEEK[w], 's', DAY],
        [x.rawIn, 'clock'], [x.rawOut, 'clock'], [x.brk || null, 'dur'],
        [x.start, 'clock', CALC], [x.end, 'clock', CALC], [worked ? x.work : null, 'dur', CALC],
        [worked ? x.early : null, 'dur', CALC], [worked ? x.night : null, 'dur', CALC], [x.over || null, 'dur', CALC],
        [x.other || null, 'n'], [null, 'n'], [null, 'n']];
      vals.forEach(function (v, i) {
        var st = { kind: v[1] };
        if (v[2]) st.bg = v[2];
        if (i < 2) st.color = color;
        put(r, DAYS[i], DAYS[i + 1], v[0], st);
      });
    });
    r = row(24);
    put(r, 0, DAYS[7], '合　　　　　計', { bg: FOOT, bold: true });
    [dur(t.work), dur(t.early), dur(t.night), dur(t.over), n(t.other), ['', {}], ['', {}]].forEach(function (v, i) {
      var st = v[1]; st.bg = CALC; put(r, DAYS[7 + i], DAYS[8 + i], v[0], st);
    });
    var left = { border: false, align: 'left', bold: true };
    if (t.adjust) put(row(22), 0, W, '調整額 ' + t.adjust.toLocaleString('ja-JP') + '(支払総額に含みます)', left);
    if (o.memo) put(row(22), 0, W, 'メモ: ' + o.memo, left);
    put(row(22), 437, W, o.shop, PLAIN);
    put(row(22), 437, W, o.address, PLAIN);
    return { width: W, rows: rows };
  }

  function clockText(m) { m = m % 1440; return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2); }
  function durText(m) { return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2); }
  function text(c) {
    if (c.v === '' || c.v === null) return '';
    if (c.kind === 'clock') return clockText(c.v);
    if (c.kind === 'dur') return durText(c.v);
    return typeof c.v === 'number' && c.kind === 'n' ? c.v.toLocaleString('ja-JP') : String(c.v);
  }

  /* ===== PDF: 画像にして A4 1枚いっぱいに置く ===== */
  var A4 = { w: 595.28, h: 841.89, margin: 20 }, DPI = 220;

  // シフト表(A4横)。o: {month, half:'1'|'2', days:[{d, w:'月'}], rows:[{name, cells:[['18-22'], []]}]}
  function shiftModel(o) {
    var W = 1032, NM = 88, cw = (W - NM) / o.days.length, rows = [];
    function row(h, first, values, colored) {
      var cells = [{ x0: 0, x1: NM, rs: 1, v: first, kind: 's', size: 14, align: 'center', border: true }];
      values.forEach(function (v, i) {
        var w = colored && o.days[i].w;
        cells.push({ x0: NM + cw * i, x1: NM + cw * (i + 1), rs: 1, v: v, kind: 's', size: 12, align: 'center', border: true,
          color: w === '日' ? '#ea4335' : (w === '土' ? '#0000ff' : '#000000') });
      });
      rows.push({ h: h, cells: cells });
    }
    row(31, o.month + '月', o.days.map(function (x) { return x.d + '日'; }), true);
    row(31, o.half === '1' ? '前半' : '後半', o.days.map(function (x) { return x.w; }), true);
    o.rows.forEach(function (r) {
      var lines = Math.max.apply(null, [1].concat(r.cells.map(function (c) { return c.length; })));
      row(Math.max(31, lines * 15 + 2), r.name, r.cells.map(function (c) { return c.join('\n'); }));
    });
    return { width: W, rows: rows, landscape: true };
  }
  function page(m) { return m && m.landscape ? { w: A4.h, h: A4.w, margin: 34 } : A4; }

  // 横はA4の幅いっぱい。縦は行の高さを伸び縮みさせて合わせる(文字はゆがめない)。横向きは縦に伸ばさない
  function draw(canvas, m) {
    var P = page(m), px = DPI / 72, cw = Math.round(P.w * px), ch = Math.round(P.h * px), mg = P.margin * px;
    canvas.width = cw; canvas.height = ch;
    var g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
    var total = 0; m.rows.forEach(function (r) { total += r.h; });
    var sx = (cw - mg * 2) / m.width, sy = (ch - mg * 2) / total;
    if (m.landscape) sy = Math.min(sx, sy);
    var ts = Math.min(sx, sy); // 文字の倍率
    var tops = [mg]; m.rows.forEach(function (r) { tops.push(tops[tops.length - 1] + r.h * sy); });
    m.rows.forEach(function (r, i) {
      r.cells.forEach(function (c) {
        var x = mg + c.x0 * sx, y = tops[i], w = (c.x1 - c.x0) * sx, h = tops[i + c.rs] - y;
        if (c.bg) { g.fillStyle = c.bg; g.fillRect(x, y, w, h); }
        g.strokeStyle = '#000'; g.lineWidth = Math.max(1, sx * 0.8);
        if (c.border) g.strokeRect(x, y, w, h);
        if (c.under) [3.5, 0.5].forEach(function (d) { g.beginPath(); g.moveTo(x, y + h - d * sy); g.lineTo(x + w, y + h - d * sy); g.stroke(); });
        var s = text(c); if (!s) return;
        var lines = s.split('\n'), size = c.size * ts, lh = size * 1.2;
        g.font = (c.bold ? 'bold ' : '') + size + 'px Arial,"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif';
        g.fillStyle = c.color || '#000'; g.textBaseline = 'middle';
        g.textAlign = c.align;
        var tx = c.align === 'left' ? x + 2 * sx : x + w / 2;
        lines.forEach(function (l, k) { g.fillText(l, tx, y + h / 2 + (k - (lines.length - 1) / 2) * lh, w - 2); });
      });
    });
  }

  function ascii(s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; }
  function concat(list) {
    var len = 0; list.forEach(function (a) { len += a.length; });
    var out = new Uint8Array(len), p = 0; list.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }
  // JPEG 1枚を A4 全面に置いた PDF
  function pdf(jpeg, iw, ih, m) {
    var P = page(m), draw = 'q ' + P.w + ' 0 0 ' + P.h + ' 0 0 cm /Im Do Q';
    var objs = [
      [ascii('<< /Type /Catalog /Pages 2 0 R >>')],
      [ascii('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')],
      [ascii('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + P.w + ' ' + P.h + '] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>')],
      [ascii('<< /Type /XObject /Subtype /Image /Width ' + iw + ' /Height ' + ih + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'), jpeg, ascii('\nendstream')],
      [ascii('<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream')]
    ];
    var parts = [ascii('%PDF-1.4\n')], pos = parts[0].length, offs = [];
    objs.forEach(function (o, i) {
      offs.push(pos);
      var all = concat([ascii((i + 1) + ' 0 obj\n')].concat(o, [ascii('\nendobj\n')]));
      parts.push(all); pos += all.length;
    });
    var x = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offs.forEach(function (o) { x += ('000000000' + o).slice(-10) + ' 00000 n \n'; });
    parts.push(ascii(x + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + pos + '\n%%EOF\n'));
    return concat(parts);
  }

  /* ===== Excel(.xlsx) ===== */
  var CRC = [];
  for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  function crc32(a) { var c = 0xFFFFFFFF; for (var i = 0; i < a.length; i++) c = CRC[(c ^ a[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function le(v, bytes) { var a = new Uint8Array(bytes); for (var i = 0; i < bytes; i++) a[i] = (v >>> (8 * i)) & 255; return a; }
  // 圧縮なしの zip
  function zip(files) {
    var enc = new TextEncoder(), body = [], dir = [], pos = 0;
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var common = [le(20, 2), le(0x800, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2)];
      var local = concat([le(0x04034b50, 4)].concat(common, [name, data]));
      dir.push(concat([le(0x02014b50, 4), le(20, 2)].concat(common, [le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(pos, 4), name])));
      body.push(local); pos += local.length;
    });
    var d = concat(dir);
    return concat(body.concat([d, le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(d.length, 4), le(pos, 4), le(0, 2)]));
  }
  function xml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function colName(i) { return (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26); }

  function xlsx(m, sheetName) {
    var edges = {}; m.rows.forEach(function (r) { r.cells.forEach(function (c) { edges[c.x0] = edges[c.x1] = 1; }); });
    edges[0] = edges[m.width] = 1;
    var xs = Object.keys(edges).map(Number).sort(function (a, b) { return a - b; });
    var at = function (x) { return xs.indexOf(x); };

    var fonts = ['<font><sz val="10"/><name val="Arial"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    function idx(list, v) { var i = list.indexOf(v); if (i < 0) { i = list.length; list.push(v); } return i; }
    function side(tag, style) { return style ? '<' + tag + ' style="' + style + '"><color rgb="FF000000"/></' + tag + '>' : '<' + tag + '/>'; }
    var FMT = { s: 0, n: 3, clock: 20, dur: 164 };
    function styleOf(c) {
      var font = idx(fonts, '<font>' + (c.bold ? '<b/>' : '') + '<sz val="' + Math.round(c.size * 0.75) + '"/><color rgb="FF' + (c.color || '#000000').slice(1).toUpperCase() + '"/><name val="Arial"/></font>');
      var fill = c.bg ? idx(fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c.bg.slice(1).toUpperCase() + '"/></patternFill></fill>') : 0;
      var s = c.border ? 'thin' : '';
      var border = idx(borders, '<border>' + side('left', s) + side('right', s) + side('top', s) + side('bottom', c.under ? 'double' : s) + '<diagonal/></border>');
      return idx(xfs, '<xf numFmtId="' + FMT[c.kind] + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="' + c.align + '" vertical="center"' + (String(c.v).indexOf('\n') >= 0 ? ' wrapText="1"' : ' shrinkToFit="1"') + '/></xf>');
    }

    var grid = m.rows.map(function () { return {}; }), merges = [];
    m.rows.forEach(function (r, i) {
      r.cells.forEach(function (c) {
        var a = at(c.x0), b = at(c.x1) - 1, s = styleOf(c);
        for (var y = i; y < i + c.rs; y++) for (var x = a; x <= b; x++) grid[y][x] = { s: s }; // 結合した範囲の全セルに罫線
        var ref = colName(a) + (i + 1);
        if (c.v !== '' && c.v !== null) {
          var v = c.v;
          if (c.kind === 'clock') v = (v % 1440) / 1440;
          if (c.kind === 'dur') v = v / 1440;
          grid[i][a].v = v;
        }
        if (b > a || c.rs > 1) merges.push(ref + ':' + colName(b) + (i + c.rs));
      });
    });

    var cols = xs.slice(1).map(function (x, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + ((x - xs[i]) / 7).toFixed(2) + '" customWidth="1"/>'; }).join('');
    // A4の縦横比に合わせて行を高くし、印刷で1枚いっぱいになるようにする
    var sum = 0; m.rows.forEach(function (r) { sum += r.h; });
    var tall = Math.max(1, m.width * (A4.h - 36) / (A4.w - 36) / sum * 1.12); // 1.12: Excelは列が少し広めに出る
    var data = grid.map(function (g, i) {
      return '<row r="' + (i + 1) + '" ht="' + (m.rows[i].h * 0.75 * tall).toFixed(2) + '" customHeight="1">' + Object.keys(g).map(Number).sort(function (a, b) { return a - b; }).map(function (x) {
        var c = g[x], head = '<c r="' + colName(x) + (i + 1) + '" s="' + c.s + '"';
        if (c.v === undefined) return head + '/>';
        if (typeof c.v === 'number') return head + '><v>' + c.v + '</v></c>';
        return head + ' t="inlineStr"><is><t xml:space="preserve">' + xml(c.v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');

    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
    var CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    var sheet = X + '<worksheet xmlns="' + NS + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>' + cols + '</cols><sheetData>' + data + '</sheetData><mergeCells count="' + merges.length + '">' + merges.map(function (r) { return '<mergeCell ref="' + r + '"/>'; }).join('') + '</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0" footer="0"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>';
    var styles = X + '<styleSheet xmlns="' + NS + '"><numFmts count="1"><numFmt numFmtId="164" formatCode="[h]:mm"/></numFmts><fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts><fills count="' + fills.length + '">' + fills.join('') + '</fills><borders count="' + borders.length + '">' + borders.join('') + '</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return zip([
      ['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/></Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="' + PKG + '"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + '<workbook xmlns="' + NS + '" xmlns:r="' + REL + '"><sheets><sheet name="' + xml(sheetName || '明細') + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="' + PKG + '"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', styles],
      ['xl/worksheets/sheet1.xml', sheet]
    ]);
  }

  var api = { model: model, shiftModel: shiftModel, draw: draw, pdf: pdf, xlsx: xlsx, text: text };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SlipFile = api;
})(this);

/* PDFを作って端末にダウンロードし、裏でGoogleドライブにも保存する(給与明細・シフト表)。
 * ドライブへは Auth.send で送る(画面は待たない・表示もしない。通信できなければ自動で送り直す)。 */
(function (root) {
  // model: SlipFile の表, name: 拡張子なしのファイル名, data: file.save に送る内容
  function run(model, name, data) {
    var cv = document.createElement('canvas'); SlipFile.draw(cv, model);
    var b = atob(cv.toDataURL('image/jpeg', .95).split(',')[1]), j = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) j[i] = b.charCodeAt(i);
    var file = new Blob([SlipFile.pdf(j, cv.width, cv.height, model)], { type: 'application/pdf' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name + '.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);

    var reader = new FileReader();
    reader.onload = function () {
      Auth.send('file.save', Object.assign({ pdf: String(reader.result).split(',')[1] }, data));
    };
    reader.readAsDataURL(file);
  }
  root.PdfSave = { run: run };
})(this);

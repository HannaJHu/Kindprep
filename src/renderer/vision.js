// Pictures: practice with a diagram (Practice > Diagrams), and Screen help on the Live call page.
// Screen help captures only when you click, press its key, or turn on Capture by itself in Settings.
(function () {
  const $ = (id) => document.getElementById(id);
  const api = window.rm;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const warn = (m) => window.RM && window.RM.warn(m);

  // Pictures are shown from Blob URLs (the page only allows self and blob: images).
  const urls = new Map();
  function blobUrl(data, mime) {
    const bin = atob(data); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  }
  async function fileUrl(file) {
    if (urls.has(file)) return urls.get(file);
    const r = await api.vision.picture(file);
    if (!r || !r.ok) return '';
    const u = blobUrl(r.data, r.mime); urls.set(file, u); return u;
  }
  async function showPicture(img, file) {
    const u = await fileUrl(file);
    if (u) img.src = u; else { img.alt = 'This picture is missing'; img.closest('figure')?.classList.add('missing'); }
  }

  // ---------- Practice with a picture ----------
  const D = { image: null, file: '', ivId: '', qId: '', list: [], i: 0, url: '', saved: false, busy: false };
  function setPicture(image, url) {
    if (D.url && ![...urls.values()].includes(D.url)) URL.revokeObjectURL(D.url);
    D.image = image; D.url = url; D.list = []; D.i = 0; D.saved = false;
    $('picImg').src = url; $('picBox').hidden = false; $('picAsk').disabled = false;
    $('picQCard').hidden = true; $('picState').textContent = 'Now click Ask me about it.';
  }
  function useData(data, mime) { D.file = ''; D.qId = ''; setPicture({ data, mime }, blobUrl(data, mime)); }

  $('picPick').addEventListener('click', async () => {
    const r = await api.vision.pickImage();
    if (r.canceled) return;
    if (!r.ok) { $('picState').textContent = r.error; return; }
    useData(r.data, r.mime);
  });
  // Paste a screenshot anywhere on the Diagrams page (not into a text box).
  document.addEventListener('paste', (e) => {
    if (!$('tab-diagram').classList.contains('on')) return;
    const item = [...(e.clipboardData?.items || [])].find((x) => x.kind === 'file' && /^image\/(png|jpeg|webp|gif)$/.test(x.type));
    if (!item) return;
    e.preventDefault();
    const f = item.getAsFile();
    if (!f || f.size > 10 * 1024 * 1024) { $('picState').textContent = 'That picture is too big (over 10 MB).'; return; }
    const rd = new FileReader();
    rd.onload = () => { const s = String(rd.result); useData(s.slice(s.indexOf(',') + 1), item.type); };
    rd.readAsDataURL(f);
  });

  $('picAsk').addEventListener('click', async () => {
    if (!D.image || D.busy) return;
    D.busy = true; $('picAsk').disabled = true; $('picState').textContent = 'Looking at the picture. This takes a few seconds.';
    try {
      const r = await api.vision.diagram(D.ivId || ivNow(), D.image, $('picNote').value.trim());
      if (!r.ok) { $('picState').textContent = r.error; return; }
      D.list = r.questions; D.i = 0; D.saved = false;
      $('picState').textContent = `${r.questions.length} questions ready.`;
      showQ();
      $('picQCard').hidden = false; $('picQCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally { D.busy = false; $('picAsk').disabled = !D.image; }
  });
  function showQ() {
    const q = D.list[D.i]; if (!q) return;
    $('picCount').textContent = `Question ${D.i + 1} of ${D.list.length}`;
    $('picQ').textContent = q.q;
    $('picWhere').textContent = q.where ? `Look at ${q.where}` : '';
    $('picWhere').hidden = !q.where;
    delete $('picShow').dataset.nudged;
    $('picMine').value = ''; $('picModel').hidden = true; $('picModel').textContent = '';
    $('picShow').textContent = 'Show the model answer';
    $('picNext').textContent = D.i + 1 < D.list.length ? 'Next question' : 'Start over';
    $('picSave').hidden = false;
    $('picSave').disabled = D.saved;
    $('picSave').textContent = D.saved ? 'Saved to my interview' : 'Save these questions to my interview';
  }
  $('picShow').addEventListener('click', () => {
    const q = D.list[D.i]; if (!q) return;
    if (!$('picMine').value.trim() && $('picShow').dataset.nudged !== String(D.i)) {
      $('picShow').dataset.nudged = String(D.i);
      $('picShow').textContent = 'Show it anyway';
      $('picMine').focus(); return;
    }
    $('picModel').textContent = q.answer || 'No model answer this time.';
    $('picModel').hidden = false;
  });
  $('picNext').addEventListener('click', () => { D.i = D.i + 1 < D.list.length ? D.i + 1 : 0; showQ(); $('picMine').focus(); });
  $('picSave').addEventListener('click', async () => {
    if (!D.list.length || D.saved) return;
    $('picSave').disabled = true; $('picSaveState').textContent = 'Saving';
    const image = D.file ? { file: D.file } : D.image;
    const r = await api.vision.saveQuestions(D.ivId || ivNow(), image, D.list, D.qId || null);
    if (!r.ok) { $('picSave').disabled = false; $('picSaveState').textContent = r.error; return; }
    D.saved = true; $('picSave').textContent = 'Saved to my interview';
    $('picSaveState').textContent = r.added ? `Added ${r.added} to Questions and answers.` : 'They were already there.';
    if (window.IV && window.IV.reload) window.IV.reload();
  });

  // Opened from a question's picture on the Questions and answers page.
  async function openPicture({ file, ivId, qId, note }) {
    const u = await fileUrl(file);
    if (!u) { warn('This picture is missing.'); return; }
    const r = await api.vision.picture(file);
    D.file = file; D.ivId = ivId || ''; D.qId = qId || '';
    setPicture({ data: r.data, mime: r.mime }, u);
    $('picNote').value = note ? String(note).slice(0, 300) : '';
    window.RM.showTab('diagram');
    $('picAsk').click();
  }

  // The interview Kindprep would use now: the call's, else the one picked on Live call, else the current one.
  function ivNow() {
    const v = ($('liveIv') && $('liveIv').value) || '';
    return v.split('|')[0] || '';
  }

  // ---------- Screen help ----------
  let S = {}; let busy = false; let answer = ''; let shotUrl = ''; let autoTimer = 0; let lastAuto = 0; let held = false;
  function settings(s) {
    S = s || {};
    const on = Boolean(S.screenHelp);
    $('screenHelpOn').checked = on;
    $('screenTools').hidden = !on; $('screenOffNote').hidden = on;
    $('screenReminder').hidden = !on || Boolean(S.screenHelpSeen);
    const hold = S.screenMode === 'hold';
    $('screenGo').textContent = hold ? 'Capture screen' : 'Capture and answer question';
    $('screenNow').hidden = !hold || !held;
    const key = S.screenAccelerator;
    $('screenKeyNote').textContent = (key ? `From any app, press ${key}. ` : '') + 'During a call the answer also shows in the captions.';
    sign();
    autoLoop();
  }
  $('screenHelpOn').addEventListener('change', () => {
    const on = $('screenHelpOn').checked;
    window.RM.save(on ? { screenHelp: true } : { screenHelp: false, screenAuto: false });
  });
  $('screenReminderOk').addEventListener('click', () => window.RM.save({ screenHelpSeen: true }));
  $('screenMore').addEventListener('click', () => { window.RM.showTab('settings'); if (window.setSection) window.setSection('trigger'); setTimeout(() => $('screenSettings')?.scrollIntoView({ block: 'start' }), 60); });
  $('screenQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(held && S.screenMode === 'hold' ? 'screenNow' : 'screenGo').click(); } });

  async function go(mode) {
    if (busy && mode !== 'hold') return;
    const r = await api.vision.screenGo(ivNow(), $('screenQ').value.trim(), mode);
    if (r && !r.ok && !r.canceled && r.error) $('screenState').textContent = r.error;
  }
  $('screenGo').addEventListener('click', () => go(S.screenMode === 'hold' ? 'hold' : 'answer'));
  $('screenNow').addEventListener('click', () => go('held'));

  // The red sign at the top: shows while a capture is happening, and the whole time Capture by itself is on.
  let capturing = 0;
  function sign() {
    const auto = Boolean(S.screenHelp && S.screenAuto);
    $('captureSign').hidden = !(auto || capturing);
    $('captureSignText').textContent = auto ? 'Screen capture by itself is on' : 'Capturing the screen';
  }
  function flash() { clearTimeout(capturing); capturing = setTimeout(() => { capturing = 0; sign(); }, 1500); sign(); }

  api.onScreenHelp((m) => {
    if (!m) return;
    if (m.state === 'shot') {
      flash();
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      shotUrl = blobUrl(m.image.data, m.image.mime); $('screenShot').src = shotUrl;
      $('screenOut').hidden = false;
      held = Boolean(m.held);
      if (held) {
        $('screenAnswer').textContent = '';
        $('screenState').textContent = 'Captured. Type their question if you like, then click Answer now.';
        $('screenNow').hidden = false;
      }
      if (m.from === 'auto') lastAuto = Date.now();
    } else if (m.state === 'start') {
      busy = true; answer = ''; held = false; $('screenNow').hidden = true;
      $('screenAnswer').textContent = ''; $('screenOut').hidden = false;
      $('screenState').textContent = 'Answering';
      $('screenGo').disabled = true;
    } else if (m.state === 'text') {
      answer = m.text; $('screenAnswer').textContent = answer;
    } else if (m.state === 'done') {
      busy = false; $('screenGo').disabled = false;
      const first = m.firstMs ? ` First words in ${(m.firstMs / 1000).toFixed(1)} s.` : '';
      $('screenState').textContent = `Answered in ${(m.totalMs / 1000).toFixed(1)} s.${first}`;
    } else if (m.state === 'error') {
      busy = false; $('screenGo').disabled = false; $('screenState').textContent = m.error;
    }
  });

  // Capture by itself: every 10 seconds a tiny look at the screen. A new answer only when the screen changed,
  // at most every 20 seconds, and never while one is on the way.
  function autoLoop() {
    const want = Boolean(S.screenHelp && S.screenAuto);
    if (!want) { clearInterval(autoTimer); autoTimer = 0; return; }
    if (autoTimer) return;
    api.vision.screenChanged(true);
    autoTimer = setInterval(async () => {
      if (busy || Date.now() - lastAuto < 20000) return;
      const r = await api.vision.screenChanged(false);
      if (r && r.ok && r.changed && !busy) { lastAuto = Date.now(); api.vision.screenAuto(ivNow()); }
    }, 10000);
  }

  window.Vision = { settings, openPicture, showPicture };
  api.getSettings().then((s) => { if (s && !Object.keys(S).length) settings(s); }).catch(() => {});
})();

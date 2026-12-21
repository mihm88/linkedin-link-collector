{
  const CFG = window.COLLECTOR_CONFIG || {};
  const LC = window.LinkCollector;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} }
  };

  // Label table cells for the phone layout
  new MutationObserver(() => {
    for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
    }
  }).observe(document.body, { childList: true, subtree: true });

  let rows = [];

  $('ep').value = store.get('lc-admin-ep') || CFG.endpoint || '';
  $('key').value = store.get('lc-admin-key');
  $('formUrl').value = store.get('lc-admin-form') || new URL('./', location.href).href;

  const ep = () => $('ep').value.trim();
  const key = () => $('key').value.trim();
  function say(id, text, bad) { const el = $(id); el.textContent = text; el.className = 'msg' + (bad ? ' err' : ''); }

  async function fetchExport(format) {
    const e = ep(), k = key();
    if (!k) throw new Error('اكتب مفتاح المسؤول أولاً.');
    store.set('lc-admin-ep', e); store.set('lc-admin-key', k);
    let r;
    if (e) r = await fetch(`${e}?action=export&format=${format}&key=${encodeURIComponent(k)}`, { redirect: 'follow' });
    else r = await fetch(`api/export?format=${format}`, { headers: { 'X-Admin-Key': k } });
    if (format === 'csv') {
      const text = await r.text();
      if (text.trim().startsWith('{')) throw new Error('المفتاح غير صحيح.');
      return text;
    }
    const data = await r.json();
    if (!data.ok) throw new Error(data.code === 'auth' ? 'المفتاح غير صحيح.' : 'تعذّر التحميل.');
    return data.rows || [];
  }

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const fmtDate = iso => { const d = new Date(iso); return isNaN(d) ? String(iso || '') : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };

  function render() {
    const q = $('q').value.trim().toLowerCase();
    const list = rows.filter(r => !q || [r.name, r.phone, r.linkedin_url].join(' ').toLowerCase().includes(q))
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    const now = Date.now(), today = new Date(); today.setHours(0, 0, 0, 0);
    $('sTotal').textContent = rows.length;
    $('sToday').textContent = rows.filter(r => new Date(r.submitted_at) >= today).length;
    $('sWeek').textContent = rows.filter(r => now - new Date(r.submitted_at) < 7 * 864e5).length;
    const canDelete = !ep();
    $('rows').innerHTML = list.length ? list.map(r => {
      const url = /^https:\/\/www\.linkedin\.com\//.test(r.linkedin_url) ? r.linkedin_url : '';
      return `<tr><td>${esc(r.name)}</td><td class="ph">${esc(r.phone)}</td>
        <td>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(r.linkedin_slug || url)}</a>` : esc(r.linkedin_url)}</td>
        <td class="dt">${esc(fmtDate(r.updated_at || r.submitted_at))}</td>
        <td>${r.source ? `<span class="tag">${esc(r.source)}</span>` : ''}</td>
        <td>${canDelete ? `<button type="button" data-del="${esc(r.phone)}">حذف</button>` : ''}</td></tr>`;
    }).join('') : `<tr><td colspan="6" class="muted">${rows.length ? 'لا نتائج.' : 'لا توجد ردود بعد.'}</td></tr>`;
  }

  $('load').addEventListener('click', async () => {
    say('msg', 'جارٍ التحميل…');
    try { rows = await fetchExport('json'); render(); say('msg', `تم تحميل ${rows.length} ردًّا.`); }
    catch (e) { say('msg', e.message || 'تعذّر الاتصال.', true); }
  });
  $('csv').addEventListener('click', async () => {
    try { download(`linkedin-links_${stamp()}.csv`, await fetchExport('csv'), 'text/csv;charset=utf-8'); say('msg', 'تم تنزيل CSV.'); }
    catch (e) { say('msg', e.message || 'تعذّر التنزيل.', true); }
  });
  $('json').addEventListener('click', async () => {
    try { download(`linkedin-links_${stamp()}.json`, JSON.stringify(await fetchExport('json'), null, 2), 'application/json'); say('msg', 'تم تنزيل JSON.'); }
    catch (e) { say('msg', e.message || 'تعذّر التنزيل.', true); }
  });
  $('q').addEventListener('input', render);
  $('rows').addEventListener('click', async e => {
    const phone = e.target.dataset && e.target.dataset.del;
    if (!phone) return;
    if (e.target.textContent !== 'تأكيد الحذف') { e.target.textContent = 'تأكيد الحذف'; return; }
    const r = await fetch('api/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Key': key() }, body: JSON.stringify({ phone }) }).then(x => x.json()).catch(() => ({}));
    if (r.ok) { rows = rows.filter(x => x.phone !== phone); render(); say('msg', 'تم الحذف.'); } else say('msg', 'تعذّر الحذف.', true);
  });

  // ---------- sharing ----------
  function shareUrl(extra) {
    const u = new URL($('formUrl').value.trim() || location.href, location.href);
    if (/admin(\.html)?$/.test(u.pathname)) u.pathname = u.pathname.replace(/admin(\.html)?$/, '');
    const src = $('src').value.trim();
    if (src) u.searchParams.set('src', src);
    for (const [k, v] of Object.entries(extra || {})) if (v) u.searchParams.set(k, v);
    return u.href;
  }
  const inviteText = url => `السلام عليكم ورحمة الله،\nبمناسبة «لمة المحترفين 4» (الخميس 24 – الجمعة 25 ديسمبر 2026)، يجمع نادي المحترفين السودانيين روابط حسابات LinkedIn للتواصل المهني بين الأعضاء والمشاركين. أرجو تعبئة هذا النموذج القصير (أقل من دقيقة):\n${url}\n\nHello! Ahead of “Lammat Al-Muhtarifeen 4” (24–25 December 2026), the Sudanese Professionals Club is collecting LinkedIn profile links for professional networking. Please fill in this one-minute form:\n${url}`;

  function drawQR() {
    const url = shareUrl();
    $('waAll').href = 'https://wa.me/?text=' + encodeURIComponent(inviteText(url));
    try {
      const qr = qrcode(0, 'M');
      qr.addData(url, 'Byte');
      qr.make();
      $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch { $('qr').textContent = ''; }
  }
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

  async function copy(text, id) {
    try { await navigator.clipboard.writeText(text); say(id, 'تم النسخ.'); }
    catch { say(id, 'لم يُسمح بالنسخ؛ انسخ يدويًا: ' + text, true); }
  }
  $('copyLink').addEventListener('click', () => copy(shareUrl(), 'msg2'));
  $('copyMsg').addEventListener('click', () => copy(inviteText(shareUrl()), 'msg2'));
  ['formUrl', 'src'].forEach(id => $(id).addEventListener('input', () => { store.set('lc-admin-form', $('formUrl').value.trim()); drawQR(); }));
  drawQR();

  // ---------- personalised invites ----------
  let invites = [];
  $('build').addEventListener('click', () => {
    invites = $('list').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
      const m = line.match(/^(.*?)[,،;\t]\s*([+\d\u0660-\u0669][\d\s\-()+\u0660-\u0669]{6,})\s*$/);
      const name = (m ? m[1] : line).trim();
      const ph = m ? LC.normalisePhone(m[2], CFG.defaultCountry || '966') : { ok: false };
      const link = shareUrl({ n: name, p: ph.ok ? ph.e164 : '' });
      return { name, phone: ph.ok ? ph.e164 : '', link };
    });
    $('inv').innerHTML = invites.map(i => {
      const wa = i.phone ? `https://wa.me/${i.phone.slice(1)}?text=${encodeURIComponent(inviteText(i.link))}` : '';
      return `<tr><td>${esc(i.name)}</td><td class="ph">${esc(i.phone || '—')}</td><td>${wa ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">واتساب</a>` : ''} <a href="${esc(i.link)}" target="_blank" rel="noopener">الرابط</a></td></tr>`;
    }).join('');
  });
  $('copyInv').addEventListener('click', () => copy(LC.toCSV(invites, ['name', 'phone', 'link']).replace(/^\uFEFF/, ''), 'msg2'));
}

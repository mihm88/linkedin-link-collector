{
  const CFG = window.COLLECTOR_CONFIG || {};
  const LC = window.LinkCollector;
  const EP = String(CFG.endpoint || '').trim();       // Apps Script URL, or '' for the Node server
  const $ = id => document.getElementById(id);

  const T = {
    ar: {
      title: 'شارك رابط حسابك على LinkedIn',
      lead: 'ثلاث خطوات قصيرة: اسمك ورقمك، ثم نفتح لك صفحتك على LinkedIn لتنسخ رابطها، ثم توافق وترسل.',
      s1: 'بياناتك', name: 'الاسم الكامل', phone: 'رقم الجوال',
      verify: 'تأكيد هويتي عبر LinkedIn (اختياري)', verified: 'تم التحقق عبر LinkedIn: ',
      s2: 'رابط حسابك على LinkedIn',
      s2hint: 'اضغط الزر لفتح صفحتك الشخصية على LinkedIn، انسخ رابطها، ثم عُد إلى هنا واضغط «الصق رابطي».',
      open: 'افتح صفحتي على LinkedIn', paste: 'الصق رابطي',
      howTitle: 'كيف أنسخ الرابط؟',
      how1: 'على الكمبيوتر: بعد فتح صفحتك، انسخ العنوان من شريط المتصفح (Ctrl+C).',
      how2: 'في تطبيق الجوال: افتح ملفك الشخصي ← زر «المزيد» (…) ← «مشاركة الملف الشخصي» أو «إرسال الملف الشخصي» ← «نسخ الرابط».',
      how3: 'إذا لم تكن مسجّل الدخول، سجّل الدخول أولاً ثم اضغط زر الفتح مرة أخرى.',
      openM: 'افتح LinkedIn وانسخ رابطي',
      m1: 'سيفتح تطبيق LinkedIn. إن لم تظهر صفحتك، اضغط صورتك ← «عرض الملف الشخصي».',
      m2: 'اضغط زر «المزيد» (…) في صفحتك.',
      m3: 'اختر «مشاركة الملف الشخصي عبر…» أو «إرسال الملف الشخصي» ← «نسخ» أو «نسخ الرابط».',
      m4: 'ارجع إلى هذه الصفحة (زر الرجوع أو من التطبيقات المفتوحة) واضغط «الصق رابطي». ما كتبته محفوظ.',
      altBtn: 'لا تريد التطبيق؟ افتح الصفحة في المتصفح',
      altAndroid: 'تفتح في Chrome. ستحتاج تسجيل الدخول هناك إن لم تكن مسجّلًا.',
      altIOS: 'لا تريد التطبيق؟ اضغط مطوّلًا على الزر الأخضر واختر فتح الرابط في المتصفح بدل التطبيق.',
      liLabel: 'رابط الحساب', found: 'تم التعرّف على الحساب:',
      s3: 'الموافقة والإرسال', send: 'إرسال', sending: 'جارٍ الإرسال…',
      consent: org => `أوافق على مشاركة اسمي ورقم جوالي ورابط حسابي على LinkedIn مع ${org || 'منظّم هذه القائمة'} لغرض التواصل المهني، وأعلم أنه يمكنني طلب حذفها في أي وقت.`,
      doneTitle: n => `شكرًا ${n}!`, doneText: 'تم حفظ بياناتك. يمكنك إغلاق هذه الصفحة.', edit: 'تعديل بياناتي',
      foot: 'لا نصل إلى حسابك ولا كلمة مرورك. نحفظ فقط ما تكتبه أنت في هذه الصفحة.',
      returned: 'أهلاً بعودتك — اضغط «الصق رابطي» لإضافة الرابط الذي نسخته.',
      pasteBlocked: 'لم يسمح المتصفح بقراءة الحافظة. الصق الرابط يدويًا في الحقل أدناه (ضغطة مطوّلة ← لصق).',
      err: {
        empty: 'هذا الحقل مطلوب.', badName: 'اكتب اسمك (حرفان على الأقل).', badPhone: 'رقم الجوال غير صحيح.',
        notLinkedIn: 'هذا ليس رابط LinkedIn. انسخ رابط صفحتك الشخصية.',
        notProfile: 'هذا رابط صفحة شركة أو منشور، نحتاج رابط ملفك الشخصي (linkedin.com/in/…).',
        short: 'هذا رابط مختصر (lnkd.in). افتحه ثم انسخ الرابط الكامل من شريط العنوان.',
        me: 'هذا الرابط العام /in/me. افتحه أولاً ثم انسخ الرابط الذي يظهر بعد التحويل.',
        noConsent: 'نحتاج موافقتك قبل الإرسال.', spam: 'تعذّر الإرسال.',
        network: 'تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا — لم تضع بياناتك.',
        server: 'حدث خطأ في الخادم. حاول بعد قليل.', setup: 'لم يتم ضبط عنوان الحفظ بعد (config.js).'
      }
    },
    en: {
      title: 'Share your LinkedIn profile link',
      lead: 'Three quick steps: your name and number, then we open your LinkedIn profile so you can copy its link, then agree and send.',
      s1: 'Your details', name: 'Full name', phone: 'Mobile number',
      verify: 'Confirm my identity with LinkedIn (optional)', verified: 'Verified with LinkedIn: ',
      s2: 'Your LinkedIn profile link',
      s2hint: 'Tap the button to open your own LinkedIn profile, copy its link, then come back and tap “Paste my link”.',
      open: 'Open my LinkedIn profile', paste: 'Paste my link',
      howTitle: 'How do I copy the link?',
      how1: 'On a computer: once your profile opens, copy the address from the browser bar (Ctrl+C / ⌘C).',
      how2: 'In the mobile app: open your profile → “More” (…) → “Share profile” or “Send profile” → “Copy link”.',
      how3: 'Not signed in? Sign in first, then tap the open button again.',
      openM: 'Open LinkedIn and copy my link',
      m1: 'The LinkedIn app opens. If your profile does not show, tap your photo → “View profile”.',
      m2: 'Tap the “More” (…) button on your profile.',
      m3: 'Choose “Share profile via…” or “Send profile” → “Copy” or “Copy link”.',
      m4: 'Come back to this page (Back button or recent apps) and tap “Paste my link”. What you typed is kept.',
      altBtn: 'Rather not use the app? Open it in the browser',
      altAndroid: 'Opens in Chrome. You may need to sign in there.',
      altIOS: 'Rather not use the app? Press and hold the green button and choose to open the link in the browser instead.',
      liLabel: 'Profile link', found: 'Profile found:',
      s3: 'Consent and send', send: 'Send', sending: 'Sending…',
      consent: org => `I agree to share my name, mobile number and LinkedIn profile link with ${org || 'the organiser of this list'} for professional contact, and I know I can ask for them to be deleted at any time.`,
      doneTitle: n => `Thank you, ${n}!`, doneText: 'Your details are saved. You can close this page.', edit: 'Edit my details',
      foot: 'We never access your account or password. We only save what you type on this page.',
      returned: 'Welcome back — tap “Paste my link” to add the link you copied.',
      pasteBlocked: 'Your browser did not allow reading the clipboard. Paste the link into the box below (long-press → Paste).',
      err: {
        empty: 'This field is required.', badName: 'Please type your name (at least 2 letters).', badPhone: 'That mobile number does not look right.',
        notLinkedIn: 'That is not a LinkedIn link. Copy the link of your own profile.',
        notProfile: 'That is a company page or a post. We need your profile link (linkedin.com/in/…).',
        short: 'That is a short link (lnkd.in). Open it, then copy the full link from the address bar.',
        me: 'That is the generic /in/me link. Open it, then copy the link you land on.',
        noConsent: 'We need your consent before sending.', spam: 'Could not send.',
        network: 'Could not connect. Check your internet and try again — nothing is lost.',
        server: 'Server error. Please try again shortly.', setup: 'The save address is not configured yet (config.js).'
      }
    }
  };

  const COUNTRIES = [
    ['966', 'السعودية', 'Saudi Arabia'], ['249', 'السودان', 'Sudan'], ['971', 'الإمارات', 'UAE'],
    ['965', 'الكويت', 'Kuwait'], ['973', 'البحرين', 'Bahrain'], ['974', 'قطر', 'Qatar'], ['968', 'عُمان', 'Oman'],
    ['20', 'مصر', 'Egypt'], ['962', 'الأردن', 'Jordan'], ['961', 'لبنان', 'Lebanon'], ['212', 'المغرب', 'Morocco'],
    ['44', 'المملكة المتحدة', 'United Kingdom'], ['1', 'أمريكا/كندا', 'USA/Canada'], ['91', 'الهند', 'India'],
    ['92', 'باكستان', 'Pakistan'], ['63', 'الفلبين', 'Philippines'], ['90', 'تركيا', 'Turkey']
  ];

  // Phones usually open linkedin.com links in the LinkedIn app (that is where people are signed in),
  // so on phones we guide them through copying the link inside the app.
  const UA = navigator.userAgent || '';
  const IS_ANDROID = /Android/i.test(UA);
  const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const IS_MOBILE = IS_ANDROID || IS_IOS;
  const ME = 'https://www.linkedin.com/in/me/';
  // Android: an intent: link makes Chrome open the page instead of the app
  const ANDROID_BROWSER = 'intent://www.linkedin.com/in/me/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(ME) + ';end';

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };

  const params = new URLSearchParams(location.search);
  let lang = params.get('lang') || store.get('lc-lang') || CFG.defaultLang || 'ar';
  if (!T[lang]) lang = 'ar';
  let awaitingReturn = false;
  let liErrShown = false;
  let noBackend = false;   // true on a static host (GitHub Pages) when config.js has no endpoint yet

  function t(k) { return T[lang][k]; }
  // A config value can be one text, or {ar: …, en: …}
  function pick(v) { return v && typeof v === 'object' && !Array.isArray(v) ? (v[lang] || v.ar || v.en) : v; }

  function renderCountries() {
    const sel = $('cc'), cur = sel.value || params.get('cc') || CFG.defaultCountry || '966';
    sel.innerHTML = '';
    for (const [code, ar, en] of COUNTRIES) {
      const o = document.createElement('option');
      o.value = code; o.textContent = `+${code} ${lang === 'ar' ? ar : en}`;
      sel.appendChild(o);
    }
    sel.value = COUNTRIES.some(c => c[0] === cur) ? cur : '966';
  }

  function applyLang() {
    const d = document.documentElement;
    d.lang = lang; d.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');
    document.querySelectorAll('[data-t]').forEach(el => { const v = t(el.dataset.t); if (typeof v === 'string') el.textContent = v; });
    $('consentText').textContent = t('consent')(String(pick(CFG.organiser) || '').trim());
    $('lang').textContent = lang === 'ar' ? 'English' : 'العربية';
    const dateBox = $('eventDate');
    if (dateBox) {
      dateBox.textContent = '';
      for (const part of [].concat(pick(CFG.eventDate) || [])) {
        const sp = document.createElement('span'); sp.textContent = String(part); dateBox.appendChild(sp);
      }
      dateBox.hidden = !dateBox.childNodes.length;
    }
    if (IS_MOBILE) {
      $('open').textContent = t('openM');
      $('altTip').textContent = IS_ANDROID ? t('altAndroid') : t('altIOS');
    }
    renderCountries();
    if ($('done').classList.contains('show')) $('doneTitle').textContent = t('doneTitle')($('name').value.trim().split(' ')[0]);
    store.set('lc-lang', lang);
  }

  function msg(id, code) {
    const el = $(id);
    el.textContent = code ? (T[lang].err[code] || code) : '';
    el.className = 'msg err';
  }
  function info(id, text) { const el = $(id); el.textContent = text; el.className = 'msg ok'; }

  function updateSteps() {
    const n = LC.cleanName($('name').value).ok, p = LC.normalisePhone($('phone').value, $('cc').value).ok;
    $('n1').classList.toggle('done', n && p);
    $('n2').classList.toggle('done', LC.extractLinkedIn($('li').value).ok);
    $('n3').classList.toggle('done', $('consent').checked);
  }

  /** Reads a LinkedIn link out of any text and shows the result. */
  function applyLi(text, loud) {
    const r = LC.extractLinkedIn(text);
    const chip = $('chip');
    if (r.ok) {
      $('li').value = r.url;
      $('slug').textContent = r.slug;
      chip.classList.add('show');
      msg('m2', '');
      liErrShown = false;
    } else {
      chip.classList.remove('show');
      if (loud || liErrShown) { msg('m2', r.code); liErrShown = true; }
    }
    updateSteps(); saveDraft();
    return r.ok;
  }

  async function readClipboard(loud) {
    try {
      const txt = await navigator.clipboard.readText();
      if (applyLi(txt, loud)) { $('paste').classList.remove('pulse'); return true; }
      return false;
    } catch {
      if (loud) { const el = $('m2'); el.textContent = t('pasteBlocked'); el.className = 'msg err'; $('li').focus(); }
      return false;
    }
  }

  // When the visitor comes back from LinkedIn, read the clipboard if the browser already allows it,
  // otherwise draw attention to the Paste button.
  async function onReturn() {
    if (!awaitingReturn || document.visibilityState !== 'visible') return;
    awaitingReturn = false;
    if (LC.extractLinkedIn($('li').value).ok) return;
    let granted = false;
    try { granted = (await navigator.permissions.query({ name: 'clipboard-read' })).state === 'granted'; } catch {}
    if (granted && await readClipboard(false)) return;
    info('m2', t('returned'));
    const b = $('paste'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
  }

  function saveDraft() {
    store.set('lc-draft', { name: $('name').value, phone: $('phone').value, cc: $('cc').value, li: $('li').value });
  }

  function payload() {
    return {
      name: $('name').value, phone: $('phone').value, cc: $('cc').value,
      linkedin: $('li').value, consent: $('consent').checked, website: $('website').value,
      source: params.get('src') || params.get('ref') || '', lang
    };
  }

  async function send(body) {
    if (EP) {
      // text/plain avoids a CORS pre-flight, which Apps Script cannot answer
      const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
      return r.json();
    }
    const r = await fetch('api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    return r.json();
  }

  async function onSubmit(e) {
    e.preventDefault();
    ['m1', 'm2', 'm3'].forEach(id => msg(id, ''));
    const body = payload();
    const v = LC.validateSubmission(body, CFG.defaultCountry);
    if (!v.ok) {
      const where = { name: ['m1', 'name'], phone: ['m1', 'phone'], linkedin: ['m2', 'li'], consent: ['m3', 'consent'], website: ['m3', 'submit'] }[v.field];
      msg(where[0], v.code); $(where[1]).focus();
      if (v.field === 'linkedin') liErrShown = true;
      return;
    }
    const btn = $('submit');
    btn.disabled = true; btn.textContent = t('sending');
    try {
      if (!EP && (noBackend || location.protocol === 'file:')) throw new Error('setup');
      const res = await send(body);
      if (!res || !res.ok) {
        const code = res && res.code;
        const field = res && res.field;
        msg(field === 'linkedin' ? 'm2' : field === 'name' || field === 'phone' ? 'm1' : 'm3', T[lang].err[code] ? code : 'server');
        return;
      }
      $('steps').hidden = true;
      $('done').classList.add('show');
      $('doneTitle').textContent = t('doneTitle')(v.record.name.split(' ')[0]);
      $('doneLink').textContent = v.record.linkedin_url.replace('https://www.', '');
      store.del('lc-draft');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      msg('m3', err && err.message === 'setup' ? 'setup' : 'network');
    } finally {
      btn.disabled = false; btn.textContent = t('send');
    }
  }

  // Optional LinkedIn sign-in (only when served by server.js with LinkedIn keys set)
  async function initVerify() {
    if (EP) return;
    let cfg;
    try {
      const r = await fetch('api/config', { credentials: 'same-origin' });
      cfg = r.ok ? await r.json() : null;
    } catch { cfg = null; }
    if (!cfg || typeof cfg.oidc !== 'boolean') { noBackend = true; msg('m3', 'setup'); return; }
    try {
      if (!cfg.oidc) return;
      $('verify').classList.add('show');
      const me = await (await fetch('api/me', { credentials: 'same-origin' })).json();
      if (me && me.verified) {
        $('verifyBtn').hidden = true;
        $('badge').classList.add('show');
        $('badgeText').textContent = t('verified') + me.name + (me.email ? ` (${me.email})` : '');
        if (!$('name').value.trim()) $('name').value = me.name;
        updateSteps();
      }
    } catch {}
  }

  // ---------- boot ----------
  if (IS_MOBILE) {
    $('howMobile').hidden = false;
    $('howDesktop').hidden = true;
    $('altWrap').hidden = false;
    if (IS_ANDROID) $('alt').href = ANDROID_BROWSER;
    else $('alt').hidden = true;          // iOS has no reliable way to force the browser; the tip explains long-press
  }
  const draft = store.get('lc-draft') || {};
  renderCountries();
  $('name').value = params.get('n') || params.get('name') || draft.name || '';
  $('phone').value = params.get('p') || params.get('phone') || draft.phone || '';
  if (draft.cc && !params.get('cc')) $('cc').value = draft.cc;
  if (draft.li) applyLi(draft.li, false);
  applyLang();
  updateSteps();

  $('lang').addEventListener('click', () => { lang = lang === 'ar' ? 'en' : 'ar'; applyLang(); });
  $('open').addEventListener('click', () => { awaitingReturn = true; saveDraft(); });
  $('alt').addEventListener('click', () => { awaitingReturn = true; saveDraft(); });
  $('paste').addEventListener('click', () => readClipboard(true));
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);
  // Check as they type; complain only after a pause, so a message never moves the page under a tap
  let liTimer = 0;
  $('li').addEventListener('input', () => {
    applyLi($('li').value, false);
    clearTimeout(liTimer);
    const v = $('li').value.trim();
    if (v.length > 12) liTimer = setTimeout(() => applyLi($('li').value, true), 900);
  });
  // A paste anywhere on the page (outside other fields) is taken as the profile link
  document.addEventListener('paste', e => {
    const tgt = e.target;
    if (tgt && (tgt.id === 'name' || tgt.id === 'phone')) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (txt && LC.extractLinkedIn(txt).ok) { e.preventDefault(); applyLi(txt, true); }
  });
  ['name', 'phone', 'cc', 'consent'].forEach(id => $(id).addEventListener('input', () => { updateSteps(); saveDraft(); }));
  $('consent').addEventListener('change', updateSteps);
  $('form').addEventListener('submit', onSubmit);
  $('again').addEventListener('click', () => { $('done').classList.remove('show'); $('steps').hidden = false; });
  if (params.get('auth_error')) msg('m1', 'server');
  initVerify();
}

/* Eğitmenlik Çalışma uygulaması
 * Tüm veriler depodaki data/ klasöründe JSON ve Markdown dosyaları olarak durur.
 * Telefonda yapılan değişiklikler, cihazda saklanan GitHub anahtarı (token) ile
 * GitHub API üzerinden doğrudan depoya kaydedilir.
 */
'use strict';

// ---------- Ayarlar ----------
// Uygulamanın kodu açık depoda (egitmenlik), bütün veriler gizli depoda (egitmenlik-app).
// Veriler yalnızca telefonda kayıtlı GitHub anahtarıyla okunup yazılır.
const DEPO = { sahip: 'yurekliseda', ad: 'egitmenlik-app' };
const KOD_DEPO = 'egitmenlik';
const DAL = 'main';
const API = `https://api.github.com/repos/${DEPO.sahip}/${DEPO.ad}`;
const TOKEN_ANAHTARI = 'egitmenlik-token';
const HIZ_ANAHTARI = 'egitmenlik-hiz';
const SES_ANAHTARI = 'egitmenlik-ses';

const token = () => localStorage.getItem(TOKEN_ANAHTARI) || '';

// ---------- Yardımcılar ----------
const $ = (s, k = document) => k.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
function bugunISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function tarihYaz(iso, gunlu = false) {
  if (!iso) return '';
  const [y, a, g] = iso.split('-').map(Number);
  const s = `${g} ${AYLAR[a - 1]}`;
  return gunlu ? `${s} ${GUNLER[new Date(y, a - 1, g).getDay()]}` : s;
}
function gunFarki(iso) {
  const [y, a, g] = iso.split('-').map(Number);
  const hedef = new Date(y, a - 1, g);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  return Math.round((hedef - b) / 86400000);
}
function yuzde(d, t) { return t ? Math.round((d / t) * 100) : 0; }

let durumZamani;
function durumGoster(metin, hata = false, sure = 2800) {
  const el = $('#durum');
  el.textContent = metin;
  el.className = 'durum' + (hata ? ' hata' : '');
  el.hidden = false;
  clearTimeout(durumZamani);
  durumZamani = setTimeout(() => { el.hidden = true; }, hata ? 6000 : sure);
}

// ---------- UTF-8 <-> base64 ----------
function b64Yaz(metin) {
  const bytes = new TextEncoder().encode(metin);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64Oku(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// ---------- Depo erişimi ----------
const shaOnbellek = {};
/** Dosya yolunu API adresi için kodlar (#, ?, %, & gibi karakterler bozmasın). */
const yolKodla = (yol) => yol.split('/').map(encodeURIComponent).join('/');

async function ghIstek(yol, secenek = {}) {
  if (!token()) { const e = new Error('GitHub anahtarı girilmedi.'); e.anahtarYok = true; throw e; }
  const r = await fetch(API + yol, {
    cache: 'no-store', // iPhone eski (önbellekteki) sürümü vermesin; yoksa 409 hatası çıkar
    ...secenek,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(secenek.headers || {}),
    },
  });
  if (!r.ok) {
    let mesaj = `GitHub hatası (${r.status})`;
    if (r.status === 401) mesaj = 'Anahtar (token) geçersiz ya da süresi dolmuş. Ayarlar’dan yenisini gir.';
    if (r.status === 403) mesaj = 'Anahtarın bu depoya yazma izni yok. Token ayarında "Contents: Read and write" seçili mi?';
    if (r.status === 404) mesaj = 'Depo ya da dosya bulunamadı.';
    const e = new Error(mesaj); e.status = r.status; throw e;
  }
  return r.status === 204 ? null : r.json();
}

/** Gizli depodan metin dosyası okur (her zaman en güncel hali). */
async function dosyaOku(yol) {
  if (!token()) { const e = new Error('GitHub anahtarı girilmedi.'); e.anahtarYok = true; throw e; }
  const j = await ghIstek(`/contents/${yolKodla(yol)}?ref=${DAL}&t=${Date.now()}`);
  shaOnbellek[yol] = j.sha;
  if (!j.content && j.size > 0) return (await veriBlob(yol)).text(); // 1 MB'tan büyük dosya
  return b64Oku(j.content);
}

/** Gizli depodaki herhangi bir dosyayı (resim, PDF...) indirir. */
const blobOnbellek = {};
async function veriBlob(yol) {
  if (blobOnbellek[yol]) return blobOnbellek[yol];
  if (!token()) { const e = new Error('GitHub anahtarı girilmedi.'); e.anahtarYok = true; throw e; }
  const r = await fetch(`${API}/contents/${yolKodla(yol)}?ref=${DAL}`, {
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github.raw', Authorization: `Bearer ${token()}`, 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!r.ok) { const e = new Error(r.status === 404 ? 'Dosya bulunamadı.' : `Dosya açılamadı (${r.status})`); e.status = r.status; throw e; }
  const b = await r.blob();
  const tur = TURLER[(yol.split('.').pop() || '').toLowerCase()];
  return (blobOnbellek[yol] = tur ? new Blob([b], { type: tur }) : b);
}
const TURLER = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', heic: 'image/heic', gif: 'image/gif', webp: 'image/webp',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8' };

/** Sayfadaki <img data-veri="yol"> resimlerini gizli depodan yükler. */
const resimUrl = {};
function veriGorselleri(kok = document) {
  kok.querySelectorAll('img[data-veri]:not([src])').forEach(async (img) => {
    try {
      const yol = img.dataset.veri;
      if (!resimUrl[yol]) resimUrl[yol] = URL.createObjectURL(await veriBlob(yol)); // her yol için tek adres
      img.src = resimUrl[yol];
    }
    catch { img.alt = 'Resim yüklenemedi'; }
  });
}

/** Bir belgeyi uygulama içinde açar. */
async function belgeAc(yol, ad) {
  const kat = document.createElement('div');
  kat.className = 'katman';
  kat.innerHTML = `<div class="katman-ust"><b>${esc(ad || yol.split('/').pop())}</b><button class="btn ikincil" id="katman-kapat">Kapat ✕</button></div><div class="katman-ic"><p class="bos">Açılıyor…</p></div>`;
  document.body.appendChild(kat);
  let url = null;
  kat.querySelector('#katman-kapat').addEventListener('click', () => { kat.remove(); if (url) URL.revokeObjectURL(url); });
  const ic = kat.querySelector('.katman-ic');
  try {
    const blob = await veriBlob(yol);
    if (!kat.isConnected) return; // yüklenirken kapatıldı
    url = URL.createObjectURL(blob);
    const dosyaAdi = (ad ? slug(ad) + '.' + yol.split('.').pop() : yol.split('/').pop());
    const indir = `<a class="btn ikincil tam" href="${url}" download="${esc(dosyaAdi)}">⬇︎ Dosyayı aç / paylaş</a>`;
    if (blob.type.startsWith('image/')) ic.innerHTML = `<img src="${url}" style="width:100%;border-radius:8px">` + indir;
    else if (blob.type === 'application/pdf') ic.innerHTML = indir + `<iframe src="${url}" class="pdf-cerceve" title="PDF"></iframe>`;
    else if (blob.type.startsWith('text/')) ic.innerHTML = `<pre style="white-space:pre-wrap;font-size:14px">${esc(await blob.text())}</pre>` + indir;
    else ic.innerHTML = `<p class="kucuk">Bu dosya türü uygulamanın içinde gösterilemiyor. Aşağıdaki düğmeyle telefonda aç.</p>` + indir;
  } catch (e) { ic.innerHTML = `<p class="bos">${esc(e.message)}</p>`; }
}
async function jsonOku(yol) { return JSON.parse(await dosyaOku(yol)); }

async function dosyaYaz(yol, icerik, mesaj, b64 = false) {
  if (!token()) {
    durumGoster('Kaydetmek için önce Ayarlar’dan GitHub anahtarını gir.', true);
    sayfaAc('ayarlar');
    throw new Error('token yok');
  }
  const govde = (sha) => JSON.stringify({
    message: mesaj, branch: DAL,
    content: b64 ? icerik : b64Yaz(icerik),
    ...(sha ? { sha } : {}),
  });
  const shaAl = async () => {
    try { return (await ghIstek(`/contents/${yolKodla(yol)}?ref=${DAL}&t=${Date.now()}`)).sha; }
    catch (e) { if (e.status === 404) return undefined; throw e; }
  };
  let sha = shaOnbellek[yol] ?? await shaAl();
  try {
    const j = await ghIstek(`/contents/${yolKodla(yol)}`, { method: 'PUT', body: govde(sha) });
    shaOnbellek[yol] = j.content.sha;
  } catch (e) {
    if ((e.status !== 409 && e.status !== 422) || !b64) throw e; // JSON'da jsonGuncelle yeniden dener
    sha = await shaAl(); // yüklenen dosya: güncel sha ile bir kez daha dene
    const j = await ghIstek(`/contents/${yolKodla(yol)}`, { method: 'PUT', body: govde(sha) });
    shaOnbellek[yol] = j.content.sha;
  }
}
async function jsonYaz(yol, veri, mesaj) {
  await dosyaYaz(yol, JSON.stringify(veri, null, 2) + '\n', mesaj);
}

/** Bir JSON dosyasını en güncel haliyle okuyup değiştirir ve kaydeder.
 *  Arada dosya başka yerden değiştiyse (409) yeniden okuyup değişikliği tekrar uygular. */
async function jsonGuncelle(yol, degistir, mesaj) {
  for (let deneme = 1; ; deneme++) {
    try {
      const veri = await jsonOku(yol);
      const sonuc = degistir(veri) ?? veri;
      await jsonYaz(yol, sonuc, mesaj);
      durumGoster('Kaydedildi ✓');
      return sonuc;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && deneme < 3) { await new Promise((ok) => setTimeout(ok, 700 * deneme)); continue; }
      if (e.status === 409) e.message = 'Kaydedilemedi: dosya aynı anda değişti. Birkaç saniye sonra tekrar dene.';
      throw e;
    }
  }
}

// ---------- Veri ----------
const V = {};
async function veriYukle() {
  const [plan, gunluk, sinavlar, eksikler, tekrar, sesli, belgeler] = await Promise.all([
    jsonOku('data/plan.json'),
    jsonOku('data/gunluk.json'),
    jsonOku('data/sinavlar.json'),
    jsonOku('data/eksikler.json'),
    jsonOku('data/tekrar.json'),
    jsonOku('data/sesli/index.json'),
    jsonOku('data/belgeler.json').catch(() => []),
  ]);
  Object.assign(V, { plan, gunluk, sinavlar, eksikler, tekrar, sesli, belgeler });
}

function modulYuzde(m) {
  const k = m.konular || [];
  return k.length ? Math.round((k.filter((x) => x.tamam).length / k.length) * 100) : 0;
}
function genelYuzde() {
  const tum = V.plan.moduller.flatMap((m) => m.konular);
  return tum.length ? Math.round((tum.filter((k) => k.tamam).length / tum.length) * 100) : 0;
}
function sinavlarSirali() {
  return [...V.sinavlar].sort((a, b) => (a.tarih + a.id).localeCompare(b.tarih + b.id));
}

// ---------- Sayfalar ----------
const BASLIKLAR = { belgeler: 'Belgelerim', bugun: 'Bugün', moduller: 'Modüller', sinavlar: 'Sınavlar', eksikler: 'Eksik Konular', tekrar: 'Konu Tekrarı', dinle: 'Sesli Okuma', ayarlar: 'Ayarlar' };
let aktifSayfa = 'bugun';

function sayfaAc(ad, ek) {
  if (!V.plan && ad !== 'ayarlar') { durumGoster('Önce GitHub anahtarını gir.', true); ad = 'ayarlar'; }
  aktifSayfa = ad;
  $('#sayfa-basligi').textContent = BASLIKLAR[ad] || '';
  document.querySelectorAll('.altmenu button').forEach((b) => b.classList.toggle('aktif', b.dataset.sayfa === ad));
  if (location.hash.slice(1) !== ad) history.replaceState(null, '', '#' + ad);
  const ic = $('#icerik');
  try {
    ic.innerHTML = SAYFALAR[ad](ek);
    if (SONRA[ad]) SONRA[ad](ek);
    veriGorselleri(ic);
  } catch (e) {
    console.error(e);
    ic.innerHTML = `<p class="bos">Bu sayfa açılamadı: ${esc(e.message)}</p>`;
  }
  window.scrollTo(0, 0);
}

const SAYFALAR = {};
const SONRA = {};

// --- Bugün ---
SAYFALAR.bugun = () => {
  const bugun = bugunISO();
  const modul = V.plan.moduller.find((m) => m.baslangic <= bugun && bugun <= m.bitis)
    || V.plan.moduller.find((m) => modulYuzde(m) < 100);
  const sesli = V.sesli.find((s) => s.tarih === bugun);
  const deneme = sinavlarSirali().filter((s) => s.tur === 'deneme' && s.toplam);
  const son = deneme[deneme.length - 1];
  const acikEksik = V.eksikler.filter((e) => e.durum !== 'duzeldi').length;
  const kalan = gunFarki(V.plan.sinavTarihleri.teorik);
  const sonKayitlar = [...V.gunluk].sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 5);

  return `
    <p class="kucuk" style="margin:4px">${tarihYaz(bugun, true)} · Teorik sınava yaklaşık <b>${kalan}</b> gün</p>
    <div class="istatistik">
      <div class="kart"><b>%${genelYuzde()}</b><span>konu tamam</span></div>
      <div class="kart"><b>${son ? '%' + yuzde(son.dogru, son.toplam) : '–'}</b><span>son deneme</span></div>
      <div class="kart"><b>${acikEksik}</b><span>açık eksik</span></div>
    </div>
    ${modul ? `
    <h2>Bugünün modülü</h2>
    <div class="kart vurgu">
      <div class="satir"><h3>Modül ${modul.no}: ${esc(modul.ad)}</h3><span class="etiket">${esc(modul.derinlik)}</span></div>
      <div class="kucuk">${tarihYaz(modul.baslangic)} – ${tarihYaz(modul.bitis)}</div>
      <div class="ilerleme ${modulYuzde(modul) === 100 ? 'tamam' : ''}"><div style="width:${modulYuzde(modul)}%"></div></div>
      <div class="kucuk">%${modulYuzde(modul)} tamamlandı</div>
      <div class="tuslar"><button class="btn ikincil" data-git="moduller">Konuları işaretle</button></div>
    </div>` : ''}
    ${sesli ? `
    <h2>Bu sabahın dinlemesi</h2>
    <div class="kart">
      <h3>${esc(sesli.baslik)}</h3>
      <div class="tuslar"><button class="btn" data-dinle="${esc(sesli.tarih)}">🎧 Dinle</button></div>
    </div>` : ''}
    <h2>Son çalışmalar</h2>
    ${sonKayitlar.map(gunlukKart).join('') || '<p class="bos">Henüz kayıt yok.</p>'}
    <div class="kart">
      <form id="not-form">
        <label for="not-metin">Bugün ne çalıştın? (kısa not)</label>
        <textarea id="not-metin" placeholder="Örnek: 2T2 ilkyardımı okudum, CPR sırasını tekrar ettim."></textarea>
        <button class="btn tam" type="submit">Notu kaydet</button>
      </form>
    </div>
    <p class="kucuk" style="text-align:center"><button class="btn ikincil" data-git="gunluk">Tüm çalışma kaydını gör</button></p>
  `;
};
const TUR_ADI = { sabah: '🎧 Sabah dinleme', 'öğlen': '🕐 Öğlen hatırlatması', sohbet: '💬 Sohbet', ben: '✍️ Benim notum' };
function gunlukKart(g) {
  return `<div class="kart">
    <div class="satir"><span class="kucuk">${tarihYaz(g.tarih, true)}</span><span class="etiket">${TUR_ADI[g.tur] || esc(g.tur)}</span></div>
    <details><summary><b>${esc(g.konu)}</b></summary><p class="kucuk">${esc(g.not)}</p></details>
  </div>`;
}
SONRA.bugun = () => {
  $('#not-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const metin = $('#not-metin').value.trim();
    if (!metin) return;
    const btn = e.submitter; btn.disabled = true;
    try {
      const kayit = { tarih: bugunISO(), tur: 'ben', konu: metin.split(/[.\n]/)[0].slice(0, 90), not: metin };
      V.gunluk = await jsonGuncelle('data/gunluk.json', (d) => { d.push(kayit); }, `Çalışma notu: ${kayit.tarih}`);
      sayfaAc('bugun');
    } catch (err) { if (err.message !== 'token yok') durumGoster(err.message, true); btn.disabled = false; }
  });
};

SAYFALAR.gunluk = () => {
  const liste = [...V.gunluk].sort((a, b) => b.tarih.localeCompare(a.tarih));
  return `<p class="kucuk" style="margin:4px">Günlük hatırlatmaların ve kendi notlarının kaydı.</p>` + liste.map(gunlukKart).join('');
};
BASLIKLAR.gunluk = 'Çalışma Kaydı';

// --- Modüller ---
SAYFALAR.moduller = () => {
  const bugun = bugunISO();
  return `
    <div class="kart">
      <div class="satir"><b>Genel ilerleme</b><b>%${genelYuzde()}</b></div>
      <div class="ilerleme"><div style="width:${genelYuzde()}%"></div></div>
      <div class="kucuk">Konu tekrarları 31 Aralık'ta biter. Kutuya dokunarak konuyu tamamlandı işaretle.</div>
    </div>
    ${V.plan.moduller.map((m, i) => {
      const y = modulYuzde(m);
      const simdi = m.baslangic <= bugun && bugun <= m.bitis;
      const etiket = y === 100 ? '<span class="etiket iyi">Tamamlandı</span>'
        : y > 0 ? '<span class="etiket uyari">Devam ediyor</span>'
        : simdi ? '<span class="etiket uyari">Bugün</span>' : '<span class="etiket">Bekliyor</span>';
      return `<div class="kart ${simdi ? 'vurgu' : ''}">
        <details ${simdi || (y > 0 && y < 100) ? 'open' : ''}>
          <summary>
            <div class="satir"><h3>${m.no}. ${esc(m.ad)}</h3></div>
            <div class="satir kucuk"><span>${tarihYaz(m.baslangic)}${m.bitis !== m.baslangic ? ' – ' + tarihYaz(m.bitis) : ''} · ${esc(m.derinlik)}</span>${etiket}</div>
            <div class="ilerleme ${y === 100 ? 'tamam' : ''}"><div style="width:${y}%"></div></div>
          </summary>
          ${m.konular.map((k, j) => `
            <div class="konu">
              <input type="checkbox" id="k-${i}-${j}" data-m="${i}" data-k="${j}" ${k.tamam ? 'checked' : ''}>
              <label for="k-${i}-${j}">${esc(k.ad)}</label>
            </div>`).join('')}
          <div class="tuslar">
            ${m.sayfa ? `<button class="btn" data-git="modul" data-arg="${m.no}">📖 Modül sayfası</button>` : ''}
            ${m.dokuman ? `<a class="btn ikincil" href="${esc(m.dokuman)}" target="_blank" rel="noopener">📄 Claude dokümanı</a>` : ''}
          </div>
        </details>
      </div>`;
    }).join('')}`;
};
SONRA.moduller = () => {
  document.querySelectorAll('.konu input').forEach((cb) => cb.addEventListener('change', async () => {
    const mi = +cb.dataset.m, ki = +cb.dataset.k, deger = cb.checked;
    const m = V.plan.moduller[mi];
    cb.disabled = true;
    try {
      V.plan = await jsonGuncelle('data/plan.json', (p) => {
        const hedef = p.moduller.find((x) => x.no === m.no);
        hedef.konular[ki].tamam = deger;
        p.guncelleme = bugunISO();
      }, `${m.konular[ki].ad}: ${deger ? 'tamamlandı' : 'tamamlanmadı'}`);
      sayfaAc('moduller');
    } catch (e) {
      cb.checked = !deger; cb.disabled = false;
      if (e.message !== 'token yok') durumGoster(e.message, true);
    }
  }));
};

// --- Sınavlar ---
function grafikSVG(liste) {
  if (liste.length === 0) return '<p class="bos">Henüz deneme sınavı yok.</p>';
  const G = 340, Y = 190, sol = 34, sag = 16, ust = 18, alt = 30;
  const iw = G - sol - sag, ih = Y - ust - alt;
  const x = (i) => sol + (liste.length === 1 ? iw / 2 : (i * iw) / (liste.length - 1));
  const y = (v) => ust + ih - (v / 100) * ih;
  const izgara = [0, 25, 50, 75, 100].map((v) =>
    `<line class="izgara" x1="${sol}" x2="${G - sag}" y1="${y(v)}" y2="${y(v)}"/><text class="eksen" x="${sol - 6}" y="${y(v) + 4}" text-anchor="end">%${v}</text>`).join('');
  const pts = liste.map((s, i) => [x(i), y(yuzde(s.dogru, s.toplam))]);
  const yol = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const etiketler = liste.map((s, i) =>
    `<text class="eksen" x="${x(i)}" y="${Y - 10}" text-anchor="middle">${esc(s.ad.replace(/^Sınav-/, 'S'))}</text>`).join('');
  const noktalar = liste.map((s, i) =>
    `<circle class="nokta" cx="${pts[i][0]}" cy="${pts[i][1]}" r="5"/>`).join('');
  const hedefler = liste.map((s, i) =>
    `<rect class="hedef" data-i="${i}" x="${pts[i][0] - 20}" y="${ust}" width="40" height="${ih + 8}"><title>${esc(s.ad)}: %${yuzde(s.dogru, s.toplam)}</title></rect>`).join('');
  const sonI = liste.length - 1;
  const sonEtiket = `<text class="deger" id="grafik-deger" x="${pts[sonI][0]}" y="${pts[sonI][1] - 10}" text-anchor="middle">%${yuzde(liste[sonI].dogru, liste[sonI].toplam)}</text>`;
  return `<svg viewBox="0 0 ${G} ${Y}" role="img" aria-label="Deneme sınavı puanları">${izgara}<path class="cizgi" d="${yol}"/>${etiketler}${noktalar}${sonEtiket}${hedefler}</svg>`;
}
SAYFALAR.sinavlar = () => {
  const sirali = sinavlarSirali();
  const deneme = sirali.filter((s) => s.tur === 'deneme' && s.toplam);
  return `
    <div class="kart grafik">
      <h3>Deneme sınavlarında gelişim</h3>
      <div class="kucuk">Doğru yüzdesi. Bir noktaya dokununca değeri görürsün.</div>
      ${grafikSVG(deneme)}
    </div>
    <div class="tuslar">
      <button class="btn" style="flex:1" data-git="coz">✍️ Sınav çöz</button>
      <button class="btn ikincil" style="flex:1" data-git="deko">📋 Deko tablosu</button>
    </div>
    <div class="tuslar"><button class="btn ikincil tam" data-git="sinav-ekle">＋ Puan / sınav dosyası ekle</button></div>
    <h2>Tüm sınavlar (yeniden eskiye)</h2>
    ${[...sirali].reverse().map((s) => {
      const puanli = s.toplam && s.dogru != null;
      const p = yuzde(s.dogru, s.toplam);
      const renk = !puanli ? '' : p >= 75 ? 'iyi' : p >= 60 ? 'uyari' : 'kotu';
      return `<div class="kart">
        <details>
          <summary>
            <div class="satir"><h3>${esc(s.ad)}</h3><span class="etiket ${renk}">${puanli ? `${s.dogru}/${s.toplam} · %${p}` : 'Puan yok'}</span></div>
            <div class="kucuk">${tarihYaz(s.tarih)} · ${s.tur === 'tekrar' ? 'Tekrar testi' : 'Deneme sınavı'}</div>
          </summary>
          ${s.yanlislar ? `<p><b>Yanlışlar:</b> ${esc(s.yanlislar)}</p>` : ''}
          ${s.not ? `<p class="kucuk">${esc(s.not)}</p>` : ''}
          <div class="tuslar">
            ${s.dosya ? `<button class="btn ikincil" data-belge="${esc(s.dosya)}" data-ad="${esc(s.ad)}">📄 Sınav dosyası</button>` : ''}
            ${s.cevapAnahtari ? `<button class="btn ikincil" data-anahtar="${esc(s.cevapAnahtari)}">🔑 Cevap anahtarı</button>` : ''}
          </div>
          <div class="anahtar-alani"></div>
          <details class="duzenle"><summary class="kucuk">✎ Puanı / yanlışları düzenle</summary>
            <form class="sinav-duzenle" data-id="${esc(s.id)}">
              <div class="iki">
                <div><label>Doğru</label><input type="number" name="dogru" inputmode="numeric" value="${s.dogru ?? ''}"></div>
                <div><label>Soru sayısı</label><input type="number" name="toplam" inputmode="numeric" value="${s.toplam ?? ''}"></div>
              </div>
              <label>Yanlışlar</label><textarea name="yanlislar">${esc(s.yanlislar)}</textarea>
              <label>Not</label><input type="text" name="not" value="${esc(s.not)}">
              <button class="btn tam" type="submit">Kaydet</button>
            </form>
          </details>
        </details>
      </div>`;
    }).join('')}`;
};
SONRA.sinavlar = () => {
  const deneme = sinavlarSirali().filter((s) => s.tur === 'deneme' && s.toplam);
  document.querySelectorAll('.grafik .hedef').forEach((r) => r.addEventListener('click', () => {
    const i = +r.dataset.i, s = deneme[i];
    const c = document.querySelectorAll('.grafik .nokta')[i];
    const t = $('#grafik-deger');
    t.setAttribute('x', c.getAttribute('cx'));
    t.setAttribute('y', +c.getAttribute('cy') - 10);
    t.textContent = `${s.ad}: %${yuzde(s.dogru, s.toplam)}`;
  }));
  document.querySelectorAll('.sinav-duzenle').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true;
    const sayi = (v) => (v === '' ? null : +v);
    const yeni = { dogru: sayi(f.dogru.value), toplam: sayi(f.toplam.value), yanlislar: f.yanlislar.value.trim(), not: f.not.value.trim() };
    try {
      V.sinavlar = await jsonGuncelle('data/sinavlar.json', (d) => {
        const hedef = d.find((x) => x.id === f.dataset.id);
        if (!hedef) throw new Error('Bu sınav kaydı artık yok. Sayfayı yenile.');
        Object.assign(hedef, yeni);
      }, `Sınav güncellendi: ${f.dataset.id}`);
      sayfaAc('sinavlar');
    } catch (err) { btn.disabled = false; if (err.message !== 'token yok') durumGoster(err.message, true); }
  }));
  document.querySelectorAll('[data-anahtar]').forEach((b) => b.addEventListener('click', async () => {
    const alan = b.closest('details').querySelector('.anahtar-alani');
    try {
      const metin = await dosyaOku(b.dataset.anahtar);
      alan.innerHTML = `<pre style="white-space:pre-wrap;font-size:14px">${esc(metin)}</pre>`;
    } catch (e) { alan.innerHTML = `<p class="kucuk">${esc(e.message)}</p>`; }
  }));
};

SAYFALAR['sinav-ekle'] = () => `
  <div class="kart">
    <form id="sinav-form">
      <label for="s-ad">Sınavın adı</label>
      <input type="text" id="s-ad" required placeholder="Örnek: Sınav-5">
      <div class="iki">
        <div><label for="s-tarih">Tarih</label><input type="date" id="s-tarih" value="${bugunISO()}" required></div>
        <div><label for="s-tur">Tür</label>
          <select id="s-tur"><option value="deneme">Deneme sınavı</option><option value="tekrar">Tekrar testi</option></select></div>
      </div>
      <div class="iki">
        <div><label for="s-dogru">Doğru sayısı</label><input type="number" id="s-dogru" min="0" inputmode="numeric" placeholder="boş bırakabilirsin"></div>
        <div><label for="s-toplam">Soru sayısı</label><input type="number" id="s-toplam" min="1" inputmode="numeric" placeholder="50"></div>
      </div>
      <label for="s-yanlis">Yanlış yaptığın sorular (numara ve konu)</label>
      <textarea id="s-yanlis" placeholder="Örnek: 3 ilkokul, 22 kerteriz, 43 Henry"></textarea>
      <label for="s-not">Not</label>
      <input type="text" id="s-not" placeholder="İsteğe bağlı">
      <label for="s-dosya">Sınav dosyası (PDF ya da fotoğraf, isteğe bağlı)</label>
      <input type="file" id="s-dosya" accept="application/pdf,image/*">
      <p class="kucuk">Puanı henüz yoksa sadece dosyayı yükleyebilirsin; puanı sonra Claude ile ya da buradan eklersin. Dosya gizli depona yüklenir; yalnızca sen görebilirsin.</p>
      <button class="btn tam" type="submit">Kaydet</button>
      <button class="btn ikincil tam" type="button" data-git="sinavlar">Vazgeç</button>
    </form>
  </div>`;
BASLIKLAR['sinav-ekle'] = 'Sınav Ekle';
function dosyaB64(dosya) {
  return new Promise((ok, hata) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => hata(new Error('Dosya okunamadı'));
    r.readAsDataURL(dosya);
  });
}
function slug(s) {
  const tr = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  return s.replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => tr[c]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sinav';
}
SONRA['sinav-ekle'] = () => {
  $('#sinav-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true; btn.textContent = 'Kaydediliyor…';
    try {
      const ad = $('#s-ad').value.trim();
      const id = slug(ad) + '-' + Date.now().toString(36);
      let dosyaYolu = '';
      const dosya = $('#s-dosya').files[0];
      if (dosya) {
        if (dosya.size > 20 * 1024 * 1024) throw new Error('Dosya 20 MB’tan büyük. Daha küçük bir dosya seç.');
        const uzanti = (dosya.name.split('.').pop() || 'pdf').toLowerCase();
        dosyaYolu = `sinavlar/${slug(ad)}-${bugunISO()}.${uzanti}`;
        btn.textContent = 'Dosya yükleniyor…';
        await dosyaYaz(dosyaYolu, await dosyaB64(dosya), `Sınav dosyası: ${ad}`, true);
      }
      const dogru = $('#s-dogru').value === '' ? null : +$('#s-dogru').value;
      const toplam = $('#s-toplam').value === '' ? null : +$('#s-toplam').value;
      const kayit = {
        id, ad, tur: $('#s-tur').value, tarih: $('#s-tarih').value,
        dogru, toplam, yanlislar: $('#s-yanlis').value.trim(), not: $('#s-not').value.trim(),
        dosya: dosyaYolu, cevapAnahtari: '',
      };
      btn.textContent = 'Kaydediliyor…';
      V.sinavlar = await jsonGuncelle('data/sinavlar.json', (d) => { d.push(kayit); }, `Sınav eklendi: ${ad}`);
      sayfaAc('sinavlar');
    } catch (err) {
      if (err.message !== 'token yok') durumGoster(err.message, true);
      btn.disabled = false; btn.textContent = 'Kaydet';
    }
  });
};

// --- Belgeler ---
const BELGE_TURLERI = ['Ders notu', 'Kitap', 'Sınav', 'Slayt', 'Mevzuat', 'Diğer'];
function boyutYaz(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function belgeSimge(yol) { return /\.(png|jpe?g|heic|gif|webp)$/i.test(yol) ? '🖼️' : /\.pdf$/i.test(yol) ? '📄' : '📎'; }
SAYFALAR.belgeler = () => {
  const liste = [
    ...V.belgeler.map((b, i) => ({ ...b, i })),
    ...V.sinavlar.filter((s) => s.dosya && !V.belgeler.some((b) => b.dosya === s.dosya))
      .map((s) => ({ ad: s.ad, dosya: s.dosya, tur: 'Sınav', tarih: s.tarih })),
  ];
  const gruplar = BELGE_TURLERI.map((t) => [t, liste.filter((b) => (b.tur || 'Diğer') === t).sort((a, b) => b.tarih.localeCompare(a.tarih))])
    .filter(([, l]) => l.length);
  return `
    <div class="kart">
      <form id="belge-form">
        <label for="b-dosya">Belge seç (PDF, fotoğraf, Word…)</label>
        <input type="file" id="b-dosya" required>
        <label for="b-ad">Adı</label>
        <input type="text" id="b-ad" placeholder="Boş bırakırsan dosya adı kullanılır">
        <label for="b-tur">Tür</label>
        <select id="b-tur">${BELGE_TURLERI.map((t) => `<option>${t}</option>`).join('')}</select>
        <button class="btn tam" type="submit">⬆︎ Yükle</button>
      </form>
      <p class="kucuk">Belge doğrudan GitHub’daki gizli depona yüklenir, Claude kullanılmaz. Belgeleri yalnızca sen (ve Claude) görebilirsin.</p>
    </div>
    ${gruplar.map(([t, l]) => `<h2>${esc(t)}</h2>` + l.map((b) => `<div class="kart">
      <div class="satir">
        <button class="belge-satir" data-belge="${esc(b.dosya)}" data-ad="${esc(b.ad)}"><b>${belgeSimge(b.dosya)} ${esc(b.ad)}</b>
          <div class="kucuk">${tarihYaz(b.tarih)}${b.boyut ? ' · ' + boyutYaz(b.boyut) : ''}</div></button>
        ${b.i !== undefined ? `<button class="icon-btn" data-belge-sil="${b.i}" aria-label="Sil">🗑</button>` : ''}
      </div>
    </div>`).join('')).join('') || '<p class="bos">Henüz belge yok. Yukarıdan ilk belgeni yükle.</p>'}`;
};
SONRA.belgeler = () => {
  $('#belge-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    const dosya = $('#b-dosya').files[0];
    if (!dosya) return;
    if (dosya.size > 25 * 1024 * 1024) { durumGoster('Dosya 25 MB’tan büyük. Daha küçük bir dosya seç.', true); return; }
    btn.disabled = true; btn.textContent = 'Yükleniyor…';
    try {
      const nokta = dosya.name.lastIndexOf('.');
      const uzanti = nokta > 0 ? dosya.name.slice(nokta + 1).toLowerCase() : 'bin';
      const ad = $('#b-ad').value.trim() || (nokta > 0 ? dosya.name.slice(0, nokta) : dosya.name);
      const yol = `belgeler/${slug(ad)}-${Date.now().toString(36)}.${uzanti}`;
      await dosyaYaz(yol, await dosyaB64(dosya), `Belge yüklendi: ${ad}`, true);
      const kayit = { ad, dosya: yol, tur: $('#b-tur').value, tarih: bugunISO(), boyut: dosya.size };
      V.belgeler = await jsonGuncelle('data/belgeler.json', (d) => { d.push(kayit); }, `Belge listesi: ${ad}`);
      sayfaAc('belgeler');
    } catch (err) {
      if (err.message !== 'token yok') durumGoster(err.message, true);
      btn.disabled = false; btn.textContent = '⬆︎ Yükle';
    }
  });
  document.querySelectorAll('[data-belge-sil]').forEach((b) => b.addEventListener('click', async () => {
    const belge = V.belgeler[+b.dataset.belgeSil];
    if (!confirm(`"${belge.ad}" silinsin mi?`)) return;
    b.disabled = true;
    try {
      const sha = (await ghIstek(`/contents/${yolKodla(belge.dosya)}?ref=${DAL}&t=${Date.now()}`)).sha;
      await ghIstek(`/contents/${yolKodla(belge.dosya)}`, { method: 'DELETE', body: JSON.stringify({ message: `Belge silindi: ${belge.ad}`, sha, branch: DAL }) });
    } catch (err) { if (err.status !== 404) { b.disabled = false; durumGoster(err.message, true); return; } }
    try {
      V.belgeler = await jsonGuncelle('data/belgeler.json', (d) => d.filter((x) => x.dosya !== belge.dosya), `Belge listesinden çıkarıldı: ${belge.ad}`);
      sayfaAc('belgeler');
    } catch (err) { b.disabled = false; durumGoster(err.message, true); }
  }));
};

// --- Eksikler ---
SAYFALAR.eksikler = () => {
  const acik = V.eksikler.map((e, i) => ({ ...e, i })).filter((e) => e.durum !== 'duzeldi').sort((a, b) => b.kacKez - a.kacKez);
  const duzelen = V.eksikler.map((e, i) => ({ ...e, i })).filter((e) => e.durum === 'duzeldi');
  const kart = (e) => `<div class="kart">
    <div class="satir"><h3>${esc(e.konu)}</h3>${e.kacKez ? `<span class="etiket ${e.durum === 'duzeldi' ? 'iyi' : 'kotu'}">${e.kacKez} kez</span>` : ''}</div>
    <div class="kucuk">${esc(e.modul)}</div>
    ${e.not ? `<p style="margin:6px 0 0">${esc(e.not)}</p>` : ''}
    <div class="tuslar">
      <button class="btn ikincil" data-eksik="${e.i}" data-durum="${e.durum === 'duzeldi' ? 'eksik' : 'duzeldi'}">${e.durum === 'duzeldi' ? '↩︎ Yine eksik' : '✓ Düzeldi'}</button>
      ${e.durum !== 'duzeldi' ? `<button class="btn ikincil" data-artir="${e.i}">＋1 yine yanlış</button>` : ''}
    </div>
  </div>`;
  return `
    <p class="kucuk" style="margin:4px">Sınavlarda ve testlerde tekrar eden yanlışlar. En çok kaçanlar üstte.</p>
    ${acik.map(kart).join('') || '<p class="bos">Açık eksik yok 🎉</p>'}
    <div class="kart">
      <form id="eksik-form">
        <label for="e-konu">Yeni eksik konu</label>
        <input type="text" id="e-konu" required placeholder="Örnek: Beaufort ölçeği">
        <label for="e-modul">Modül / kaynak</label>
        <input type="text" id="e-modul" placeholder="Örnek: 3T1">
        <label for="e-not">Doğrusu / not</label>
        <input type="text" id="e-not">
        <button class="btn tam" type="submit">Ekle</button>
      </form>
    </div>
    ${duzelen.length ? `<h2>Düzelenler</h2>${duzelen.map(kart).join('')}` : ''}`;
};
SONRA.eksikler = () => {
  const kaydet = async (btn, degistir, mesaj) => {
    btn.disabled = true;
    try { V.eksikler = await jsonGuncelle('data/eksikler.json', degistir, mesaj); sayfaAc('eksikler'); }
    catch (e) { btn.disabled = false; if (e.message !== 'token yok') durumGoster(e.message, true); }
  };
  // Not: güncel dosyada aynı konuyu adına göre bul (sıra başka yerden değişmiş olabilir)
  const bul = (d, i) => {
    const x = V.eksikler[i] && d.find((y) => y.konu === V.eksikler[i].konu);
    if (!x) throw new Error('Bu eksik konu değişmiş ya da silinmiş. Sayfayı yenile.');
    return x;
  };
  document.querySelectorAll('[data-eksik]').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.eksik, durum = b.dataset.durum;
    kaydet(b, (d) => { bul(d, i).durum = durum; }, `Eksik konu ${durum === 'duzeldi' ? 'düzeldi' : 'yeniden açıldı'}: ${V.eksikler[i].konu}`);
  }));
  document.querySelectorAll('[data-artir]').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.artir;
    kaydet(b, (d) => { const x = bul(d, i); x.kacKez = (x.kacKez || 0) + 1; }, `Yine yanlış: ${V.eksikler[i].konu}`);
  }));
  $('#eksik-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const yeni = { konu: $('#e-konu').value.trim(), modul: $('#e-modul').value.trim(), kacKez: 1, durum: 'eksik', not: $('#e-not').value.trim() };
    kaydet(e.submitter, (d) => { d.push(yeni); }, `Yeni eksik konu: ${yeni.konu}`);
  });
};

// --- Tekrar ---
SAYFALAR.tekrar = () => `
  <p class="kucuk" style="margin:4px">Konu tekrarı kartları. Bir kartı açıp okuyabilir, dinleyebilir ve "Tekrar ettim" diye işaretleyebilirsin.</p>
  ${V.tekrar.map((t, i) => {
    const son = (t.sonTekrar || []).slice(-1)[0];
    return `<div class="kart">
      <details>
        <summary>
          <h3>${esc(t.baslik)}</h3>
          <div class="kucuk">${esc(t.modul)} · ${son ? 'Son tekrar: ' + tarihYaz(son) + ` (${t.sonTekrar.length} kez)` : 'Henüz tekrar edilmedi'}</div>
        </summary>
        <ul class="maddeler">${t.maddeler.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
        <div class="tuslar">
          <button class="btn ikincil" data-tekrar-dinle="${i}">🎧 Dinle</button>
          <button class="btn" data-tekrar-ettim="${i}">✓ Tekrar ettim</button>
        </div>
      </details>
    </div>`;
  }).join('')}`;
SONRA.tekrar = () => {
  document.querySelectorAll('[data-tekrar-dinle]').forEach((b) => b.addEventListener('click', () => {
    const t = V.tekrar[+b.dataset.tekrarDinle];
    okumaBaslat(t.baslik, [t.baslik + '.', ...t.maddeler]);
  }));
  document.querySelectorAll('[data-tekrar-ettim]').forEach((b) => b.addEventListener('click', async () => {
    const t = V.tekrar[+b.dataset.tekrarEttim];
    b.disabled = true;
    try {
      V.tekrar = await jsonGuncelle('data/tekrar.json', (d) => {
        const x = d.find((y) => y.id === t.id);
        if (!x) throw new Error('Bu tekrar kartı artık yok. Sayfayı yenile.');
        x.sonTekrar = [...(x.sonTekrar || []), bugunISO()];
      }, `Tekrar edildi: ${t.baslik}`);
      sayfaAc('tekrar');
    } catch (e) { b.disabled = false; if (e.message !== 'token yok') durumGoster(e.message, true); }
  }));
};

// --- Dinle ---
SAYFALAR.dinle = (tarih) => {
  if (tarih) return `<div class="kart"><button class="btn ikincil" data-git="dinle">‹ Tüm metinler</button></div><div id="okuma-alani" class="kart okuma"><p class="bos">Metin yükleniyor…</p></div>`;
  return `
    <div class="kart">
      <b>Nasıl kullanılır?</b>
      <p class="kucuk" style="margin:4px 0 0">Bir metni seç, "Dinle"ye bas. Telefon Türkçe sesle okur. Okurken ekran açık kalır; ekran kilitlenirse iPhone okumayı durdurur. Daha doğal bir ses için iPhone Ayarlar › Erişilebilirlik › Seslendirilen İçerik › Sesler › Türkçe bölümünden "Gelişmiş" bir ses indirebilirsin.</p>
    </div>
    ${V.sesli.map((s) => `<div class="kart">
      <div class="kucuk">${tarihYaz(s.tarih, true)}</div>
      <h3>${esc(s.baslik.replace(/^\d+ \S+ \S+ — /, ''))}</h3>
      <div class="tuslar">
        <button class="btn" data-dinle="${esc(s.tarih)}">🎧 Dinle</button>
        <button class="btn ikincil" data-oku="${esc(s.tarih)}">📖 Metni aç</button>
      </div>
    </div>`).join('') || '<p class="bos">Henüz metin yok.</p>'}`;
};
function mdTemizle(md) {
  return md.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^[-*]\s+/gm, '').replace(/`/g, '');
}
async function sesliMetin(tarih) {
  const s = V.sesli.find((x) => x.tarih === tarih);
  const md = await dosyaOku(s.dosya);
  return { s, paragraflar: mdTemizle(md).split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean) };
}
SONRA.dinle = async (tarih) => {
  if (!tarih) return;
  try {
    const { s, paragraflar } = await sesliMetin(tarih);
    $('#okuma-alani').innerHTML = `<button class="btn tam" id="buradan-dinle" style="margin:0 0 14px">🎧 Baştan dinle</button>`
      + `<p class="kucuk">İpucu: Bir paragrafa dokunursan okuma oradan başlar.</p>`
      + paragraflar.map((p, i) => `<p data-p="${i}">${esc(p)}</p>`).join('');
    $('#buradan-dinle').addEventListener('click', () => okumaBaslat(s.baslik, paragraflar, 0, true));
    document.querySelectorAll('#okuma-alani p').forEach((p) => p.addEventListener('click', () => {
      okumaBaslat(s.baslik, paragraflar, +p.dataset.p, true);
    }));
    if (OKU.baslik === s.baslik) okumaVurgula();
  } catch (e) { $('#okuma-alani').innerHTML = `<p class="bos">${esc(e.message)}</p>`; }
};

// ---------- Sesli okuma motoru ----------
const OKU = { baslik: '', paragraflar: [], parcalar: [], i: 0, caliyor: false, hiz: +(localStorage.getItem(HIZ_ANAHTARI) || 1), kilit: null, sayfada: false };
const HIZLAR = [0.8, 0.9, 1, 1.1, 1.2, 1.35];

function sesSec() {
  const sesler = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('tr'));
  const kayitli = localStorage.getItem(SES_ANAHTARI);
  return sesler.find((v) => v.name === kayitli)
    || sesler.find((v) => /enhanced|premium|gelişmiş/i.test(v.name))
    || sesler[0] || null;
}
/** Uzun paragrafları cümle sınırlarından bölüyor (iOS uzun metinlerde takılabiliyor). */
function parcala(paragraflar) {
  const out = [];
  paragraflar.forEach((p, pi) => {
    const cumleler = p.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) || [p];
    let buf = '';
    for (const c of cumleler) {
      if ((buf + c).length > 220 && buf) { out.push({ pi, t: buf.trim() }); buf = ''; }
      buf += c;
    }
    if (buf.trim()) out.push({ pi, t: buf.trim() });
  });
  return out;
}
async function ekranAcikTut(ac) {
  try {
    if (ac && 'wakeLock' in navigator && !OKU.kilit) OKU.kilit = await navigator.wakeLock.request('screen');
    if (!ac && OKU.kilit) { await OKU.kilit.release(); OKU.kilit = null; }
  } catch { /* desteklenmiyor */ }
}
function okumaBaslat(baslik, paragraflar, baslangicP = 0, sayfada = false) {
  if (!('speechSynthesis' in window)) { durumGoster('Bu tarayıcı sesli okumayı desteklemiyor.', true); return; }
  speechSynthesis.cancel();
  OKU.baslik = baslik; OKU.paragraflar = paragraflar; OKU.parcalar = parcala(paragraflar);
  OKU.i = Math.max(0, OKU.parcalar.findIndex((x) => x.pi === baslangicP));
  OKU.sayfada = sayfada;
  $('#oynatici').hidden = false; document.body.classList.add('okuyor');
  $('#oynatici-baslik').textContent = baslik;
  $('#o-hiz').textContent = OKU.hiz + '×';
  oynat();
}
function oynat() {
  OKU.caliyor = true; $('#o-oynat').textContent = '⏸';
  ekranAcikTut(true);
  konus();
}
function konus() {
  if (!OKU.caliyor) return;
  if (OKU.i >= OKU.parcalar.length) { durdur(); OKU.i = 0; durumGoster('Okuma bitti ✓'); return; }
  const parca = OKU.parcalar[OKU.i];
  const u = new SpeechSynthesisUtterance(parca.t);
  u.lang = 'tr-TR';
  const ses = sesSec(); if (ses) u.voice = ses;
  u.rate = OKU.hiz;
  const benim = OKU.i;
  u.onend = () => { if (OKU.caliyor && OKU.i === benim) { OKU.i++; konus(); } };
  u.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled') return;
    durdur(); durumGoster('Sesli okuma durdu. ▶︎ ile tekrar başlat.', true);
  };
  speechSynthesis.speak(u);
  okumaVurgula();
}
function durdur() {
  OKU.caliyor = false; $('#o-oynat').textContent = '▶︎';
  speechSynthesis.cancel();
  ekranAcikTut(false);
}
function okumaVurgula() {
  const p = OKU.parcalar[OKU.i]; if (!p) return;
  $('#oynatici-bar').style.width = Math.round((OKU.i / OKU.parcalar.length) * 100) + '%';
  document.querySelectorAll('#okuma-alani p').forEach((el) => el.classList.toggle('simdi', +el.dataset.p === p.pi));
  const el = document.querySelector(`#okuma-alani p[data-p="${p.pi}"]`);
  if (el && OKU.caliyor) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function paragrafAtla(yon) {
  const simdiP = OKU.parcalar[OKU.i]?.pi ?? 0;
  const hedefP = Math.min(Math.max(simdiP + yon, 0), OKU.paragraflar.length - 1);
  OKU.i = OKU.parcalar.findIndex((x) => x.pi === hedefP);
  speechSynthesis.cancel();
  if (OKU.caliyor) setTimeout(konus, 60); else okumaVurgula();
}
$('#o-oynat').addEventListener('click', () => (OKU.caliyor ? durdur() : oynat()));
$('#o-geri').addEventListener('click', () => paragrafAtla(-1));
$('#o-ileri').addEventListener('click', () => paragrafAtla(1));
$('#o-hiz').addEventListener('click', () => {
  OKU.hiz = HIZLAR[(HIZLAR.indexOf(OKU.hiz) + 1) % HIZLAR.length] || 1;
  localStorage.setItem(HIZ_ANAHTARI, OKU.hiz);
  $('#o-hiz').textContent = OKU.hiz + '×';
  if (OKU.caliyor) { speechSynthesis.cancel(); setTimeout(konus, 60); }
});
$('#o-kapat').addEventListener('click', () => {
  durdur(); $('#oynatici').hidden = true; document.body.classList.remove('okuyor');
  document.querySelectorAll('#okuma-alani p.simdi').forEach((el) => el.classList.remove('simdi'));
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && OKU.caliyor && OKU.kilit === null) ekranAcikTut(true);
});
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { if (aktifSayfa === 'ayarlar') sayfaAc('ayarlar'); };

// --- Ayarlar ---
SAYFALAR.ayarlar = () => {
  const sesler = ('speechSynthesis' in window) ? speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('tr')) : [];
  const kayitli = localStorage.getItem(SES_ANAHTARI) || '';
  return `
    <div class="kart">
      <h3>GitHub anahtarı (token)</h3>
      <p class="kucuk">Telefondan yaptığın değişikliklerin (konu işaretleme, sınav ekleme vb.) depoya kaydedilmesi için gerekir. Anahtar yalnızca bu telefonda saklanır. Nasıl alınacağı <a href="https://github.com/${DEPO.sahip}/${KOD_DEPO}/blob/main/KURULUM.md" target="_blank" rel="noopener">Kurulum rehberinde</a> adım adım anlatılıyor.</p>
      <p>Durum: <b id="token-durum">${token() ? 'Kayıtlı ✓' : 'Girilmedi'}</b></p>
      <form id="token-form">
        <label for="token-gir">Anahtarı buraya yapıştır</label>
        <input type="password" id="token-gir" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…">
        <button class="btn tam" type="submit">Kaydet ve dene</button>
      </form>
      ${token() ? '<button class="btn ikincil tam" id="token-sil">Anahtarı bu telefondan sil</button>' : ''}
    </div>
    <div class="kart">
      <h3>Okuma sesi</h3>
      ${sesler.length ? `<select id="ses-sec"><option value="">Otomatik</option>${sesler.map((v) => `<option ${v.name === kayitli ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
        <button class="btn ikincil tam" id="ses-dene">Sesi dene</button>`
        : '<p class="kucuk">Bu cihazda Türkçe ses bulunamadı. iPhone’da Ayarlar › Erişilebilirlik › Seslendirilen İçerik › Sesler › Türkçe bölümünden indirebilirsin.</p>'}
    </div>
    <div class="kart">
      <h3>Verileri yenile</h3>
      <p class="kucuk">Claude depoda bir şey güncellediyse en yeni hali için dokun.</p>
      <button class="btn ikincil tam" id="yenile">↻ Yenile</button>
    </div>
    <p class="kucuk" style="text-align:center">Veriler: <a href="https://github.com/${DEPO.sahip}/${DEPO.ad}" target="_blank" rel="noopener">${DEPO.sahip}/${DEPO.ad}</a> (gizli)</p>`;
};
SONRA.ayarlar = () => {
  $('#token-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = $('#token-gir').value.trim();
    if (!t) return;
    const eski = token();
    localStorage.setItem(TOKEN_ANAHTARI, t);
    try {
      const depo = await ghIstek('');
      if (!depo.permissions || !depo.permissions.push) throw new Error('Anahtar depoyu okuyabiliyor ama yazamıyor. "Contents: Read and write" iznini ver.');
      durumGoster('Anahtar çalışıyor ✓');
      await veriYukle();
      sayfaAc('bugun');
    } catch (err) {
      if (eski) localStorage.setItem(TOKEN_ANAHTARI, eski); else localStorage.removeItem(TOKEN_ANAHTARI);
      durumGoster(err.message, true);
    }
  });
  const sil = $('#token-sil');
  if (sil) sil.addEventListener('click', () => { localStorage.removeItem(TOKEN_ANAHTARI); durumGoster('Anahtar silindi.'); sayfaAc('ayarlar'); });
  const ses = $('#ses-sec');
  if (ses) {
    ses.addEventListener('change', () => localStorage.setItem(SES_ANAHTARI, ses.value));
    $('#ses-dene').addEventListener('click', () => okumaBaslat('Ses denemesi', ['Merhaba Seda. Bugün de birlikte çalışıyoruz. Henry kanunu, gazların sıvıda çözünmesini anlatır.']));
  }
  $('#yenile').addEventListener('click', async () => {
    try { await veriYukle(); durumGoster('Güncellendi ✓'); } catch (e) { durumGoster(e.message, true); }
  });
};

// ---------- Gezinme ----------
document.addEventListener('click', (e) => {
  const git = e.target.closest('[data-git]');
  if (git) { e.preventDefault(); sayfaAc(git.dataset.git, git.dataset.arg); return; }
  const ac = e.target.closest('[data-belge]');
  if (ac) { e.preventDefault(); belgeAc(ac.dataset.belge, ac.dataset.ad); return; }
  const dinle = e.target.closest('[data-dinle]');
  if (dinle) {
    const tarih = dinle.dataset.dinle;
    sayfaAc('dinle', tarih);
    sesliMetin(tarih).then(({ s, paragraflar }) => okumaBaslat(s.baslik, paragraflar, 0, true))
      .catch((err) => durumGoster(err.message, true));
    return;
  }
  const oku = e.target.closest('[data-oku]');
  if (oku) { sayfaAc('dinle', oku.dataset.oku); return; }
  const menu = e.target.closest('.altmenu button');
  if (menu) sayfaAc(menu.dataset.sayfa);
});
$('#ayar-btn').addEventListener('click', () => sayfaAc('ayarlar'));

(async function basla() {
  if (!token()) {
    sayfaAc('ayarlar');
    $('#icerik').insertAdjacentHTML('afterbegin', `<div class="kart vurgu"><b>Hoş geldin!</b><p class="kucuk" style="margin:4px 0 0">Verilerin gizli depoda duruyor. Görmek için bir kez GitHub anahtarını girmen gerekiyor (aşağıda).</p></div>`);
    return;
  }
  try {
    await veriYukle();
    const h = location.hash.slice(1);
    sayfaAc(SAYFALAR[h] ? h : 'bugun');
  } catch (e) {
    console.error(e);
    $('#icerik').innerHTML = `<p class="bos">Veriler yüklenemedi: ${esc(e.message)}<br>İnternet bağlantını kontrol edip sayfayı yenile.</p>`;
  }
})();

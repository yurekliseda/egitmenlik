/* Sınav çözme ekranı, Deko tablosu ve modül sayfaları.
 * app.js'teki ortak yardımcıları (SAYFALAR, SONRA, sayfaAc, dosyaOku, jsonGuncelle...) kullanır.
 */
'use strict';

// ---------- Basit Markdown gösterici (modül sayfaları için) ----------
function satirIci(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function mdHtml(md) {
  const satirlar = md.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < satirlar.length) {
    const s = satirlar[i];
    if (!s.trim()) { i++; continue; }
    let m;
    if ((m = s.match(/^(#{1,4})\s+(.*)$/))) {
      const d = Math.min(m[1].length + 1, 4);
      out.push(`<h${d} class="md-h${d}">${satirIci(m[2])}</h${d}>`); i++; continue;
    }
    if (/^\|/.test(s)) {
      const tablo = [];
      while (i < satirlar.length && /^\|/.test(satirlar[i])) { tablo.push(satirlar[i]); i++; }
      const hucre = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const bas = hucre(tablo[0]);
      const govde = tablo.slice(/^\|[\s:|-]+\|$/.test(tablo[1] || '') ? 2 : 1).map(hucre);
      out.push(`<div class="md-tablo"><table><thead><tr>${bas.map((h) => `<th>${satirIci(h)}</th>`).join('')}</tr></thead><tbody>${
        govde.map((r) => `<tr>${r.map((c) => `<td>${satirIci(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*([-*]|\d+[.)])\s+/.test(s)) {
      const sirali = /^\s*\d+[.)]/.test(s);
      const ogeler = [];
      while (i < satirlar.length && /^\s*([-*]|\d+[.)])\s+/.test(satirlar[i])) {
        let oge = satirlar[i].replace(/^\s*([-*]|\d+[.)])\s+/, ''); i++;
        while (i < satirlar.length && /^\s{2,}\S/.test(satirlar[i]) && !/^\s*([-*]|\d+[.)])\s+/.test(satirlar[i])) { oge += ' ' + satirlar[i].trim(); i++; }
        ogeler.push(`<li>${satirIci(oge)}</li>`);
      }
      out.push(sirali ? `<ol>${ogeler.join('')}</ol>` : `<ul>${ogeler.join('')}</ul>`);
      continue;
    }
    if (/^>\s?/.test(s)) {
      const p = [];
      while (i < satirlar.length && /^>\s?/.test(satirlar[i])) { p.push(satirlar[i].replace(/^>\s?/, '')); i++; }
      out.push(`<div class="md-not">${satirIci(p.join(' '))}</div>`);
      continue;
    }
    const p = [];
    while (i < satirlar.length && satirlar[i].trim() && !/^(#{1,4}\s|\||>|\s*([-*]|\d+[.)])\s)/.test(satirlar[i])) { p.push(satirlar[i].trim()); i++; }
    out.push(`<p>${satirIci(p.join(' '))}</p>`);
  }
  return out.join('\n');
}

// ---------- Modül sayfası ----------
BASLIKLAR.modul = 'Modül';
SAYFALAR.modul = () => `<div class="kart"><button class="btn ikincil" data-git="moduller">‹ Modüller</button></div><div id="modul-icerik" class="kart md"><p class="bos">Yükleniyor…</p></div>`;
SONRA.modul = async (no) => {
  const m = V.plan.moduller.find((x) => x.no === +no);
  const alan = $('#modul-icerik');
  if (!m || !m.sayfa) { alan.innerHTML = '<p class="bos">Bu modülün sayfası henüz hazır değil.</p>'; return; }
  try {
    const md = await dosyaOku(m.sayfa);
    alan.innerHTML = `<div class="tuslar" style="margin:0 0 8px"><button class="btn ikincil" id="modul-dinle">🎧 Sayfayı dinle</button></div>` + mdHtml(md);
    $('#modul-dinle').addEventListener('click', () => {
      const paragraflar = mdTemizle(md).replace(/^\|.*$/gm, '').split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
      okumaBaslat(`Modül ${m.no}: ${m.ad}`, paragraflar);
    });
  } catch (e) { alan.innerHTML = `<p class="bos">${esc(e.message)}</p>`; }
};

// ---------- Deko tablosu ----------
const DEKO_HTML = `
  <p class="kucuk" style="margin:4px">3 Yıldız kitabındaki DECO 2000 tablosu (deneme sınavlarının anahtarları bu tabloyla tutuyor). Büyütmek için iki parmakla aç.</p>
  <div class="kart deko"><h3>Ön yüz: dalış zamanları ve grup harfi</h3><img data-veri="data/gorseller/deco-on-yuz.png" alt="DECO 2000 ön yüz"></div>
  <div class="kart deko"><h3>Arka yüz: yüzey beklemesi ve artık nitrojen</h3><img data-veri="data/gorseller/deco-arka-yuz.png" alt="DECO 2000 arka yüz"></div>
  <div class="kart"><b>Hatırlatma</b><ul class="maddeler">
    <li>Tabloya dip zamanı girilir (iniş dahil). Tam değer yoksa bir sonraki büyük derinlik ve süre alınır.</li>
    <li>Yüzey beklemesi hücredeki değere eşitse bir sol sütun alınır.</li>
    <li>İkinci dalış: artık nitrojen + gerçek dip zamanı = toplam dip zamanı; grup bununla bulunur.</li>
  </ul></div>`;
BASLIKLAR.deko = 'Deko Tablosu';
SAYFALAR.deko = () => DEKO_HTML;

function dekoAc() {
  const kat = document.createElement('div');
  kat.className = 'katman';
  kat.innerHTML = `<div class="katman-ust"><b>Deko tablosu</b><button class="btn ikincil" id="katman-kapat">Kapat ✕</button></div><div class="katman-ic">${DEKO_HTML}</div>`;
  document.body.appendChild(kat);
  veriGorselleri(kat);
  kat.querySelector('#katman-kapat').addEventListener('click', () => kat.remove());
}

// ---------- Sınav çözme ----------
const COZ = { sinav: null, durum: null };
const cozAnahtar = (id) => `egitmenlik-coz-${id}`;
function cozKaydet() { localStorage.setItem(cozAnahtar(COZ.sinav.id), JSON.stringify(COZ.durum)); }

async function sinavListesi() {
  if (!V.sinavSorulari) V.sinavSorulari = await jsonOku('data/sinav-sorulari/index.json').catch(() => []);
  return V.sinavSorulari;
}

BASLIKLAR.coz = 'Sınav Çöz';
SAYFALAR.coz = () => `
  <div class="kart">
    <b>İki şekilde çözebilirsin</b>
    <ul class="maddeler">
      <li><b>Sınav modu:</b> Kâğıttaki gibi. Şıkka dokununca sonraki soruya geçer, sonuç en sonda çıkar ve Sınavlar’a kaydedilir.</li>
      <li><b>Çalışma modu:</b> Her sorudan sonra doğru cevabı görürsün. Puan kaydedilmez.</li>
    </ul>
    <div class="tuslar"><button class="btn ikincil" data-git="deko">📋 Deko tablosu</button></div>
  </div>
  <div id="coz-liste"><p class="bos">Yükleniyor…</p></div>`;
SONRA.coz = async () => {
  const liste = await sinavListesi();
  const cozumler = V.sinavlar.filter((s) => s.sinavId);
  $('#coz-liste').innerHTML = liste.map((s) => {
    const kayit = JSON.parse(localStorage.getItem(cozAnahtar(s.id)) || 'null');
    const yarim = kayit && !kayit.bitti ? Object.keys(kayit.cevaplar).length : 0;
    const bekleyen = kayit && kayit.bitti && kayit.kayit && !kayit.kaydedildi;
    const once = cozumler.filter((c) => c.sinavId === s.id);
    const son = once[once.length - 1];
    return `<div class="kart">
      <div class="satir"><h3>${esc(s.ad)}</h3><span class="etiket">${s.soruSayisi} soru</span></div>
      <div class="kucuk">${s.anahtarli ? (s.anahtarli < s.soruSayisi ? `${s.anahtarli} sorunun cevabı var` : 'Cevap anahtarı var') : 'Cevap anahtarı henüz yok: cevapların kaydedilir, sonra puanlanır'}${son && son.toplam ? ` · Son: %${yuzde(son.dogru, son.toplam)}` : ''}</div>
      ${bekleyen ? `<p class="kucuk" id="sonuc-kayit">Son çözdüğün sonucun henüz kaydedilmedi. <button class="btn ikincil" data-sonuc-kaydet="${esc(s.id)}">Şimdi kaydet</button></p>` : ''}
      <div class="tuslar">
        ${yarim ? `<button class="btn" data-coz="${esc(s.id)}" data-mod="${kayit.mod}" data-devam="1">▶︎ Devam et (${yarim}/${s.soruSayisi})</button>` : ''}
        <button class="btn ${yarim ? 'ikincil' : ''}" data-coz="${esc(s.id)}" data-mod="sinav">📝 Sınav modu</button>
        ${s.anahtarli ? `<button class="btn ikincil" data-coz="${esc(s.id)}" data-mod="calisma">📖 Çalışma modu</button>` : ''}
      </div>
    </div>`;
  }).join('') || '<p class="bos">Henüz tıklamalı sınav yok.</p>';
  document.querySelectorAll('[data-coz]').forEach((b) => b.addEventListener('click', () => cozBaslat(b.dataset.coz, b.dataset.mod, !!b.dataset.devam)));
  document.querySelectorAll('[data-sonuc-kaydet]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true; if (await sonucKaydet(b.dataset.sonucKaydet)) sayfaAc('coz'); else b.disabled = false;
  }));
};

async function cozBaslat(id, mod, devam) {
  const bilgi = (await sinavListesi()).find((s) => s.id === id);
  if (!bilgi) { durumGoster('Sınav bulunamadı. Sayfayı yenile.', true); return; }
  const eski = JSON.parse(localStorage.getItem(cozAnahtar(id)) || 'null');
  if (eski && eski.kayit && !eski.kaydedildi && !(await sonucKaydet(id))) {
    durumGoster('Önceki sonucun henüz kaydedilmedi. İnternet bağlantını kontrol edip tekrar dene.', true); return;
  }
  let sinav;
  try { sinav = await jsonOku(bilgi.dosya); } catch (e) { durumGoster(e.message, true); return; }
  COZ.sinav = sinav;
  COZ.durum = devam && eski && !eski.bitti ? eski : { mod, i: 0, cevaplar: {}, baslangic: Date.now(), bitti: false };
  cozKaydet();
  sayfaAc('soru');
}

BASLIKLAR.soru = 'Sınav';
SAYFALAR.soru = () => {
  const { sinav: S, durum: D } = COZ;
  if (!S) return '<p class="bos">Sınav seçilmedi.</p>';
  const q = S.sorular[D.i];
  const secilen = D.cevaplar[q.no];
  const goster = D.mod === 'calisma' && secilen;
  const cevapli = Object.keys(D.cevaplar).length;
  return `
    <div class="soru-ust">
      <button class="btn ikincil" id="s-onceki" ${D.i === 0 ? 'disabled' : ''}>‹</button>
      <button class="btn ikincil" id="s-harita">${D.i + 1} / ${S.sorular.length} ▾</button>
      <button class="btn ikincil" id="s-deko">📋 Deko</button>
    </div>
    <div class="ilerleme"><div style="width:${Math.round((cevapli / S.sorular.length) * 100)}%"></div></div>
    <div class="kucuk" style="margin:2px 4px 0">${esc(S.ad)} · ${D.mod === 'calisma' ? 'Çalışma modu' : 'Sınav modu'} · ${cevapli} cevaplandı</div>
    <div class="kart soru">
      <p class="soru-metni"><b>${q.no}.</b> ${esc(q.soru)}</p>
      ${q.gorsel ? `<img class="soru-gorsel" data-veri="${esc(q.gorsel)}" alt="Soru ${q.no} şekli">` : ''}
      <div class="siklar">
        ${'abcd'.split('').map((h) => {
          let sinif = secilen === h ? 'secili' : '';
          if (goster && q.cevap) sinif = h === q.cevap ? 'dogru' : secilen === h ? 'yanlis' : '';
          return `<button class="sik ${sinif}" data-sik="${h}" ${goster ? 'disabled' : ''}><span class="harf">${h.toUpperCase()}</span><span>${esc(q.secenekler[h])}</span></button>`;
        }).join('')}
      </div>
      ${goster ? `<p class="kucuk">${q.cevap ? (secilen === q.cevap ? '✓ Doğru.' : `✗ Doğru cevap ${q.cevap.toUpperCase()}.`) : 'Bu sorunun cevabı anahtarda yok.'}${q.kesinDegil ? ' (Bu cevap kaynakta birebir doğrulanamadı.)' : ''}${q.aciklama ? ' ' + esc(q.aciklama) : ''}</p>` : ''}
    </div>
    <div class="tuslar soru-alt">
      ${goster ? '<button class="btn" id="s-sonraki">Sonraki ›</button>' : '<button class="btn ikincil" id="s-bos">Boş bırak ›</button>'}
      <button class="btn ikincil" id="s-bitir">Sınavı bitir</button>
    </div>
    ${S.notlar ? `<p class="kucuk" style="margin:12px 4px">Notlar: ${esc(S.notlar)}</p>` : ''}`;
};
function soruGit(i) {
  const n = COZ.sinav.sorular.length;
  COZ.durum.i = Math.max(0, Math.min(i, n - 1));
  cozKaydet();
  sayfaAc('soru');
}
function sonrakiBos() {
  const { sinav: S, durum: D } = COZ;
  for (let k = 1; k <= S.sorular.length; k++) {
    const j = (D.i + k) % S.sorular.length;
    if (!D.cevaplar[S.sorular[j].no]) return j;
  }
  return -1;
}
SONRA.soru = () => {
  const { sinav: S, durum: D } = COZ;
  if (!S) return;
  const q = S.sorular[D.i];
  document.querySelectorAll('.sik').forEach((b) => b.addEventListener('click', () => {
    D.cevaplar[q.no] = b.dataset.sik;
    cozKaydet();
    if (D.mod === 'calisma') { sayfaAc('soru'); return; }
    b.classList.add('secili');
    setTimeout(() => {
      if (D.i < S.sorular.length - 1) soruGit(D.i + 1);
      else { const j = sonrakiBos(); if (j >= 0) soruGit(j); else sinavBitir(); }
    }, 220);
  }));
  const on = $('#s-onceki'); if (on) on.addEventListener('click', () => soruGit(D.i - 1));
  const so = $('#s-sonraki'); if (so) so.addEventListener('click', () => (D.i < S.sorular.length - 1 ? soruGit(D.i + 1) : sinavBitir()));
  const bo = $('#s-bos'); if (bo) bo.addEventListener('click', () => (D.i < S.sorular.length - 1 ? soruGit(D.i + 1) : soruGit(0)));
  $('#s-deko').addEventListener('click', dekoAc);
  $('#s-bitir').addEventListener('click', () => {
    const bos = S.sorular.length - Object.keys(D.cevaplar).length;
    if (bos && !confirm(`${bos} soru boş. Yine de bitirilsin mi?`)) return;
    sinavBitir();
  });
  $('#s-harita').addEventListener('click', () => {
    const kat = document.createElement('div');
    kat.className = 'katman';
    kat.innerHTML = `<div class="katman-ust"><b>Sorular</b><button class="btn ikincil" id="katman-kapat">Kapat ✕</button></div>
      <div class="katman-ic"><div class="harita">${S.sorular.map((x, j) =>
        `<button data-j="${j}" class="${D.cevaplar[x.no] ? 'dolu' : ''} ${j === D.i ? 'simdi' : ''}">${x.no}</button>`).join('')}</div>
      <p class="kucuk">Mavi: cevapladığın sorular. Bir numaraya dokunarak o soruya git.</p></div>`;
    document.body.appendChild(kat);
    kat.querySelector('#katman-kapat').addEventListener('click', () => kat.remove());
    kat.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => { kat.remove(); soruGit(+b.dataset.j); }));
  });
};

function sonucHesapla() {
  const { sinav: S, durum: D } = COZ;
  const anahtarli = S.sorular.filter((q) => q.cevap);
  const dogru = anahtarli.filter((q) => D.cevaplar[q.no] === q.cevap);
  const yanlis = anahtarli.filter((q) => D.cevaplar[q.no] && D.cevaplar[q.no] !== q.cevap);
  const bos = S.sorular.filter((q) => !D.cevaplar[q.no]);
  return { anahtarli, dogru, yanlis, bos };
}
async function sinavBitir() {
  const { sinav: S, durum: D } = COZ;
  D.bitti = true; cozKaydet();
  sayfaAc('sonuc');
  if (D.mod !== 'sinav') return;
  const r = sonucHesapla();
  const sure = Math.round((Date.now() - D.baslangic) / 60000);
  const kayit = {
    id: `${S.id}-uyg-${Date.now().toString(36)}`, sinavId: S.id,
    ad: `${S.ad} (uygulamada)`, tur: 'deneme', tarih: bugunISO(),
    dogru: r.anahtarli.length ? r.dogru.length : null,
    toplam: r.anahtarli.length || null,
    yanlislar: r.yanlis.map((q) => q.no).join(', '),
    not: `Uygulamada çözüldü (${sure} dk).${r.bos.length ? ' Boş: ' + r.bos.map((q) => q.no).join(', ') + '.' : ''}${r.anahtarli.length ? '' : ' Cevap anahtarı yok; Claude puanlayacak.'}`,
    dosya: '', cevapAnahtari: '', cevaplarim: D.cevaplar,
  };
  D.kayit = kayit; D.kaydedildi = false; cozKaydet(); // kayıt başarısız olursa telefonda kalsın
  await sonucKaydet(S.id);
}

/** Telefonda bekleyen sınav sonucunu Sınavlar'a yazar. Başarısız olursa kayıt kaybolmaz, tekrar denenebilir. */
async function sonucKaydet(sinavId) {
  const D = JSON.parse(localStorage.getItem(cozAnahtar(sinavId)) || 'null');
  if (!D || !D.kayit || D.kaydedildi) return true;
  const yaz = (m) => { const el = $('#sonuc-kayit'); if (el) el.innerHTML = m; };
  try {
    V.sinavlar = await jsonGuncelle('data/sinavlar.json', (d) => { if (!d.some((x) => x.id === D.kayit.id)) d.push(D.kayit); }, `Sınav çözüldü: ${D.kayit.ad}`);
    D.kaydedildi = true;
    localStorage.setItem(cozAnahtar(sinavId), JSON.stringify(D));
    if (COZ.durum && COZ.sinav && COZ.sinav.id === sinavId) COZ.durum.kaydedildi = true;
    yaz('Sonuç Sınavlar bölümüne kaydedildi ✓');
    return true;
  } catch (e) {
    yaz(`Sonuç kaydedilemedi: ${esc(e.message)}<br>Sonucun telefonda duruyor. <button class="btn ikincil" data-sonuc-kaydet="${esc(sinavId)}">Tekrar kaydet</button>`);
    const b = document.querySelector('[data-sonuc-kaydet]');
    if (b) b.addEventListener('click', () => { b.disabled = true; sonucKaydet(sinavId); });
    return false;
  }
}

BASLIKLAR.sonuc = 'Sonuç';
SAYFALAR.sonuc = () => {
  const { sinav: S, durum: D } = COZ;
  if (!S) return '<p class="bos">Sonuç yok.</p>';
  const r = sonucHesapla();
  const p = yuzde(r.dogru.length, r.anahtarli.length);
  const yanlisKart = (q) => `<div class="kart">
    <p class="soru-metni"><b>${q.no}.</b> ${esc(q.soru)}</p>
    ${D.cevaplar[q.no] ? `<p class="yanlis-cevap">Senin cevabın: ${D.cevaplar[q.no].toUpperCase()}) ${esc(q.secenekler[D.cevaplar[q.no]])}</p>` : '<p class="kucuk">Boş bıraktın.</p>'}
    ${q.cevap ? `<p class="dogru-cevap">Doğru: ${q.cevap.toUpperCase()}) ${esc(q.secenekler[q.cevap])}${q.kesinDegil ? ' *' : ''}</p>` : ''}
    ${q.aciklama ? `<p class="kucuk">${esc(q.aciklama)}</p>` : ''}
  </div>`;
  return `
    <div class="kart" style="text-align:center">
      <div class="kucuk">${esc(S.ad)}</div>
      ${r.anahtarli.length ? `<div style="font-size:40px;font-weight:800">%${p}</div>
      <div>${r.dogru.length} doğru · ${r.yanlis.length} yanlış · ${r.bos.length} boş</div>` : `<div style="font-size:20px;font-weight:700;margin:8px">Cevapların kaydedildi</div><div class="kucuk">Bu sınavın cevap anahtarı henüz yok. Claude puanlayınca burada ve Sınavlar’da görünür.</div>`}
      ${D.mod === 'sinav' ? '<p class="kucuk" id="sonuc-kayit">Kaydediliyor…</p>' : ''}
    </div>
    ${r.yanlis.length ? `<h2>Yanlışların</h2>${r.yanlis.map(yanlisKart).join('')}` : ''}
    ${r.bos.length && r.anahtarli.length ? `<h2>Boş bıraktıkların</h2>${r.bos.map(yanlisKart).join('')}` : ''}
    <div class="tuslar"><button class="btn tam" data-git="coz">Sınav listesine dön</button></div>`;
};

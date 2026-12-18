# Kurulum rehberi (iPhone)

## 1. Veri deposunu gizli yap (bir kez)
1. https://github.com/yurekliseda/egitmenlik-app/settings sayfasını aç.
2. En alttaki **Danger Zone** bölümünde **Change visibility** → **Change to private** seç ve onayla.

## 2. Uygulama deposunu açık yap ve yayını başlat (bir kez)
1. https://github.com/yurekliseda/egitmenlik/settings sayfasını aç.
2. En altta **Change visibility** → **Change to public** seç ve onayla. (Bu depoda yalnızca kod var, kişisel bilgi yok.)
3. https://github.com/yurekliseda/egitmenlik/settings/pages sayfasını aç.
4. **Branch** kısmında **main** ve **/ (root)** seç, **Save**'e bas. 1–2 dakika bekle.

## 3. Yeni adresi ana ekrana ekle
1. Safari'de **https://yurekliseda.github.io/egitmenlik/** adresini aç.
2. **Paylaş** → **Ana Ekrana Ekle** → **Ekle**.
3. Eski "Eğitmenlik" simgesini ana ekrandan silebilirsin (basılı tut → Uygulamayı Sil).

## 4. Anahtarı gir
Yeni simgeden uygulamayı aç. Seni anahtar ekranı karşılar. Daha önce kullandığın anahtarı yapıştırıp **Kaydet ve dene**'ye bas.

Anahtarı kaybettiysen yenisini oluştur:
1. https://github.com/settings/personal-access-tokens/new
2. **Token name**: `egitmenlik-telefon`, **Expiration**: 1 yıl.
3. **Repository access** → **Only select repositories** → **egitmenlik-app**.
4. **Permissions** → **Repository permissions** → **Contents** → **Read and write**.
5. **Generate token** → kopyala → uygulamaya yapıştır.

## İsteğe bağlı: daha doğal Türkçe ses
iPhone **Ayarlar › Erişilebilirlik › Seslendirilen İçerik › Sesler › Türkçe › Yelda (Gelişmiş)** sesini indir, uygulamada **⚙︎ › Okuma sesi** bölümünden seç.

## Bilmen gerekenler
- Okurken ekran açık kalmalı; iPhone ekran kilitlenince tarayıcı okumayı durdurur.
- Verilerin yalnızca gizli depoda. Uygulama adresini bilen biri anahtarın olmadan hiçbir şey göremez.

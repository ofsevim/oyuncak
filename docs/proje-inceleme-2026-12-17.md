# Oyuncak proje incelemesi

17 Aralık 2026 · Windows · Node.js 22.24.0 · npm 10.9.11 · JDK 21

İnceleme web uygulamasını, PWA kurulumunu, skor servislerini, Android paketini ve test altyapısını kapsıyor. Başlangıç sürümü `fbe23bb`. Testler yerel ortamda çalıştı. Firebase kuralları, barındırma ve mağaza sürümü yayımlanmadı.

## Bulgular ve düzeltmeler

| Alan | Gözlem | Düzeltme ve doğrulama |
| --- | --- | --- |
| Tank Arena | Eski test büyük harfli düğme adını arıyordu. Doğru düğme seçildiğinde 844 × 390 ekranda görünür alan oranı sıfırdı. | Yatay dokunmatik düzende yön ve eylem tuşları oyun alanının iki yanında. Test oyun alanının ve kontrollerin en az %95 görünmesini ve dönüşten sonra tekrar dokunulabilmesini denetliyor. 568 × 320 ve 844 × 390 ölçülerinde tüm kontrol merkezlerine erişilebildi. |
| Tetris | 320 piksel genişlikte puan ve parça önizlemeleri sağdan 9 piksel taşıyordu. | Puan grubu ve önizlemeler gerektiğinde iki satıra geçiyor. Yeni ölçümde yatay taşma 0 piksel. |
| Ebeveyn Alanı | `parseInt` yanıtın başlangıcını okuduğu için doğru sayıya eklenen ondalık kısmı yok sayıyordu. Başka sekmede değişen skor paylaşımı ekrana yansımıyordu. | Form tam sayı girişini doğruluyor. Tercih ekranı ve uygulama aynı değişiklik olaylarını dinliyor. İki sekmeli test paylaşımın hem açılmasını hem kapatılmasını denetliyor. Çarpma sorusu basit bir yetişkin geçişi olarak kaldı. |
| Çevrimdışı kurulum | Sunucunun eksik bir JS veya oyun dosyası için 200 durum koduyla döndürdüğü HTML önbelleğe girebiliyordu. | Service Worker yanlış içerik türünde kurulumu reddediyor. Çalışma sırasında indirilen betiklerde de aynı kontrol var. HTML belgelerinin meşru yönlendirmeleri korunuyor. |
| Güncelleme bildirimi | Sayfa dinlemeye başlamadan önce kurulumu başlayan güncelleme kaçabiliyordu. | Kayıt sırasında devam eden kurulum izleniyor. İlk yüklemede bildirim çıkmaması ve sonraki güncellemenin duyurulması sınanıyor. |
| Bağımlılıklar | İlk npm taraması kökte 10, Functions ağacında 4 kayıt bildirdi. Bazı paketler iki ağaçta da yer alıyordu. | Kilit dosyaları güncellendi. `tar` için uyumlu 8.x sürümünü kullanan Capacitor CLI 8.7.1 seçildi. Her iki tarama da 0 kayıt verdi. Bu sonuç tarama anındaki npm verisiyle sınırlı. |
| Android | Önceki testler toplama işlemini ve paket adını kontrol ediyordu. | Yeni cihaz testi kurulu APK içindeki açılış dosyalarını ve çevrimdışı listedeki her dosyayı açıp en az bir bayt okuyabiliyor. Gradle'daki `shrinkResources` ataması da güncellendi. |

## Doğrulama

| Kontrol | Yerel sonuç |
| --- | --- |
| Kurulum ve statik kontroller | Ayrı klasörde temiz `npm ci`, bağımlılık ağacı, ESLint, TypeScript, Functions sözdizimi ve modül yükleme geçti. |
| Birim ve regresyon | 37 dosyanın tamamı geçti. Bu sayı tekil doğrulama sayısını ifade etmez. |
| Playwright | Son tam koşuda 519 senaryodan 514’ü geçti, 5’i profil gereği atlandı, 0 başarısız. Altı profil, dört paralel işçi, 5,4 dakika. Aynı demo derlemesi ayrı bir yerel önizleme sunucusunda kullanıldı. |
| Firestore | Kural testi ayrıca çalıştırıldı. Kurallar dahil 12 entegrasyon kontrol grubu geçti. Beklenen izin reddi günlükleri olumsuz senaryolara aitti. |
| Android | Aynı JVM örneği debug ve release varyantlarında geçti. API 37 emülatöründe iki cihaz testi geçti. Gradle düz dizin deposu ve SDK XML sürümü uyarılarını bildirdi. Fiziksel cihaz, imzalı sürüm ve mağaza dağıtımı kapsam dışı kaldı. |
| Üretim derlemesi | Vite derlemesi tamamlandı. Eski tarayıcıların Firestore paketi için boyut uyarısı aşağıda incelendi. |

İlk Playwright koşusunda 515 senaryodan 504’ü geçti, 6’sı atlandı. Dört Tank Arena senaryosu ve küçük telefonda Tetris yerleşimi başarısız oldu. Düzeltmelerden sonra ilgili testler geçti. Ebeveyn ayarları için eklenen iki test masaüstünde ve mobilde toplam dört senaryo ekledi. WebKit’in çevrimdışı yeniden yükleme testi de artık çalışıyor.

Son koşuda masaüstünde üç dokunmatik kontrol testi, mobil Chromium ve WebKit’te ise masaüstü düzenini gerektiren bir Koşucu testi atlandı. Her senaryo uygun profilde geçti. Sonuçlar yerel çalıştırmaya aittir. GitHub Actions üzerinde yeni bir koşu başlatılmadı.

Sonraki koşuda Dört Sıra sayfası yüklenirken geri düğmesi bekleniyordu. Test artık katalogdaki oyunun başlığının sayfaya eklendiğini doğruladıktan sonra kontrolleri denetliyor. Başlangıç grubundaki 52 senaryo tekrar geçti. Koşucu’da ise sanal saatin kullanıldığı testte sonuç paneli sayfada bulunmasına rağmen saydam kalabiliyordu. Gerçek zaman kullanan test panelin görünürlüğünü ve opaklığını denetliyor. Masaüstü, mobil Chromium ve WebKit’te ikişer tekrar geçti.

## Mimari ve sonraki adımlar

**1. Yayın kontrollerini katmanlara ayırın.** [Mevcut CI](../.github/workflows/ci.yml) web, emülatör ve tarayıcı adımlarını aynı işte arka arkaya yürütüyor. Android testi CI kapsamına girmiyor. Önce Android paket testini sürüm adaylarına ekleyin. Ardından tarayıcı testlerini profillere ayırıp aynı demo derlemesini paylaşın. Her işin hata izlerini ve sürelerini ayrı saklayın. Toplam süreyi ve yeniden çalıştırma ihtiyacını karşılaştırın.

**2. Çevrimdışı indirmeyi ölçün.** Üretim derlemesi 32 rota ve 134 benzersiz önbellek girdisi üretti. Listedeki dosyalar sıkıştırılmadan toplam 5.295.289 bayt, adı `-legacy-` içerenler 2.785.759 bayt. Bunlar ağ aktarım ölçümü değildir. En büyük parça eski tarayıcılara yönelik Firestore paketi, 549,58 kB ve gzip ile 150,48 kB. Vite'ın 500 kB uyarısı sürüyor. Önce soğuk açılışta ve ilk çevrimdışı kurulumda aktarılan veriyi ayrı ölçün. Modern ve eski tarayıcılar için ayrı önbellek listelerini ancak her iki grupta da çevrimdışı açılış ve sürüm geçişi doğrulanırsa kullanın.

**3. Oyun mantığını küçük değişikliklerle ayırın.** [Katalog](../src/data/gameCatalog.ts) 25 oyunun rota ve skor kimliklerini ortak kaynaktan sağlıyor. Bu düzeni koruyun. İlk aday 1.569 satırlık [Tuğla Kırıcı](../src/components/games/BrickBreakerGame.tsx). Bir sonraki değişiklikte çarpışma ve tur geçişlerini saf fonksiyonlar halinde ayırın. Aynı başlangıç durumu ve girişlerin farklı ekran yenileme hızlarında aynı sonucu verdiğini hem birim hem tarayıcı testleriyle koruyun.

**4. Skor ve gizlilik kararlarını ayrı izleyin.** İstemci yerel rekoru saklıyor, kuyruk en yüksek bekleyen puanı gönderiyor. Firestore kuralları sahiplik, alanlar ve yazma aralığını denetliyor. Oyunun gerçekten oynandığını sunucuda doğrulamıyor. Rekabet veya ödül mekanizması eklenirse bu varsayımı yeniden değerlendirin. [Skor paylaşımının varsayılanı](../src/utils/playerPreferences.ts) açık kaldı. İlk kullanımda ebeveyn seçimi sunulması bir ürün kararı olarak değerlendirilebilir.

## Yeniden çalıştırma

[Kurulum ve komutlar](../README.md#testleri-çalıştırma) bölümündeki ön koşullardan sonra `npm run check:full` web kontrollerini, Firestore kurallarını, skor entegrasyonunu ve Playwright projelerini çalıştırır. `npm run audit:deps` iki npm ağacını tarar. Android testleri SDK ve açık bir emülatör gerektirdiğinden ayrı tutuldu.

// Indonesian / English text. Elements use data-i18n="key" (text) or data-i18n-ph="key" (placeholder).
(function () {
  const T = {
    id: {
      nav_concept: "Konsep", nav_material: "Material", nav_mech: "Mekanisme", nav_spec: "Spesifikasi", nav_control: "Kontrol",
      kicker: "Lampu gantung · bilah vertikal · kontrol dari ponsel",
      lead: "Lampu prisma dengan 24 bilah yang bisa diputar ke sudut mana pun, dari tertutup rapat sampai terbuka penuh, langsung dari ponsel.",
      cta_control: "Buka kontrol", cta_how: "Lihat mekanismenya",
      meta_size: "Dimensi", meta_bulb: "Bohlam", meta_range: "Sudut bilah",
      concept_title: "Konsep",
      concept_p1: "Terinspirasi dari vertical blinds pada jendela. Bilah lampu bisa digerakkan dari posisi tertutup hingga terbuka, jadi pencahayaan bisa disesuaikan dengan kebutuhan dan suasana ruangan.",
      concept_p2: "Bilah terbuka: cahaya menyebar lebih luas dan terang. Bilah tertutup: bilah saling menumpuk dan cahaya menjadi redup, hangat, dan nyaman.",
      render_45: "Bilah terbuka", render_45_s: "Cahaya menyebar ke ruangan",
      render_closed: "Bilah tertutup", render_closed_s: "Bilah menumpuk, cahaya redup",
      demo_title: "Coba sendiri", demo_p: "Geser untuk melihat bilah berputar. Ini tampak atas lampu dengan ukuran sebenarnya: 3 sisi, 8 bilah per sisi.",
      demo_closed: "Tertutup", demo_open: "Terbuka",
      material_title: "Material", material_p: "Semua bagian rangka dicetak 3D dari PETG, dengan opsi finishing berbahan kopi dari brief.",
      mat_board: "Bilah gelap", mat_board_p: "Bilah PETG gelap dan tidak tembus cahaya, untuk gelap total saat tertutup.",
      mat_leather: "Opsi finishing kopi", mat_leather_p: "Sesuai brief: tutup bisa dilapis coffee waste board, bilah dengan coffee leather.",
      mat_petg: "Rangka PETG", mat_petg_p: "Tutup, tiang, cincin penggerak, dan engkol dicetak 3D dari PETG yang tahan panas.",
      mat_bulb: "LED E27 A60", mat_bulb_p: "Bohlam LED biasa, hemat dan tidak panas.",
      mech_title: "Mekanisme", mech_p: "Satu servo, satu cincin, 24 engkol kecil. Tanpa gear, tanpa rack.",
      mech_s1: "Setiap bilah berputar pada tab di ujungnya. Engkol kecil terpasang di tab atas.",
      mech_s2: "Pin di tiap engkol masuk ke alur di satu cincin penggerak.",
      mech_s3: "Servo memutar cincin sekitar 10°, dan ke-24 bilah ikut berputar bersamaan dari 12° sampai 90°.",
      mech_s4: "Servo bisa berhenti di posisi mana pun, jadi bilah bisa diatur di sudut berapa saja.",
      stat_servo: "servo", stat_slats: "bilah", stat_range: "rentang sudut", stat_time: "buka penuh",
      spec_title: "Spesifikasi",
      sp_size: "Ukuran", sp_size_v: "Segitiga sisi 210 mm, tinggi 250 mm",
      sp_bulb: "Bohlam", sp_bulb_v: "E27, bentuk A60 (Ø60 mm), LED 9–12 W",
      sp_power: "Daya penggerak", sp_power_v: "USB-C 5 V (power bank 2,4 A)",
      sp_control: "Kontrol", sp_control_v: "Wi-Fi (ESP32), aplikasi web dari ponsel atau komputer",
      sp_motor: "Penggerak", sp_motor_v: "1 servo MG90S + cincin geser",
      sp_print: "Produksi", sp_print_v: "Semua bagian rangka dicetak 3D (PETG), muat di printer 256 mm",
      band_title: "Atur cahaya dari ponsel", band_p: "Hubungkan lampu ke Wi-Fi, lalu buka panel kontrol untuk mengatur bilah.",
      thanks: "Terima kasih", course: "Latihan Kelompok · MK. Kewirausahaan Kreatif",
      // app
      app_title: "Lampu", app_sub: "Atur bilah setiap lampu di rumah.",
      add: "Tambah lampu", find: "Cari otomatis", home: "Beranda",
      empty_t: "Belum ada lampu", empty_p: "Nyalakan lampu, sambungkan HP ke jaringan \"PrismLamp-xxxx\" (kata sandi prismlamp) dan pilih Wi-Fi rumah. Lampu akan muncul di sini dengan sendirinya dalam sekitar satu menit.", auto_added: "Lampu baru ditambahkan: {name}", auto_badge: "Baru",
      closed: "Tutup", half: "Setengah", open: "Buka", stop: "Berhenti",
      online: "Online", moving: "Bergerak", offline: "Offline",
      settings: "Pengaturan", name: "Nama", center: "Kalibrasi tengah servo", reverse: "Balik arah", speed: "Kecepatan", release: "Lepas servo saat diam (lebih senyap)",
      remove: "Hapus", save: "Simpan", cancel: "Batal",
      add_t: "Tambah lampu", add_p: "Masukkan alamat lampu, misalnya 192.168.1.50 atau prism-lamp-xxxx.local.",
      address: "Alamat lampu", name_opt: "Nama (opsional)",
      find_t: "Lampu ditemukan", searching: "Mencari lampu di jaringan…", none_found: "Tidak ada lampu yang menjawab. Pastikan lampu dan server ada di Wi-Fi yang sama, atau tambahkan alamatnya secara manual.",
      saved: "Tersimpan", removed: "Lampu dihapus", confirm_remove: "Hapus lampu ini dari daftar?",
      calib_hint: "Atur sampai pin di lengan servo pas di alur cincin tanpa menekan.", tune_t: "Posisi servo", tune_p: "Gerakkan servo dengan tombol atau penggeser. Saat bilah tertutup rapat, tekan \"Ini posisi tutup\"; saat terbuka penuh, tekan \"Ini posisi buka\".", set_closed: "Ini posisi tutup", set_open: "Ini posisi buka", try_closed: "Coba tutup", try_open: "Coba buka", tune_clear: "Kembali ke 90° / 35°", tune_cur: "Tutup: {c} · Buka: {o}", tune_none: "belum diatur", tune_cad: "Belum diatur: memakai kalibrasi tengah di atas.", tune_saved: "Posisi disimpan", tune_cleared: "Kembali ke posisi bawaan", pulse: "servo", read: "Servo {deg}° ({us} µs) · bilah ≈ {slat}° · ≈ {pct}% terbuka", past_closed: "melewati ujung tutup", past_open: "melewati ujung buka", read_note: "Dihitung dari sinyal yang dikirim (servo tidak punya sensor posisi).", tune_old: "Lampu ini memakai firmware {fw}. Perbarui ke 1.2.0 atau lebih baru untuk mengatur posisi servo.",
      angle: "sudut",
      nav_flash: "Siapkan lampu baru",
      fl_title: "Siapkan lampu baru", fl_sub: "Pasang program lampu ke papan ESP32 langsung dari browser ini. Tanpa Arduino, tanpa jendela perintah.",
      fl_ver: "Versi program",
      fl_s1_t: "Colok ESP32 ke komputer ini", fl_s1_p: "Pakai kabel USB yang bisa transfer data (beberapa kabel murah hanya untuk mengisi daya). Untuk lampu yang sudah jadi: cabut daya lampu, buka tutup atas, lalu colok port USB di papan ESP32.",
      fl_s2_t: "Pasang programnya", fl_s2_p: "Klik tombol di bawah, pilih port yang muncul (misalnya \"USB Serial\", \"CP2102\" atau \"CH340\"), lalu klik Connect dan Install. Tunggu sekitar satu menit sampai selesai.",
      fl_btn: "Pasang program lampu",
      fl_unsupported: "Browser ini tidak bisa memasang program. Buka halaman ini di Google Chrome atau Microsoft Edge di komputer (bukan ponsel).",
      fl_notallowed: "Pemasangan hanya bisa dari aplikasi Prism Lamp di komputer ini (alamat localhost). Buka http://localhost:8080/flash di komputer tempat aplikasi berjalan.",
      fl_erase: "Jika ditanya \"Erase device\": centang untuk papan baru atau untuk mulai dari nol. Biarkan kosong saat memperbarui lampu, agar Wi-Fi, nama, dan posisi servo tetap tersimpan.",
      fl_noport: "Port tidak muncul? Coba kabel USB lain atau colokan USB lain. Di Windows, papan dengan chip CH340 perlu driver: pesan yang muncul akan memberi tautan unduhannya.",
      fl_s3_t: "Cabut, lalu nyalakan lampu", fl_s3_p: "Cabut kabel USB dari komputer. Pasang kembali lampu dan colok charger USB-C-nya.",
      fl_s4_t: "Hubungkan ke Wi-Fi rumah", fl_s4_p: "Di ponsel, sambungkan ke jaringan \"PrismLamp-xxxx\" (kata sandi prismlamp). Halaman pengaturan terbuka sendiri: pilih Wi-Fi rumah (2,4 GHz), isi kata sandinya, beri nama lampu, lalu tekan Save and connect. Dalam satu menit lampu muncul di halaman kontrol.",
      fl_to_app: "Ke halaman kontrol",
    },
    en: {
      nav_concept: "Concept", nav_material: "Material", nav_mech: "Mechanism", nav_spec: "Specs", nav_control: "Control",
      kicker: "Pendant lamp · vertical slats · phone control",
      lead: "A prism lamp with 24 slats you can turn to any angle, from fully closed to wide open, straight from your phone.",
      cta_control: "Open control", cta_how: "See how it works",
      meta_size: "Size", meta_bulb: "Bulb", meta_range: "Slat angle",
      concept_title: "Concept",
      concept_p1: "Inspired by vertical window blinds. The slats move from closed to open, so the light fits whatever the room needs.",
      concept_p2: "Slats open: light spreads wide and bright. Slats closed: the slats overlap and the light turns dim, warm and calm.",
      render_45: "Slats open", render_45_s: "Light spreads into the room",
      render_closed: "Slats closed", render_closed_s: "Slats overlap, light is dimmed",
      demo_title: "Try it", demo_p: "Drag to watch the slats turn. This is the real top view of the lamp: 3 sides, 8 slats per side.",
      demo_closed: "Closed", demo_open: "Open",
      material_title: "Material", material_p: "The whole frame is 3D printed in PETG, with the coffee-based finishes from the brief as an option.",
      mat_board: "Dark slats", mat_board_p: "Dark, opaque PETG slats, so it goes fully dark when closed.",
      mat_leather: "Coffee finish option", mat_leather_p: "From the brief: caps can be faced with coffee waste board, slats with coffee leather.",
      mat_petg: "PETG frame", mat_petg_p: "Caps, posts, drive ring and cranks are 3D printed in heat-resistant PETG.",
      mat_bulb: "LED E27 A60", mat_bulb_p: "A regular LED bulb: efficient and cool running.",
      mech_title: "Mechanism", mech_p: "One servo, one ring, 24 small cranks. No gears, no racks.",
      mech_s1: "Every slat pivots on tabs at its ends. A small crank sits on the top tab.",
      mech_s2: "A pin on each crank rides in a slot in a single drive ring.",
      mech_s3: "The servo turns the ring about 10°, and all 24 slats turn together from 12° to 90°.",
      mech_s4: "The servo can stop anywhere, so the slats hold any angle you choose.",
      stat_servo: "servo", stat_slats: "slats", stat_range: "angle range", stat_time: "to fully open",
      spec_title: "Specs",
      sp_size: "Size", sp_size_v: "Triangle, 210 mm sides, 250 mm tall",
      sp_bulb: "Bulb", sp_bulb_v: "E27, A60 shape (Ø60 mm), 9–12 W LED",
      sp_power: "Motor power", sp_power_v: "USB-C 5 V (2.4 A power bank)",
      sp_control: "Control", sp_control_v: "Wi-Fi (ESP32), web app on phone or computer",
      sp_motor: "Drive", sp_motor_v: "1 MG90S servo + sliding ring",
      sp_print: "Production", sp_print_v: "Whole frame is 3D printed (PETG), fits a 256 mm printer",
      band_title: "Set the light from your phone", band_p: "Connect the lamp to Wi-Fi, then open the control panel to set the slats.",
      thanks: "Thank you", course: "Group exercise · Creative Entrepreneurship course",
      app_title: "Lamps", app_sub: "Set the slats of every lamp at home.",
      add: "Add lamp", find: "Find automatically", home: "Home",
      empty_t: "No lamps yet", empty_p: "Power the lamp, join your phone to the \"PrismLamp-xxxx\" network (password prismlamp) and pick your home Wi-Fi. The lamp then shows up here by itself within about a minute.", auto_added: "New lamp added: {name}", auto_badge: "New",
      closed: "Close", half: "Half", open: "Open", stop: "Stop",
      online: "Online", moving: "Moving", offline: "Offline",
      settings: "Settings", name: "Name", center: "Servo centre calibration", reverse: "Reverse direction", speed: "Speed", release: "Release servo when idle (quieter)",
      remove: "Remove", save: "Save", cancel: "Cancel",
      add_t: "Add a lamp", add_p: "Enter the lamp's address, e.g. 192.168.1.50 or prism-lamp-xxxx.local.",
      address: "Lamp address", name_opt: "Name (optional)",
      find_t: "Lamps found", searching: "Looking for lamps on the network…", none_found: "No lamp answered. Make sure the lamp and this server are on the same Wi-Fi, or add the address by hand.",
      saved: "Saved", removed: "Lamp removed", confirm_remove: "Remove this lamp from the list?",
      calib_hint: "Adjust until the pin on the servo arm sits in the ring slot without pushing.", tune_t: "Servo position", tune_p: "Move the servo with the buttons or the slider. When the slats are fully closed press \"This is closed\"; when fully open press \"This is open\".", set_closed: "This is closed", set_open: "This is open", try_closed: "Try closed", try_open: "Try open", tune_clear: "Reset to 90° / 35°", tune_cur: "Closed: {c} · Open: {o}", tune_none: "not set", tune_cad: "Not set: using the centre calibration above.", tune_saved: "Position saved", tune_cleared: "Back to the default positions", pulse: "servo", read: "Servo {deg}° ({us} µs) · slats ≈ {slat}° · ≈ {pct}% open", past_closed: "past the closed end", past_open: "past the open end", read_note: "Worked out from the signal sent (the servo has no position sensor).", tune_old: "This lamp runs firmware {fw}. Update it to 1.2.0 or newer to tune the servo positions.",
      angle: "angle",
      nav_flash: "Set up a new lamp",
      fl_title: "Set up a new lamp", fl_sub: "Put the lamp's program on its ESP32 board right from this browser. No Arduino, no command window.",
      fl_ver: "Program version",
      fl_s1_t: "Plug the ESP32 into this computer", fl_s1_p: "Use a USB cable that carries data (some cheap cables only charge). For a finished lamp: unplug the lamp's power, take off the top lid, and plug into the USB port on the ESP32 board.",
      fl_s2_t: "Install the program", fl_s2_p: "Click the button below, choose the port that appears (for example \"USB Serial\", \"CP2102\" or \"CH340\"), then click Connect and Install. It takes about a minute.",
      fl_btn: "Install the lamp program",
      fl_unsupported: "This browser can't install programs. Open this page in Google Chrome or Microsoft Edge on a computer (not a phone).",
      fl_notallowed: "Installing only works from the Prism Lamp app on this computer (a localhost address). Open http://localhost:8080/flash on the computer where the app runs.",
      fl_erase: "If asked \"Erase device\": tick it for a new board or a fresh start. Leave it unticked when updating a lamp, so its Wi-Fi, name and servo positions are kept.",
      fl_noport: "No port shows up? Try another USB cable or another USB socket. On Windows, boards with a CH340 chip need a driver: the message that appears links to it.",
      fl_s3_t: "Unplug, then power the lamp", fl_s3_p: "Unplug the USB cable from the computer. Put the lamp back together and plug in its USB-C charger.",
      fl_s4_t: "Connect it to your home Wi-Fi", fl_s4_p: "On your phone, join the \"PrismLamp-xxxx\" network (password prismlamp). A setup page opens by itself: pick your home Wi-Fi (2.4 GHz), type its password, name the lamp, and press Save and connect. Within a minute the lamp appears on the control page.",
      fl_to_app: "Go to the control page",
    },
  };

  function get() {
    try { const v = localStorage.getItem("prism-lang"); if (v === "id" || v === "en") return v; } catch (_) { /* storage blocked */ }
    return (navigator.language || "id").toLowerCase().startsWith("id") ? "id" : "en";
  }
  let lang = get();

  function t(key) { return (T[lang] && T[lang][key]) || T.en[key] || key; }

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }

  function set(l) {
    lang = l;
    try { localStorage.setItem("prism-lang", l); } catch (_) { /* storage blocked */ }
    apply();
    document.dispatchEvent(new CustomEvent("langchange"));
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest(".lang button");
    if (b) set(b.dataset.lang);
  });

  window.I18N = { t, apply, set, get lang() { return lang; } };
  document.addEventListener("DOMContentLoaded", () => apply());
})();

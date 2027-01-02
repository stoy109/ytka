# 🎤 YTKA v2 (YouTube Karaoke App)

![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?style=for-the-badge&logo=tauri&logoColor=black)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Rust](https://img.shields.io/badge/Rust-Backend-000000?style=for-the-badge&logo=rust&logoColor=white)
![Maintenance](https://img.shields.io/badge/Maintenance-Mood--Based-red?style=for-the-badge)

<p align="center">
  <b>Select Language / Pilih Bahasa:</b><br>
  <a href="#-english-version">🇬🇧 English Version</a> |
  <a href="#-versi-bahasa-indonesia">🇮🇩 Versi Bahasa Indonesia</a>
</p>

---

## 🇬🇧 English Version

### 🤷‍♂️ What is this?
YTKA v2 is a lightweight **Tauri v2** dual-screen karaoke app rebuilt from scratch — no Electron bloat, cleaner UI, and **real-time Karaoke ↔ Original Vocal switching**.

The concept stays simple:
1. **Screen 1 (PC/Laptop):** Search songs, manage the queue, and flip **Karaoke ↔ Vocal** in one click (or press `V`).
2. **Screen 2 (TV/Projector):** Clean fullscreen karaoke stage synced in real time via Tauri multi-window IPC.
3. **Dual-Video Vocal Switch:** Type a song once — the Rust backend searches YouTube for both the **Karaoke (No Vocal)** track and the **Original Audio/MV**, pairs them automatically, plays both in sync, and remembers your **Sync Offset** locally.

### ⌨️ Shortcuts
- `Space` — Play / Pause both videos
- `V` — Instant flip **Karaoke ↔ Original Vocal**
- `G` — Toggle soft Vocal Guide blend
- `[` / `]` — Nudge Original video sync offset (`±50ms`)
- `←` / `→` — Seek `-5s` / `+5s`
- `P` — Cast to TV / Remote mode
- `/` — Focus search bar

### 📥 For Regular Users
1. Go to the **[Releases](../../releases)** page (or trigger the **Release Build** workflow in Actions to grab the latest artifact).
2. **Download:**
   * **Windows:** `.exe` (NSIS Setup) or `.msi`
   * **Linux:** `.AppImage` (`chmod +x YTKA_*.AppImage && ./YTKA_*.AppImage`) or `.deb`
3. Run and sing. Try not to break the glass.

### 💻 For Developers
Prerequisites: Node.js 22+, Rust (`rustup`), and [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/stoy109/ytka.git
cd ytka

# Install JS dependencies
npm install

# Run Tauri v2 in dev mode
npm run tauri:dev

# Build native production installers
npm run tauri:build
```

---

## 🇮🇩 Versi Bahasa Indonesia

### 🤷‍♂️ Apaan Tuh?
YTKA v2 adalah aplikasi karaoke dual-screen berbasis **Tauri v2 + Rust** yang di-rebuild dari nol biar lebih ringan dari Electron, tampilannya lebih bersih, dan sekarang punya fitur **switch Karaoke ↔ Vocal Asli**.

Intinya:
1. **Layar 1 (Laptop):** Cari lagu, atur antrean, dan switch **Karaoke ↔ Vocal** sekali klik (atau pencet `V`) pas lupa nada.
2. **Layar 2 (TV/Proyektor):** Tampilan panggung fullscreen buat nyanyi bareng, otomatis buka di layar eksternal lewat tombol **Cast to TV**.
3. **Dual-Video Auto-Pair:** Cukup ketik judul lagu sekali (nggak perlu ketik "karaoke") — backend Rust otomatis nyari versi **Karaoke** + **Original Audio**, memutar keduanya sinkron, dan menyimpan **Sync Offset** secara lokal.

### 📥 Buat User Biasa
1. Ke tab **[Releases](../../releases)** (atau klik **Run workflow** di tab **Actions → Release Build** buat langsung bikin & download installer terbaru).
2. **Download:**
   * **Windows:** file `.exe` (`Setup`) atau `.msi`
   * **Linux:** file `.AppImage` (`chmod +x YTKA_*.AppImage && ./YTKA_*.AppImage`) atau `.deb`
3. Install, colok HDMI ke TV, nyanyi. Jangan fals.

### 💻 Buat Developer
Syarat: Node.js 22+, Rust (`rustup`), dan dependency sistem Tauri v2.

```bash
git clone https://github.com/stoy109/ytka.git
cd ytka

# Install dependencies
npm install

# Jalanin mode dev Tauri
npm run tauri:dev

# Build installer production
npm run tauri:build
```

---

<p align="center">
Made with 🎤, 🦀 Tauri v2, & React.
</p>

# Alur GitHub (fork)

`origin` = fork kamu, `upstream` = repo kelompok.

## Setelah klik "Sync fork" di GitHub
Sync fork hanya memperbarui fork di GitHub. Laptop belum berubah sampai kamu pull.

Pertama kali:
```bash
git clone https://github.com/USERNAME-KAMU/metro-frozen-food.git
cd metro-frozen-food
```
Berikutnya:
```bash
git switch main
git pull origin main
git log --oneline -10      # lihat perubahan yang masuk
```

## Mengirim perubahanmu
```bash
git switch -c feat/ai-checklist
# salin folder ai-service yang baru ke root repo (timpa yang lama)
cd ai-service
python -m pytest
cd ..
git status                 # hanya file ai-service; TIDAK ada .env atau .venv
git add ai-service
git commit -m "feat(ai): intent model, web data sync, evaluation, telegram bot"
git push -u origin feat/ai-checklist
```
Lalu buka fork di GitHub, klik "Compare & pull request" ke `main` repo kelompok, minta satu FS mereview.

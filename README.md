# سیب

حسابداری ساده حجره میدان میوه و تره‌بار. برنامه فارسی و راست‌به‌چپ است، تاریخ‌ها شمسی‌اند، و در تولید یک سرویس NestJS هم API را جواب می‌دهد و هم نسخه ساخته‌شده Angular را سرو می‌کند. داده در PostgreSQL می‌ماند.

اولین بالا آمدن، اگر پایگاه خالی باشد، داده نمونه «حجره برادران احمدی» ساخته می‌شود. از تنظیمات می‌توان آن را پاک کرد یا دوباره برگرداند.

## پیش‌نیاز

- Node.js ۲۲ یا جدیدتر برای توسعه بدون داکر
- PostgreSQL ۱۶، یا Docker همراه با افزونه Compose

## متغیرهای محیط

از روی نمونه بساز:

```bash
cp .env.example .env
```

| متغیر | پیش‌فرض Compose | نقش |
| --- | --- | --- |
| `POSTGRES_USER` | `sib` | کاربر PostgreSQL |
| `POSTGRES_PASSWORD` | `sib` | رمز همان کاربر. در Portainer عوضش کن |
| `POSTGRES_DB` | `sib` | نام پایگاه |
| `SIB_PORT` | `8085` | پورت میزبان. داخل کانتینر برنامه همیشه ۳۰۰۰ است. `8080` مال استک `erfan-site` است |
| `DATABASE_URL` | — | فقط توسعه محلی بیرون از داکر. Compose این را نمی‌خواند و آدرس را با میزبان `db` می‌سازد |

رمز را ساده نگه دار و داخل آن `@`، `:`، `/` یا `#` نگذار، مگر اینکه همان نویسه‌ها را در `DATABASE_URL` به‌صورت کدشده بنویسی. فایل `.env` را وارد گیت نکن.

## توسعه محلی

پایگاه و کاربر را یک‌بار بساز. رمز باید با `.env` یکی باشد:

```bash
sudo -u postgres psql -c "CREATE ROLE sib LOGIN PASSWORD 'sib';"
sudo -u postgres psql -c "CREATE DATABASE sib OWNER sib;"
```

سپس:

```bash
npm install
npm test
npm run build
npm start
```

برنامه روی `http://127.0.0.1:3000` باز می‌شود. مهاجرت‌ها هنگام `npm run build`، اگر `DATABASE_URL` تنظیم شده باشد، اعمال می‌شوند. اجرای دوباره سرور مهاجرت تکراری را رد می‌کند.

برای کار روزمره دو فرآیند کافی است:

```bash
npm run dev:server
npm run start -w client
```

`ng serve` درخواست‌های `/api` را به درگاه ۳۰۰۰ پروکسی می‌کند. نصب PWA و سرویس‌ورکر فقط در بیلد تولید، یعنی همان `npm start`، فعال‌اند.

`npm run lint` کد سرور را با oxlint بررسی می‌کند. `npm test` فرمول صافی را بدون پایگاه اجرا می‌کند.

## استقرار روی سرور لینوکس

Docker و افزونه Compose را نصب کن، مخزن را بگیر و در پوشه پروژه:

```bash
cp .env.example .env
# POSTGRES_PASSWORD را در .env عوض کن
docker compose up -d --build
```

Compose این‌ها را بالا می‌آورد:

- `db`: تصویر `postgres:16` با والیوم پایدار `sib_pgdata`
- `app`: همین مخزن را می‌سازد، صبر می‌کند تا پایگاه آماده شود، مهاجرت را اجرا می‌کند و برنامه را روی پورت میزبان `8085` (یا `SIB_PORT`) منتشر می‌کند

وضعیت را با `docker compose ps` ببین. سلامت برنامه مسیر `GET /api/health` است. داده پایگاه با حذف کانتینر از بین نمی‌رود؛ والیوم را با `docker compose down -v` پاک نکن مگر اینکه عمداً همه‌چیز را بخواهی دور بریزی.

به‌روزرسانی بعد از `git pull`:

```bash
docker compose up -d --build
```

## پروکسی معکوس و HTTPS

نصب PWA روی گوشی به HTTPS نیاز دارد. `localhost` استثناست. درگاه برنامه را مستقیم به اینترنت نده. برای استک، پروکسی را به `127.0.0.1:8085` بفرست. اگر برنامه را با `npm start` روی خود ماشین اجرا کرده‌ای، همان مقصد `127.0.0.1:3000` است.

نمونه Caddy برای استک Portainer، در فایلی مثل `/etc/caddy/Caddyfile`:

```
sib.example.com {
	reverse_proxy 127.0.0.1:8085
}
```

Caddy گواهی را خودش می‌گیرد. اگر Nginx استفاده می‌کنی، `proxy_pass http://127.0.0.1:8085;` همراه با `proxy_set_header Host` و `X-Forwarded-Proto` کافی است. برنامه کوکی نشست جداگانه‌ای ندارد و درخواست‌های تغییر داده را از مبدأ دیگری قبول نمی‌کند، پس سایت را داخل iframe دامنه دیگر نگذار.

## نصب در Portainer (استک جدید)

این استک کنار `erfan-site` می‌نشیند و پورت `8080` را نمی‌گیرد. پیش‌فرض میزبان `8085` است.

1. در Portainer برو به Stacks و Add stack.
2. نام استک را بگذار، مثلاً `sib`.
3. روش ساخت را Repository بگذار.
4. Repository URL را بگذار: `https://github.com/ErfanRaoofi/sib-prj`
5. Compose path را بگذار: `docker-compose.yml`
6. فایل `.env` روی سرور لازم نیست. اگر خواستی رمز یا پورت را عوض کنی، در Environment variables همین نام‌ها را بده: `POSTGRES_USER`، `POSTGRES_PASSWORD`، `POSTGRES_DB`، `SIB_PORT`. بدون آن‌ها کاربر و پایگاه `sib`، رمز `sib`، و پورت `8085` استفاده می‌شود.
7. Deploy the stack را بزن. سرویس `app` با `pull_policy: build` از روی همین مخزن ساخته می‌شود.
8. بعد از هر commit، در همان استک Pull and redeploy را بزن تا ایمیج دوباره ساخته شود.
9. برنامه روی `http://<ip-سرور>:8085` بالا می‌آید. سلامت آن `GET /api/health` است.
10. برای نصب PWA یک نام دامنه و HTTPS بگذار و پروکسی را به `127.0.0.1:8085` برگردان. داده PostgreSQL در والیوم `sib_pgdata` می‌ماند.

## پشتیبان پایگاه

خروجی فشرده:

```bash
docker compose exec -T db pg_dump -U sib -d sib | gzip > sib-$(date +%F).sql.gz
```

بازگرداندن، روی پایگاهی که می‌خواهی جایگزین شود:

```bash
gunzip -c sib-2026-12-13.sql.gz | docker compose exec -T db psql -U sib -d sib
```

از داخل خود برنامه هم می‌توانی پشتیبان JSON بگیری و بعداً وارد کنی. آن فایل جای `pg_dump` را برای بازیابی کامل سرور نمی‌گیرد؛ هر دو را نگه دار.

اگر بخواهی از روی میزبان با `psql` وصل شوی، در `docker-compose.yml` برای سرویس `db` این را اضافه کن و فقط به رابط محلی محدودش کن:

```yaml
ports:
  - "127.0.0.1:5432:5432"
```

## راهنمای ادامه توسعه

جزئیات معماری، قواعد صافی و فاکتور، و روش افزودن مهاجرت در `.cursor/skills/sib-project/SKILL.md` است.

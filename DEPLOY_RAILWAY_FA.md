# استقرار آتریه روی Railway

این نسخه روی Node.js اجرا می‌شود (نه Cloudflare). دیتابیس SQLite و فایل‌های آپلودی هر دو داخل یک Volume ذخیره می‌شوند و ورود با ایمیل و رمز عبور است.

## مراحل

1. پروژه را در یک مخزن GitHub (ترجیحاً خصوصی) قرار دهید.
2. در Railway: New Project ← Deploy from GitHub repo ← همین مخزن. Railway فایل `Dockerfile` را خودکار پیدا می‌کند.
3. در سرویس: Settings ← Volumes ← Add Volume، با Mount Path برابر `/data`.
4. در تب Variables این دو متغیر را اضافه کنید:
   - `SESSION_SECRET`: یک رشته تصادفی بلند (مثلاً خروجی `openssl rand -base64 32`).
   - `ADMIN_EMAIL`: ایمیل خودتان. تا وقتی هیچ کاربری وجود ندارد فقط همین ایمیل می‌تواند ثبت‌نام کند و مدیر شود.
5. Settings ← Networking ← Generate Domain.
6. آدرس را باز کنید و با `ADMIN_EMAIL` ثبت‌نام کنید. اولین حساب مدیر می‌شود. بعدی‌ها «در انتظار تأیید» می‌مانند تا مدیر از بخش «مدیریت اعضا» فعالشان کند.

## نکته‌ها

- فقط یک replica اجرا کنید (SQLite روی یک Volume).
- بدون Volume، با هر deploy همه داده و فایل‌ها پاک می‌شوند.
- از Volume نسخه پشتیبان بگیرید (Railway ← Volume ← Backups).
- داده‌های سایت قبلی (کاربران، پروژه‌ها، عکس‌ها) منتقل نمی‌شوند و دیتابیس خالی شروع می‌شود.
- اجرای محلی: `pnpm install` سپس `pnpm dev`؛ داده‌ها در پوشه `data/` ذخیره می‌شوند.
- متغیر اختیاری `COOKIE_SECURE=false` فقط برای تست روی http است.

# หางานกรุงเทพ

เว็บรวมงานในกรุงเทพ ใช้ Next.js + Supabase + Vercel มีหน้าภาพรวมสำหรับ admin ที่ `/admin`

## ทำอะไรได้บ้าง
- **ดึงงานวันละครั้ง** ตอนตี 3 เวลาไทย จาก Jooble (ใช้โควตาไม่เกิน 20 ครั้ง) และจากหน้ารับสมัครของบริษัทที่ใช้ Greenhouse / Lever / Workable (ไม่เสียโควตา)
- **หน้าค้นของผู้ใช้** (`/`) แสดงงานจากฐานข้อมูล และมีปุ่ม "ค้นสดจาก Jooble" (ใช้โควตาส่วนของผู้ใช้ วันละ 52 ครั้ง)
- **หน้า `/admin`** เปิดได้เฉพาะอีเมลใน `ADMIN_EMAIL` คนอื่นจะเห็นหน้า 404 และไม่มีลิงก์ไปหน้านี้จากหน้าไหนเลย
  - กล่อง A: งานในระบบเรา (นับจากฐานข้อมูล)
  - กล่อง B: ปุ่มเช็กตัวเลขสดจาก Jooble (ใช้ 9 ครั้ง ทุกครั้งต้องเว้นกัน 30 นาที กดได้วันละไม่เกิน 2 ครั้ง)
  - กล่อง C: แหล่งที่ต้องขออนุญาตก่อน (JobThai / JobsDB / JobTopGun) **ระบบไม่เข้าเว็บเหล่านี้เลย** ตัวเลขมาจากที่กรอกเองเท่านั้น

## แบ่งโควตา Jooble (วันละ 100 ครั้ง นับวันตามเวลาไทย)
| ใช้ทำอะไร | ครั้ง/วัน |
|---|---|
| cron ดึงงาน | 20 |
| admin เช็กสด (ครั้งละ 9 วันละไม่เกิน 2 ครั้ง) | 18 |
| ผู้ใช้ค้นสด | 52 |
| เผื่อไว้ | 10 |

## ตั้งค่าครั้งแรก
1. **Supabase**: สร้างโปรเจกต์ใหม่ เปิด SQL Editor แล้ววางเนื้อหาไฟล์ `supabase/migrations/001_init.sql` ลงไป จากนั้นกด Run
2. **Supabase > Authentication > URL Configuration**: ใส่ Site URL เป็นโดเมนของเว็บ และเพิ่ม `https://<โดเมน>/auth/callback` ใน Redirect URLs
3. **Jooble**: ขอ API key ฟรีที่ jooble.org/api/about
4. **Vercel**: นำ repo นี้ขึ้น Vercel แล้วใส่ค่าใน Settings > Environment Variables ตามรายการใน `.env.example`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` หาได้ที่ Supabase > Project Settings > API
   - `ADMIN_EMAIL` คืออีเมลของคุณ
   - `CRON_SECRET` เป็นข้อความสุ่มยาวๆ อะไรก็ได้ (Vercel จะใช้ค่านี้ตอนเรียก cron ให้เอง)
5. เปิดหน้า `/login` ใส่อีเมล admin กดลิงก์ในอีเมล แล้วพิมพ์ `/admin` ต่อท้ายโดเมนเอง

**เพิ่มหน้ารับสมัครบริษัท:** ใน Supabase > Table Editor > `company_sources` เพิ่มแถวที่มีชื่อบริษัท, `ats` (greenhouse / lever / workable) และ `slug` (ชื่อบริษัทในลิงก์ เช่น `boards.greenhouse.io/<slug>`)

## สำหรับนักพัฒนา
```bash
npm install
npm test          # เทสต์ทั้งหมด (ใช้ Postgres ในหน่วยความจำ + Jooble ปลอม ไม่เสียโควตาจริง)
npm run typecheck
npm run build
```
ภาพหน้าจอมือถือจากเทสต์จะถูกบันทึกไว้ใน `test-results/`

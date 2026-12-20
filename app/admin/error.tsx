'use client';

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="admin">
      <section className="box">
        <h2>โหลดข้อมูลไม่สำเร็จ</h2>
        <p>ติดต่อฐานข้อมูลไม่ได้ชั่วคราว ลองใหม่อีกครั้ง</p>
        <button className="btn" onClick={reset}>ลองใหม่</button>
      </section>
    </main>
  );
}

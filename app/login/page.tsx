import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <main className="home">
      <h1>เข้าสู่ระบบ</h1>
      <p className="muted">ใส่อีเมล แล้วเราจะส่งลิงก์ล็อกอินไปให้ (ไม่ต้องตั้งรหัสผ่าน)</p>
      <LoginForm />
    </main>
  );
}

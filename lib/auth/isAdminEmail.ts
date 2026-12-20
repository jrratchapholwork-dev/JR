/** เทียบอีเมลแบบตัดช่องว่าง + ตัวพิมพ์เล็กทั้งหมด ถ้าไม่ได้ตั้ง ADMIN_EMAIL = ไม่มีใครเป็น admin */
export function isAdminEmail(email: string | null | undefined, adminEmail: string | undefined): boolean {
  const want = (adminEmail ?? '').trim().toLowerCase();
  const have = (email ?? '').trim().toLowerCase();
  return want.length > 0 && have.length > 0 && want === have;
}

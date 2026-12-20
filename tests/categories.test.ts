// เทสต์ 3: การจัดสายงาน
import { describe, test, expect } from 'vitest';
import { categorize } from '@/lib/jobs/categories';

describe('จัดสายงาน', () => {
  test.each([
    ['Digital Marketing Executive', 'การตลาด'],
    ['เจ้าหน้าที่การตลาดออนไลน์', 'การตลาด'],
    ['Content Creator', 'การตลาด'],
    ['Admin Officer', 'แอดมิน/ธุรการ'],
    ['เจ้าหน้าที่ธุรการ', 'แอดมิน/ธุรการ'],
    ['Sales Executive', 'ขาย'],
    ['พนักงานขายหน้าร้าน', 'ขาย'],
    ['Senior Accountant', 'บัญชี/การเงิน'],
    ['พนักงานบัญชี', 'บัญชี/การเงิน'],
    ['HR Officer', 'HR'],
    ['เจ้าหน้าที่ทรัพยากรบุคคล', 'HR'],
    ['Recruiter', 'HR'],
    ['Software Developer', 'IT/เทค'],
    ['โปรแกรมเมอร์', 'IT/เทค'],
    ['IT Support', 'IT/เทค'],
    ['Customer Service Representative', 'บริการลูกค้า'],
    ['พนักงานคอลเซ็นเตอร์', 'บริการลูกค้า'],
    ['Warehouse Supervisor', 'โลจิสติกส์'],
    ['พนักงานคลังสินค้า', 'โลจิสติกส์'],
    ['เชฟ', 'อื่นๆ'],
    ['Nurse', 'อื่นๆ'],
    ['', 'อื่นๆ'],
  ])('%s -> %s', (title, cat) => {
    expect(categorize(title)).toBe(cat);
  });

  test('ชื่อที่เข้าได้หลายกลุ่ม ใช้ลำดับตายตัว', () => {
    expect(categorize('IT Sales')).toBe('IT/เทค');
    expect(categorize('Marketing Admin')).toBe('การตลาด');
    expect(categorize('HR Admin')).toBe('HR');
    expect(categorize('Sales Admin')).toBe('ขาย');
    expect(categorize('Accounting Assistant')).toBe('บัญชี/การเงิน');
  });

  test('คำสั้นไม่จับผิดคำ (hr ใน chrome, it ใน with/kitchen)', () => {
    expect(categorize('Chrome Plating Worker')).toBe('อื่นๆ');
    expect(categorize('Kitchen Helper')).toBe('อื่นๆ');
    expect(categorize('Cook with experience')).toBe('อื่นๆ');
    expect(categorize('Wholesale Buyer')).toBe('อื่นๆ');
  });

  test('ตัวพิมพ์เล็กใหญ่ไม่มีผล', () => {
    expect(categorize('SALES MANAGER')).toBe('ขาย');
    expect(categorize('it manager')).toBe('IT/เทค');
  });
});

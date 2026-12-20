// จัดสายงานจากคำในชื่อตำแหน่ง (ไทย + อังกฤษ)
// ลำดับสำคัญ: ถ้าเข้าได้หลายกลุ่ม ใช้กลุ่มแรกที่ตรง (เช่น "IT Sales" = IT/เทค, "Marketing Admin" = การตลาด)

export const CATEGORIES = [
  'การตลาด', 'แอดมิน/ธุรการ', 'ขาย', 'บัญชี/การเงิน', 'HR', 'IT/เทค', 'บริการลูกค้า', 'โลจิสติกส์', 'อื่นๆ',
] as const;
export type Category = (typeof CATEGORIES)[number];
export const OTHER: Category = 'อื่นๆ';

type Rule = { category: Category; en: string[]; th: string[] };

// คำอังกฤษเทียบแบบ "ทั้งคำ" (กัน hr ใน chrome, it ใน with) / คำไทยเทียบแบบ "มีอยู่ในข้อความ"
export const CATEGORY_RULES: Rule[] = [
  {
    category: 'IT/เทค',
    en: ['it', 'developer', 'programmer', 'software', 'frontend', 'front-end', 'backend', 'back-end',
      'fullstack', 'full-stack', 'full stack', 'devops', 'data engineer', 'data scientist', 'data analyst',
      'qa', 'tester', 'network', 'system administrator', 'sysadmin', 'cybersecurity', 'security engineer',
      'cloud', 'mobile developer', 'web developer', 'ux', 'ui', 'machine learning', 'ai engineer', 'helpdesk',
      'help desk', 'it support', 'technical support', 'sre', 'database', 'dba', 'erp', 'sap'],
    th: ['โปรแกรมเมอร์', 'นักพัฒนา', 'ไอที', 'วิศวกรซอฟต์แวร์', 'คอมพิวเตอร์', 'ระบบเครือข่าย', 'ซอฟต์แวร์'],
  },
  {
    category: 'บัญชี/การเงิน',
    en: ['accountant', 'accounting', 'accounts', 'finance', 'financial', 'auditor', 'audit', 'tax',
      'treasury', 'bookkeeper', 'payroll', 'controller', 'cfo', 'ap', 'ar', 'billing', 'credit analyst'],
    th: ['บัญชี', 'การเงิน', 'ตรวจสอบภายใน', 'ภาษี', 'เงินเดือน', 'สมุห์บัญชี'],
  },
  {
    category: 'HR',
    en: ['hr', 'human resources', 'human resource', 'recruiter', 'recruitment', 'talent acquisition',
      'hrbp', 'people partner', 'compensation', 'training officer', 'learning and development'],
    th: ['ทรัพยากรบุคคล', 'บุคคล', 'สรรหา', 'ฝ่ายบุคคล'],
  },
  {
    category: 'การตลาด',
    en: ['marketing', 'marketer', 'digital marketing', 'content', 'seo', 'sem', 'social media', 'brand',
      'branding', 'pr', 'public relations', 'copywriter', 'creative', 'growth', 'crm', 'media buyer',
      'influencer', 'campaign', 'graphic designer', 'community manager'],
    th: ['การตลาด', 'คอนเทนต์', 'โฆษณา', 'ประชาสัมพันธ์', 'แบรนด์', 'ออนไลน์มาร์เก็ตติ้ง', 'กราฟิก'],
  },
  {
    category: 'ขาย',
    en: ['sales', 'sale', 'salesperson', 'account executive', 'business development', 'telesales',
      'key account', 'account manager', 'sales executive', 'merchandiser', 'retail'],
    th: ['ขาย', 'พนักงานขาย', 'เซลล์', 'ฝ่ายขาย', 'ตัวแทนขาย'],
  },
  {
    category: 'บริการลูกค้า',
    en: ['customer service', 'customer support', 'call center', 'call centre', 'contact center',
      'customer success', 'customer care', 'front desk', 'receptionist', 'guest relations', 'cashier'],
    th: ['บริการลูกค้า', 'คอลเซ็นเตอร์', 'ลูกค้าสัมพันธ์', 'ต้อนรับ', 'แคชเชียร์'],
  },
  {
    category: 'โลจิสติกส์',
    en: ['logistics', 'logistic', 'warehouse', 'supply chain', 'shipping', 'driver', 'delivery',
      'inventory', 'procurement', 'purchasing', 'import', 'export', 'freight', 'transport', 'stock'],
    th: ['โลจิสติกส์', 'คลังสินค้า', 'ขนส่ง', 'จัดซื้อ', 'พนักงานขับรถ', 'ส่งของ', 'สต็อก', 'ชิปปิ้ง'],
  },
  {
    category: 'แอดมิน/ธุรการ',
    en: ['admin', 'administrator', 'administrative', 'administration', 'office', 'secretary',
      'assistant', 'clerk', 'coordinator', 'data entry', 'document controller'],
    th: ['ธุรการ', 'แอดมิน', 'เลขานุการ', 'ผู้ช่วย', 'เอกสาร', 'คีย์ข้อมูล', 'ประสานงาน'],
  },
];

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ทั้งคำ = ข้างหน้า/ข้างหลังไม่ใช่ตัวอักษร/ตัวเลขอังกฤษ
const compiled = CATEGORY_RULES.map((r) => ({
  category: r.category,
  en: r.en.map((w) => new RegExp(`(^|[^a-z0-9])${escapeRegex(w).replace(/ /g, '[\\s\\-_/]+')}($|[^a-z0-9])`, 'i')),
  th: r.th,
}));

export function categorize(title: string | null | undefined): Category {
  const t = (title ?? '').normalize('NFC').toLowerCase();
  if (!t.trim()) return OTHER;
  for (const r of compiled) {
    if (r.en.some((re) => re.test(t))) return r.category;
    if (r.th.some((w) => t.includes(w))) return r.category;
  }
  return OTHER;
}

// คำค้นที่ใช้ถาม Jooble ตอน "เช็กสด" (1 คำต่อสายงาน = 1 ครั้ง) ไม่รวม "อื่นๆ"
export const LIVE_CHECK_KEYWORDS: { category: Exclude<Category, 'อื่นๆ'>; keywords: string }[] = [
  { category: 'การตลาด', keywords: 'marketing' },
  { category: 'แอดมิน/ธุรการ', keywords: 'admin' },
  { category: 'ขาย', keywords: 'sales' },
  { category: 'บัญชี/การเงิน', keywords: 'accounting' },
  { category: 'HR', keywords: 'HR' },
  { category: 'IT/เทค', keywords: 'IT' },
  { category: 'บริการลูกค้า', keywords: 'customer service' },
  { category: 'โลจิสติกส์', keywords: 'logistics' },
];

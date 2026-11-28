
import { FeeStructure, GradeLevel, SchoolBankAccountConfig, GradingCriterion } from './types';

export const SSS_STREAMS = ['Science', 'Art', 'Commercial'] as const;
export type SssStream = typeof SSS_STREAMS[number];
export const SSS_BASE_CLASSES = ['SS 1', 'SS 2', 'SS 3'] as const;

export const INITIAL_FEES: FeeStructure = {
  'Crèche': 22000,
  'crèche': 22000,
  'Prenursery 1': 23000,
  'prenursery 1': 23000,
  'Pre-Nursery 1': 23000,
  'Prenursery 2': 25000,
  'prenursery 2': 25000,
  'Pre-Nursery 2': 25000,
  'Nursery 1': 26000,
  'nursery 1': 26000,
  'Nursery 2': 28000,
  'nursery 2': 28000,
  'Basic 1': 30000,
  'basic 1': 30000,
  'Basic 2': 32000,
  'basic 2': 32000,
  'Basic 3': 34000,
  'basic 3': 34000,
  'Basic 4': 34000,
  'basic 4': 34000,
  'Basic 5': 53000,
  'basic 5': 53000,
  'JSS 1': 50000,
  'JSS1': 50000,
  'jss1': 50000,
  'JSS 2': 52000,
  'JSS2': 52000,
  'jss2': 52000,
  'JSS 3': 52000,
  'JSS3': 52000,
  'jss3': 52000,
  'SS 1 (Science)': 60000,
  'SS1 (Science)': 60000,
  'ss 1 (science)': 60000,
  'ss1 (science)': 60000,
  'SS 1 (Art)': 57000,
  'SS1 (Art)': 57000,
  'ss 1 (art)': 57000,
  'ss1 (art)': 57000,
  'SS 1 (Commercial)': 57000,
  'SS1 (Commercial)': 57000,
  'ss 1 (commercial)': 57000,
  'ss1 (commercial)': 57000,
  'SS 2 (Science)': 65000,
  'SS2 (Science)': 65000,
  'ss 2 (science)': 65000,
  'ss2(science)': 65000,
  'SS 2 (Art)': 60000,
  'SS2 (Art)': 60000,
  'ss 2 (art)': 60000,
  'ss2 (art)': 60000,
  'SS 2 (Commercial)': 60000,
  'SS2 (Commercial)': 60000,
  'ss 2 (commercial)': 60000,
  'ss2 (commercial)': 60000,
  'SS 3 (Science)': 67000,
  'SS3 (Science)': 67000,
  'ss 3 (science)': 67000,
  'ss3(science)': 67000,
  'SS 3 (Art)': 62000,
  'SS3 (Art)': 62000,
  'ss 3 (art)': 62000,
  'ss3 (art)': 62000,
  'SS 3 (Commercial)': 62000,
  'SS3 (Commercial)': 62000,
  'ss 3 (commercial)': 62000,
  'ss3 (commercial)': 62000,
  // Legacy fallback mappings for older student records
  'SS 1 (Commerce and Arts)': 57000,
  'SS 1 (Commerce & Arts)': 57000,
  'SS1 (Commerce and Arts)': 57000,
  'ss1 (commerce and arts)': 57000,
  'SS 2 (Commerce and Arts)': 60000,
  'SS 2 (Commerce & Arts)': 60000,
  'SS2 (Commerce and Arts)': 60000,
  'ss2(commerce and arts)': 60000,
  'SS 3 (Commerce and Arts)': 62000,
  'SS 3 (Commerce & Arts)': 62000,
  'SS3 (Commerce and Arts)': 62000,
  'ss3(commerce and arts)': 62000,
  'KG 1': 22000,
  'KG 2': 23000,
  'Primary 1': 30000,
  'Primary 2': 32000,
  'Primary 3': 34000,
  'Primary 4': 34000,
  'Primary 5': 53000,
  'SSS 1': 60000,
  'SSS 2': 65000,
  'SSS 3': 67000,
};

export const GRADE_GROUPS = [
  { name: 'Crèche & Prenursery', levels: ['Crèche', 'Prenursery 1', 'Prenursery 2'] },
  { name: 'Nursery', levels: ['Nursery 1', 'Nursery 2'] },
  { name: 'Basic (Primary)', levels: ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5'] },
  { name: 'Junior Secondary', levels: ['JSS 1', 'JSS 2', 'JSS 3'] },
  { 
    name: 'Senior Secondary', 
    levels: [
      'SS 1 (Science)', 'SS 1 (Art)', 'SS 1 (Commercial)',
      'SS 2 (Science)', 'SS 2 (Art)', 'SS 2 (Commercial)',
      'SS 3 (Science)', 'SS 3 (Art)', 'SS 3 (Commercial)'
    ] 
  },
];

export const GRADE_ORDER: GradeLevel[] = [
  'Crèche',
  'Prenursery 1',
  'Prenursery 2',
  'Nursery 1',
  'Nursery 2',
  'Basic 1',
  'Basic 2',
  'Basic 3',
  'Basic 4',
  'Basic 5',
  'JSS 1',
  'JSS 2',
  'JSS 3',
  'SS 1 (Science)',
  'SS 1 (Art)',
  'SS 1 (Commercial)',
  'SS 2 (Science)',
  'SS 2 (Art)',
  'SS 2 (Commercial)',
  'SS 3 (Science)',
  'SS 3 (Art)',
  'SS 3 (Commercial)'
];

export const expandLegacySssGrade = (grade: string): GradeLevel[] => {
  const clean = (grade || '').trim();
  const match = clean.match(/^sss?\s*([1-3])\s*\((commerce\s*(?:&|and)\s*arts?)\)$/i);
  if (match) {
    const num = match[1];
    return [`SS ${num} (Art)` as GradeLevel, `SS ${num} (Commercial)` as GradeLevel];
  }
  return clean ? [clean as GradeLevel] : [];
};

export const expandLegacySssGradesList = (grades: string[] = []): GradeLevel[] => {
  const set = new Set<GradeLevel>();
  grades.forEach(g => {
    expandLegacySssGrade(g).forEach(expanded => set.add(expanded));
  });
  return Array.from(set);
};

export const APP_STORAGE_KEY = 'gods_hand_school_v1';

export const getNextGradeLevel = (currentGrade: string): string | null => {
  if (!currentGrade) return null;
  const normalized = currentGrade.trim();

  // Preserve Senior Secondary stream on promotion (SS 1 -> SS 2 -> SS 3)
  const ssStreamMatch = normalized.match(/^sss?\s*([1-3])\s*\((.+)\)$/i);
  if (ssStreamMatch) {
    const num = parseInt(ssStreamMatch[1], 10);
    const streamRaw = ssStreamMatch[2].trim();
    if (num >= 3) return null;
    return `SS ${num + 1} (${streamRaw})`;
  }

  // Direct match in non-SSS portion of GRADE_ORDER
  const idx = GRADE_ORDER.indexOf(normalized as GradeLevel);
  if (idx !== -1) {
    if (idx < GRADE_ORDER.length - 1) {
      return GRADE_ORDER[idx + 1];
    }
    return null; // Final class
  }

  // Alias & backward compatibility checks
  if (normalized === 'Primary 1') return 'Primary 2';
  if (normalized === 'Primary 2') return 'Primary 3';
  if (normalized === 'Primary 3') return 'Primary 4';
  if (normalized === 'Primary 4') return 'Primary 5';
  if (normalized === 'Primary 5') return 'JSS 1';
  if (normalized === 'KG 1') return 'KG 2';
  if (normalized === 'KG 2') return 'Primary 1';
  if (normalized === 'Pre-Nursery 1') return 'Pre-Nursery 2';
  if (normalized === 'Pre-Nursery 2') return 'Nursery 1';
  if (normalized === 'SSS 1') return 'SSS 2';
  if (normalized === 'SSS 2') return 'SSS 3';

  return null;
};

export const DEFAULT_BANK_ACCOUNT_CONFIG: SchoolBankAccountConfig = {
  bankName: 'First Bank of Nigeria',
  accountNumber: '2041982731',
  accountName: "God's Hand International Model School",
  paymentInstructions: "Please make transfer or direct bank deposit using the child's full name and student ID in the transfer remarks, then upload the receipt proof document.",
  resultCheckerFee: 1000,
  updatedAt: new Date().toISOString(),
  updatedBy: 'School Administrator'
};

export const POPULAR_NIGERIAN_BANKS = [
  'First Bank of Nigeria',
  'Guaranty Trust Bank (GTBank)',
  'Zenith Bank',
  'Access Bank',
  'United Bank for Africa (UBA)',
  'Stanbic IBTC Bank',
  'Fidelity Bank',
  'Union Bank of Nigeria',
  'Polaris Bank',
  'Wema Bank',
  'OPay',
  'PalmPay',
  'Moniepoint MFB',
  'Kuda Microfinance Bank',
  'Sterling Bank',
  'Ecobank Nigeria',
  'First City Monument Bank (FCMB)',
  'Keystone Bank',
  'Jaiz Bank',
  'Taj Bank'
];

export const STANDARD_SUBJECTS = [
  'Mathematics',
  'English Language',
  'Basic Science & Technology',
  'Social Studies',
  'Civic Education',
  'Christian Religious Studies (CRS)',
  'Islamic Religious Studies (IRS)',
  'Agricultural Science',
  'Physical & Health Education (PHE)',
  'Computer Studies / ICT',
  'Cultural & Creative Arts (CCA)',
  'Business Studies',
  'Home Economics',
  'French',
  'Yoruba Language',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature-in-English',
  'Financial Accounting',
  'Commerce',
  'Further Mathematics',
  'Geography',
  'Technical Drawing'
];

export const DEFAULT_GRADING_CRITERIA: GradingCriterion[] = [
  { id: 'gc-1', gradeLetter: 'A1', minScore: 75, maxScore: 100, remark: 'Excellence', description: 'Exceptional academic distinction and comprehensive subject mastery', color: '#16a34a' },
  { id: 'gc-2', gradeLetter: 'B2', minScore: 70, maxScore: 74, remark: 'Very Good', description: 'High competence with strong analytical understanding', color: '#2563eb' },
  { id: 'gc-3', gradeLetter: 'B3', minScore: 65, maxScore: 69, remark: 'Good', description: 'Above average mastery with commendable dedication', color: '#0284c7' },
  { id: 'gc-4', gradeLetter: 'C4', minScore: 60, maxScore: 64, remark: 'Credit', description: 'Solid understanding and satisfactory performance', color: '#d97706' },
  { id: 'gc-5', gradeLetter: 'C5', minScore: 55, maxScore: 59, remark: 'Credit', description: 'Good foundational grasp of concepts', color: '#ca8a04' },
  { id: 'gc-6', gradeLetter: 'C6', minScore: 50, maxScore: 54, remark: 'Credit', description: 'Acceptable pass meeting core criteria', color: '#eab308' },
  { id: 'gc-7', gradeLetter: 'D7', minScore: 45, maxScore: 49, remark: 'Pass', description: 'Fair performance with room for improvement', color: '#ea580c' },
  { id: 'gc-8', gradeLetter: 'E8', minScore: 40, maxScore: 44, remark: 'Pass', description: 'Marginal pass requiring closer attention', color: '#dc2626' },
  { id: 'gc-9', gradeLetter: 'F9', minScore: 0, maxScore: 39, remark: 'Fail / Remedial', description: 'Below minimum requirement, remedial mentoring required', color: '#991b1b' },
];

export const OFFICIAL_SCHOOL_DOMAIN = 'https://www.godshandmodelschool.com';

export const getOfficialUrl = (path = '/'): string => {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${OFFICIAL_SCHOOL_DOMAIN}${cleanPath}`;
};



import { DOCTORS } from './mock-data';

type CarePath = {
  key: string;
  keywords: string[];
  likelyCondition: string;
  department: string;
  steps: string[];
  redFlags: string[];
  safeMeds: string[];
};

const CARE_PATHS: CarePath[] = [
  {
    key: 'chest-pain',
    keywords: ['chest pain', 'heart attack', 'mi', 'pressure in chest'],
    likelyCondition: 'Possible cardiac emergency',
    department: 'Cardiology',
    steps: [
      'Sit down and avoid physical activity immediately.',
      'Call emergency services if pain is severe, persistent, or radiating to arm/jaw.',
      'Do not delay care with home remedies.',
      'Proceed to nearest emergency unit for ECG and troponin evaluation.',
    ],
    redFlags: ['Severe chest pain >15 min', 'Breathlessness', 'Profuse sweating', 'Fainting'],
    safeMeds: ['Emergency treatment must be physician-led; avoid self-medication.'],
  },
  {
    key: 'respiratory',
    keywords: ['cough', 'cold', 'fever', 'breathing', 'asthma', 'wheezing', 'pneumonia'],
    likelyCondition: 'Respiratory infection / airway inflammation',
    department: 'General Medicine',
    steps: [
      'Hydrate and monitor fever and breathing pattern.',
      'Use only physician-approved symptomatic medicines.',
      'Check oxygen saturation if breathing symptoms are present.',
      'Book same-day consultation if symptoms persist beyond 48-72 hours or worsen.',
    ],
    redFlags: ['SpO2 below 94%', 'Breathing difficulty', 'Bluish lips', 'High fever not settling'],
    safeMeds: ['Paracetamol for fever (as prescribed)', 'Avoid unsupervised antibiotics'],
  },
  {
    key: 'diabetes',
    keywords: ['diabetes', 'sugar', 'hba1c', 'glucose'],
    likelyCondition: 'Glycemic control concern',
    department: 'Endocrinology',
    steps: [
      'Track fasting and post-meal glucose.',
      'Continue prescribed medication without abrupt stopping.',
      'Maintain low refined-carb diet and hydration.',
      'Book endocrinology follow-up for medication review and HbA1c plan.',
    ],
    redFlags: ['Very high sugars with vomiting', 'Confusion', 'Dehydration', 'Drowsiness'],
    safeMeds: ['Use existing prescribed antidiabetic plan only until doctor review.'],
  },
  {
    key: 'bp',
    keywords: ['blood pressure', 'hypertension', 'bp'],
    likelyCondition: 'Blood pressure management concern',
    department: 'General Medicine',
    steps: [
      'Record BP twice daily for trend, not single reading.',
      'Reduce salt and maintain regular medication schedule.',
      'Avoid self-adjusting dose.',
      'Consult physician with 3-7 day BP log.',
    ],
    redFlags: ['BP >180/120', 'Chest pain', 'Neurological deficits', 'Severe headache with vision changes'],
    safeMeds: ['Continue prescribed antihypertensives unless doctor advises otherwise.'],
  },
  {
    key: 'stomach',
    keywords: ['stomach', 'gastric', 'acidity', 'indigestion', 'abdominal pain'],
    likelyCondition: 'GI irritation / dyspepsia',
    department: 'General Medicine',
    steps: [
      'Take small frequent meals and avoid trigger foods.',
      'Hydrate and avoid lying down immediately after eating.',
      'Use only doctor-advised acid suppression medicines.',
      'Consult if pain persists or recurs frequently.',
    ],
    redFlags: ['Vomiting blood', 'Black stools', 'Severe persistent abdominal pain', 'Unintentional weight loss'],
    safeMeds: ['Doctor-advised PPI/antacid only; avoid overuse.'],
  },
];

function getDepartmentDoctors(department: string): string[] {
  return DOCTORS.filter((d) => d.department === department).map((d) => d.name).slice(0, 3);
}

export function buildDeterministicPatientFallback(message: string): string {
  const lower = message.toLowerCase();
  const matched = CARE_PATHS.find((p) => p.keywords.some((k) => lower.includes(k)));

  const path = matched ?? {
    key: 'generic',
    likelyCondition: 'General health concern',
    department: 'General Medicine',
    steps: [
      'Track key symptoms and duration clearly.',
      'Avoid self-medication beyond basic physician-approved symptom relief.',
      'Maintain hydration, nutrition, and rest.',
      'Book consultation for personalized evaluation.',
    ],
    redFlags: ['Breathing difficulty', 'Chest pain', 'Confusion', 'Persistent high fever'],
    safeMeds: ['Use only currently prescribed medicines until review.'],
  };

  const doctors = getDepartmentDoctors(path.department);
  const doctorText = doctors.length > 0 ? doctors.map((d) => `- ${d}`).join('\n') : '- Available doctors shown in Appointments page';

  return [
    '### Step-by-Step Care Plan',
    `- **Likely concern:** ${path.likelyCondition}`,
    `- **Recommended consultation department:** ${path.department}`,
    '',
    '### What To Do Now',
    ...path.steps.map((s) => `- ${s}`),
    '',
    '### Safe Medication Direction',
    ...path.safeMeds.map((m) => `- ${m}`),
    '',
    '### Emergency Red Flags',
    ...path.redFlags.map((r) => `- ${r}`),
    '',
    '### Which Doctor To Consult',
    doctorText,
    '',
    '### Appointment Process',
    '- Open **Appointments** in dashboard.',
    `- Select department: **${path.department}**.`,
    '- Choose doctor and earliest slot.',
    '- Confirm booking and keep token number ready.',
    '',
    '> This guidance is supportive and safety-first. Final diagnosis/treatment must be done by a licensed doctor.',
  ].join('\n');
}


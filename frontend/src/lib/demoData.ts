/**
 * Relative-date demo dataset mirroring supabase/seed.sql:
 * 61 medicines across 7 categories, 92 batches (64 Safe, 17 Near Expiry <= 90d, 11 Expired),
 * 4 Low Stock medicines, 6 suppliers, transactions, and simulated Email/SMS alerts.
 * Used ONLY when Supabase env vars are not yet connected (explicit Preview Mode).
 */

import type {
  AlertNotification,
  AppSettings,
  Invoice,
  Medicine,
  MedicineBatch,
  ReportLog,
  StockTransaction,
  Supplier,
  UserProfile,
} from '../types';

function isoOffset(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + 'T00:00:00');
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

const RAW_MEDS: Array<[string, string, string, string, string, string, number, number]> = [
  ['Atorvastatin', 'Lipitor', 'Cardiovascular', 'Sun Pharma', 'Tablet', '10mg', 18.5, 120],
  ['Amlodipine', 'Norvasc', 'Cardiovascular', 'Cipla', 'Tablet', '5mg', 9.2, 100],
  ['Losartan', 'Cozaar', 'Cardiovascular', 'Dr. Reddys', 'Tablet', '50mg', 14.0, 100],
  ['Metoprolol', 'Betaloc', 'Cardiovascular', 'AstraZeneca', 'Tablet', '25mg', 11.4, 90],
  ['Clopidogrel', 'Plavix', 'Cardiovascular', 'Sanofi', 'Tablet', '75mg', 22.0, 80],
  ['Rosuvastatin', 'Crestor', 'Cardiovascular', 'Lupin', 'Tablet', '10mg', 24.5, 90],
  ['Telmisartan', 'Telma', 'Cardiovascular', 'Glenmark', 'Tablet', '40mg', 16.0, 85],
  ['Enalapril', 'Vasotec', 'Cardiovascular', 'Torrent', 'Tablet', '5mg', 7.8, 80],
  ['Aspirin Cardio', 'Ecosprin', 'Cardiovascular', 'USV Pharma', 'Tablet', '75mg', 4.5, 150],
  ['Furosemide', 'Lasix', 'Cardiovascular', 'Sanofi', 'Tablet', '40mg', 6.2, 80],
  ['Amoxicillin', 'Mox', 'Antibiotic', 'Sun Pharma', 'Capsule', '500mg', 12.0, 120],
  ['Azithromycin', 'Azee', 'Antibiotic', 'Cipla', 'Tablet', '500mg', 28.0, 80],
  ['Cefixime', 'Taxim-O', 'Antibiotic', 'Alkem', 'Tablet', '200mg', 21.5, 90],
  ['Ciprofloxacin', 'Ciplox', 'Antibiotic', 'Cipla', 'Tablet', '500mg', 10.8, 100],
  ['Doxycycline', 'Doxt', 'Antibiotic', 'Dr. Reddys', 'Capsule', '100mg', 13.2, 70],
  ['Amox-Clav', 'Augmentin', 'Antibiotic', 'GSK', 'Tablet', '625mg', 34.0, 100],
  ['Levofloxacin', 'Levoflox', 'Antibiotic', 'Cipla', 'Tablet', '500mg', 19.5, 80],
  ['Metronidazole', 'Flagyl', 'Antibiotic', 'Abbott', 'Tablet', '400mg', 6.5, 110],
  ['Cefpodoxime', 'Cepodem', 'Antibiotic', 'Sun Pharma', 'Tablet', '200mg', 26.0, 75],
  ['Clindamycin', 'Dalacin-C', 'Antibiotic', 'Pfizer', 'Capsule', '300mg', 42.0, 60],
  ['Paracetamol', 'Dolo', 'Analgesic', 'Micro Labs', 'Tablet', '650mg', 3.2, 180],
  ['Ibuprofen', 'Brufen', 'Analgesic', 'Abbott', 'Tablet', '400mg', 5.4, 130],
  ['Diclofenac', 'Voveran', 'Analgesic', 'Novartis', 'Tablet', '50mg', 8.6, 100],
  ['Aceclofenac', 'Zerodol', 'Analgesic', 'Ipca', 'Tablet', '100mg', 9.8, 90],
  ['Naproxen', 'Naprosyn', 'Analgesic', 'RPG Life', 'Tablet', '500mg', 14.5, 75],
  ['Mefenamic Acid', 'Meftal', 'Analgesic', 'Blue Cross', 'Tablet', '500mg', 7.2, 95],
  ['Ketorolac', 'Ketorol-DT', 'Analgesic', 'Dr. Reddys', 'Tablet', '10mg', 12.5, 70],
  ['Etoricoxib', 'Etoshine', 'Analgesic', 'Sun Pharma', 'Tablet', '90mg', 21.0, 65],
  ['Tramadol+PCM', 'Ultracet', 'Analgesic', 'Janssen', 'Tablet', '37.5mg', 18.0, 60],
  ['Montelukast', 'Montair', 'Respiratory', 'Cipla', 'Tablet', '10mg', 17.5, 90],
  ['Cetirizine', 'Cetzine', 'Respiratory', 'GSK', 'Tablet', '10mg', 4.2, 140],
  ['Levocetirizine', 'Levocet', 'Respiratory', 'Hetero', 'Tablet', '5mg', 5.8, 120],
  ['Salbutamol Inhaler', 'Asthalin', 'Respiratory', 'Cipla', 'Inhaler', '100mcg', 145.0, 40],
  ['Budesonide Inhaler', 'Budecort', 'Respiratory', 'Cipla', 'Inhaler', '200mcg', 260.0, 35],
  ['Ambroxol Syrup', 'Mucolite', 'Respiratory', 'Dr. Reddys', 'Syrup', '100ml', 88.0, 55],
  ['Fexofenadine', 'Allegra', 'Respiratory', 'Sanofi', 'Tablet', '120mg', 23.5, 85],
  ['Dextromethorphan', 'Benadryl-DR', 'Respiratory', 'J&J', 'Syrup', '100ml', 96.0, 50],
  ['Vitamin D3', 'Uprise-D3', 'Vitamin', 'Alkem', 'Capsule', '60000IU', 38.0, 90],
  ['Vitamin B12', 'Neurobion', 'Vitamin', 'P&G Health', 'Tablet', '1500mcg', 11.5, 110],
  ['Vitamin C', 'Limcee', 'Vitamin', 'Abbott', 'Tablet', '500mg', 4.8, 160],
  ['Folic Acid', 'Folvite', 'Vitamin', 'Pfizer', 'Tablet', '5mg', 3.9, 130],
  ['Multivitamin', 'Supradyn', 'Vitamin', 'Bayer', 'Tablet', 'Daily', 10.2, 120],
  ['Calcium + D3', 'Shelcal', 'Vitamin', 'Torrent', 'Tablet', '500mg', 14.8, 100],
  ['Zinc Sulfate', 'Zincovit', 'Vitamin', 'Apex', 'Tablet', '20mg', 12.0, 95],
  ['Iron + Folic', 'Feronia-XT', 'Vitamin', 'Emcure', 'Tablet', '100mg', 19.5, 80],
  ['Metformin', 'Glycomet', 'Antidiabetic', 'USV Pharma', 'Tablet', '500mg', 6.8, 140],
  ['Glimepiride', 'Amaryl', 'Antidiabetic', 'Sanofi', 'Tablet', '2mg', 15.6, 100],
  ['Sitagliptin', 'Januvia', 'Antidiabetic', 'MSD', 'Tablet', '100mg', 58.0, 60],
  ['Vildagliptin', 'Galvus', 'Antidiabetic', 'Novartis', 'Tablet', '50mg', 44.0, 65],
  ['Empagliflozin', 'Jardiance', 'Antidiabetic', 'Boehringer', 'Tablet', '10mg', 72.0, 55],
  ['Dapagliflozin', 'Forxiga', 'Antidiabetic', 'AstraZeneca', 'Tablet', '10mg', 68.0, 55],
  ['Insulin Glargine', 'Lantus', 'Antidiabetic', 'Sanofi', 'Injection', '100IU/ml', 620.0, 25],
  ['Pioglitazone', 'Pioz', 'Antidiabetic', 'USV Pharma', 'Tablet', '15mg', 12.4, 75],
  ['Pantoprazole', 'Pan-40', 'Gastro', 'Alkem', 'Tablet', '40mg', 11.8, 130],
  ['Omeprazole', 'Omez', 'Gastro', 'Dr. Reddys', 'Capsule', '20mg', 7.5, 140],
  ['Rabeprazole', 'Razo', 'Gastro', 'Dr. Reddys', 'Tablet', '20mg', 13.2, 100],
  ['Esomeprazole', 'Nexpro', 'Gastro', 'Torrent', 'Tablet', '40mg', 16.8, 90],
  ['Ondansetron', 'Emeset', 'Gastro', 'Cipla', 'Tablet', '4mg', 9.4, 100],
  ['Domperidone', 'Domstal', 'Gastro', 'Torrent', 'Tablet', '10mg', 6.2, 110],
  ['ORS Electrolyte', 'Electral', 'Gastro', 'FDC', 'Sachet', '21.8g', 22.0, 120],
  ['Sucralfate Syrup', 'Sucrafil', 'Gastro', 'Fourrts', 'Syrup', '200ml', 138.0, 45],
];

export interface DemoStore {
  settings: AppSettings;
  suppliers: Supplier[];
  medicinesRaw: Array<Omit<Medicine, 'total_quantity' | 'valid_quantity' | 'batch_count' | 'expired_batch_count' | 'near_expiry_batch_count' | 'is_low_stock' | 'next_fefo_expiry' | 'next_fefo_batch'>>;
  batchesRaw: Array<Omit<MedicineBatch, 'medicine_name' | 'brand_name' | 'category' | 'strength' | 'supplier_name' | 'days_to_expiry' | 'expiry_status' | 'is_critical' | 'recommended_action'>>;
  transactions: StockTransaction[];
  alerts: AlertNotification[];
  reportLogs: ReportLog[];
  users: UserProfile[];
  invoices: Invoice[];
}

export function createInitialDemoStore(): DemoStore {
  const yy = String(new Date().getFullYear()).slice(-2);
  const suppliers: Supplier[] = [
    { id: 'sup-1', company_name: 'Apollo Wholesale Depot', contact_person: 'Vikram Reddy', phone_number: '+91-98480-33445', email_address: 'dispatch@apollowholesale.in', address: 'Secunderabad, Telangana' },
    { id: 'sup-2', company_name: 'Bharat LifeSciences', contact_person: 'Meera Joshi', phone_number: '+91-98480-66778', email_address: 'care@bharatls.in', address: 'Gachibowli, Hyderabad' },
    { id: 'sup-3', company_name: 'Cipla Regional Hub', contact_person: 'Ananya Deshmukh', phone_number: '+91-98480-44556', email_address: 'hub.hyd@cipladist.in', address: 'Kukatpally, Hyderabad' },
    { id: 'sup-4', company_name: 'Deccan Pharma Distributors', contact_person: 'Rajesh Rao', phone_number: '+91-98480-11223', email_address: 'orders@deccanpharma.in', address: 'Banjara Hills, Hyderabad' },
    { id: 'sup-5', company_name: 'MedCore Logistics Pvt Ltd', contact_person: 'Priya Nair', phone_number: '+91-98480-22334', email_address: 'supply@medcore.in', address: 'HITEC City, Hyderabad' },
    { id: 'sup-6', company_name: 'Sun Healthcare Supplies', contact_person: 'Kiran Kumar', phone_number: '+91-98480-55667', email_address: 'sales@sunhealth.in', address: 'Begumpet, Hyderabad' },
  ];

  const medicinesRaw = RAW_MEDS.map((m, idx) => ({
    id: `med-${idx + 1}`,
    generic_name: m[0],
    brand_name: m[1],
    category: m[2],
    manufacturer: m[3],
    dosage_form: m[4],
    strength: m[5],
    unit_price: m[6],
    min_stock_threshold: m[7],
    barcode: `890${String(idx + 1).padStart(10, '0')}`,
  }));

  const batchesRaw: DemoStore['batchesRaw'] = [];
  const alerts: AlertNotification[] = [];
  const transactions: StockTransaction[] = [];
  const lowSet = new Set([10, 20, 34, 52]);

  medicinesRaw.forEach((med, zeroIdx) => {
    const i = zeroIdx + 1;
    let expDays: number;
    if (i <= 11) expDays = -(i * 7 + 3);
    else if (i <= 28) expDays = (i - 11) * 5;
    else expDays = 130 + (i - 28) * 14;

    const qty = lowSet.has(i) ? Math.max(8, Math.floor(med.min_stock_threshold / 3)) : 120 + ((i * 19) % 160);
    const exp = isoOffset(expDays);
    const mfg = isoOffset(expDays - 540);
    const batchId = `bat-${i}-1`;
    const batchNum = `B-${yy}-${String(i).padStart(3, '0')}`;

    batchesRaw.push({
      id: batchId,
      medicine_id: med.id,
      supplier_id: suppliers[i % suppliers.length].id,
      batch_number: batchNum,
      barcode_qr: `MS-${String(i).padStart(4, '0')}-01`,
      quantity_received: qty + 30,
      quantity_remaining: qty,
      manufacturing_date: mfg,
      expiry_date: exp,
      status: 'active',
      purchase_price: Number((med.unit_price * 0.72).toFixed(2)),
    });

    if (i <= 11) {
      alerts.push({
        id: `alt-exp-${i}`,
        alert_type: 'expired',
        medicine_id: med.id,
        batch_id: batchId,
        severity: 'critical',
        channel: i % 2 === 0 ? 'email_sim' : 'sms_sim',
        recipient: i % 2 === 0 ? 'pharmacy-alerts@medistock.local' : '+91-90000-00000',
        message: `EXPIRED: ${med.generic_name} (${batchNum}) expired ${Math.abs(expDays)} days ago. Remove from shelf.`,
        delivery_status: 'sent_simulated',
        is_resolved: false,
        medicine_name: med.generic_name,
        batch_number: batchNum,
        created_at: new Date(Date.now() - i * 3600_000).toISOString(),
      });
    } else if (i <= 18) {
      alerts.push({
        id: `alt-near-${i}`,
        alert_type: 'near_expiry',
        medicine_id: med.id,
        batch_id: batchId,
        severity: expDays <= 30 ? 'critical' : 'warning',
        channel: 'email_sim',
        recipient: 'pharmacy-alerts@medistock.local',
        message: `NEAR EXPIRY: ${med.generic_name} (${batchNum}) expires in ${expDays} days. Prioritize FEFO.`,
        delivery_status: 'sent_simulated',
        is_resolved: false,
        medicine_name: med.generic_name,
        batch_number: batchNum,
        created_at: new Date(Date.now() - i * 7200_000).toISOString(),
      });
    }

    if (lowSet.has(i)) {
      alerts.push({
        id: `alt-low-${i}`,
        alert_type: 'low_stock',
        medicine_id: med.id,
        batch_id: batchId,
        severity: 'warning',
        channel: 'sms_sim',
        recipient: '+91-90000-00000',
        message: `LOW STOCK: ${med.generic_name} has ${qty} units left (minimum ${med.min_stock_threshold}).`,
        delivery_status: 'sent_simulated',
        is_resolved: false,
        medicine_name: med.generic_name,
        batch_number: batchNum,
        created_at: new Date(Date.now() - 1800_000).toISOString(),
      });
    }

    if (i <= 12) {
      transactions.push({
        id: `tx-init-${i}`,
        transaction_type: i % 3 === 0 ? 'stock_out' : 'stock_in',
        medicine_id: med.id,
        batch_id: batchId,
        quantity: i % 3 === 0 ? 18 : qty + 30,
        recipient_or_department: i % 3 === 0 ? 'OPD Pharmacy Counter' : 'Receiving Bay',
        reference_note: i % 3 === 0 ? 'FEFO auto-allocation' : 'Initial supplier invoice',
        performed_by_name: 'Sonu Kumar Yadav',
        medicine_name: med.generic_name,
        batch_number: batchNum,
        created_at: new Date(Date.now() - i * 14_400_000).toISOString(),
      });
    }
  });

  const extraIndices = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 28, 30, 38, 46, 54, 55];
  extraIndices.forEach((i, k) => {
    const med = medicinesRaw[i - 1];
    const exp = isoOffset(220 + (k + 1) * 11);
    const mfg = isoOffset(220 + (k + 1) * 11 - 540);
    const qty = 90 + (((k + 1) * 23) % 140);
    batchesRaw.push({
      id: `bat-${i}-2`,
      medicine_id: med.id,
      supplier_id: suppliers[(k + 2) % suppliers.length].id,
      batch_number: `B-${yy}-${String(i).padStart(3, '0')}R`,
      barcode_qr: `MS-${String(i).padStart(4, '0')}-02`,
      quantity_received: qty + 20,
      quantity_remaining: qty,
      manufacturing_date: mfg,
      expiry_date: exp,
      status: 'active',
      purchase_price: Number((med.unit_price * 0.7).toFixed(2)),
    });
  });

  return {
    settings: {
      id: 1,
      near_expiry_days: 90,
      critical_expiry_days: 30,
      email_alerts_enabled: true,
      sms_alerts_enabled: true,
      alert_email_recipient: 'pharmacy-alerts@medistock.local',
      alert_sms_recipient: '+91-90000-00000',
    },
    suppliers,
    medicinesRaw,
    batchesRaw,
    transactions,
    alerts,
    reportLogs: [
      {
        id: 'rep-1',
        report_type: 'expiry',
        file_format: 'pdf',
        filters_json: { row_count: 28 },
        created_at: new Date(Date.now() - 86_400_000).toISOString(),
      },
    ],
    users: [
      { id: 'u-1', full_name: 'Sonu Kumar Yadav', email: 'admin@medistock.local', role: 'admin', color_mode: 'dark', last_login_at: new Date().toISOString() },
      { id: 'u-2', full_name: 'Allenki Hasini', email: 'hasini@medistock.local', role: 'staff', color_mode: 'light', last_login_at: new Date(Date.now() - 7_200_000).toISOString() },
      { id: 'u-3', full_name: 'Seervi Bhavana', email: 'bhavana@medistock.local', role: 'staff', color_mode: 'system', last_login_at: new Date(Date.now() - 28_800_000).toISOString() },
    ],
    invoices: [],
  };
}

export function enrichDemoBatches(store: DemoStore): MedicineBatch[] {
  const medMap = new Map(store.medicinesRaw.map((m) => [m.id, m]));
  const supMap = new Map(store.suppliers.map((s) => [s.id, s]));
  const { near_expiry_days, critical_expiry_days } = store.settings;

  return store.batchesRaw
    .map((b) => {
      const days = daysUntil(b.expiry_date);
      const status = days < 0 ? 'expired' : days <= near_expiry_days ? 'near_expiry' : 'safe';
      const isCrit = days < 0 || days <= critical_expiry_days;
      const med = medMap.get(b.medicine_id);
      const sup = b.supplier_id ? supMap.get(b.supplier_id) : undefined;
      return {
        ...b,
        medicine_name: med?.generic_name ?? 'Unknown',
        brand_name: med?.brand_name ?? '',
        category: med?.category ?? 'General',
        strength: med?.strength ?? '',
        supplier_name: sup?.company_name ?? '',
        days_to_expiry: days,
        expiry_status: status,
        is_critical: isCrit,
        recommended_action:
          status === 'expired'
            ? 'Remove from shelf / Quarantine'
            : status === 'near_expiry'
              ? isCrit
                ? 'Urgent FEFO dispatch'
                : 'Prioritize FEFO dispatch'
              : 'Normal storage',
      } as MedicineBatch;
    })
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
}

export function buildDemoMedicines(store: DemoStore): Medicine[] {
  const batches = enrichDemoBatches(store);
  return store.medicinesRaw
    .map((m) => {
      const list = batches.filter((b) => b.medicine_id === m.id);
      const validQty = list
        .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
        .reduce((acc, b) => acc + b.quantity_remaining, 0);
      const totalQty = list.reduce((acc, b) => acc + b.quantity_remaining, 0);
      const next = list.find((b) => b.status === 'active' && b.quantity_remaining > 0 && b.expiry_status !== 'expired');
      return {
        ...m,
        total_quantity: totalQty,
        valid_quantity: validQty,
        batch_count: list.length,
        expired_batch_count: list.filter((b) => b.expiry_status === 'expired' && b.quantity_remaining > 0).length,
        near_expiry_batch_count: list.filter((b) => b.expiry_status === 'near_expiry' && b.quantity_remaining > 0).length,
        is_low_stock: validQty <= m.min_stock_threshold,
        next_fefo_expiry: next?.expiry_date ?? null,
        next_fefo_batch: next?.batch_number ?? null,
      };
    })
    .sort((a, b) => a.generic_name.localeCompare(b.generic_name));
}

import db from '../config/database.js';
import SatuSehatRmeService from './satuSehatRmeService.js';

const TABLE_VISIT = 'mlite_satu_sehat_erm_ralan';
const TABLE_STATE = 'mlite_satu_sehat_step_state';
const TABLE_MANUAL = 'mlite_satu_sehat_manual';
const TABLE_PRAKTISI = 'mlite_satu_sehat_mapping_praktisi';
const TABLE_LOKASI = 'mlite_satu_sehat_lokasi';
const TABLE_LEGACY = 'mlite_satu_sehat_response';

const ERMSS_TYPES = {
  Condition: 'Diagnosis / Keluhan',
  Observation: 'Observasi / Tanda Vital / Hasil',
  Procedure: 'Tindakan / Prosedur',
  DiagnosticReport: 'Laporan Diagnostik',
  MedicationRequest: 'Resep Obat',
  MedicationDispense: 'Penyerahan Obat',
  MedicationStatement: 'Riwayat Pengobatan',
  AllergyIntolerance: 'Alergi',
  FamilyMemberHistory: 'Riwayat Penyakit Keluarga',
  ClinicalImpression: 'Penilaian Klinis',
  Goal: 'Tujuan Perawatan',
  CarePlan: 'Rencana Perawatan',
  ServiceRequest: 'Permintaan Layanan'
};

const CLUSTERS = {
  pembukaan: 'Pembukaan',
  asesmen: 'Asesmen',
  penunjang: 'Pemeriksaan Penunjang',
  keputusan: 'Keputusan Klinis',
  terapi: 'Terapi',
  penutupan: 'Penutupan'
};

const STEPS = [
  { id: 'pembukaan.pasien', cluster: 'pembukaan', code: '1', label: 'Pendaftaran Identitas Pasien', resource_label: 'Patient', desc: 'Cari data pasien di SATUSEHAT, lalu simpan ke daftar lokal untuk digunakan saat membuat Kunjungan.', check: 'patient', required: true },
  { id: 'pembukaan.kunjungan', cluster: 'pembukaan', code: '2a', label: 'Pendaftaran Kunjungan', resource_label: 'Encounter', desc: 'Catat kunjungan pasien ke SATUSEHAT. Setelah sukses, data ini jadi referensi Diagnosis, Observasi, dan Tindakan.', groups: ['encounter'], required: true, primary: true },
  { id: 'pembukaan.ruang_pemeriksaan', cluster: 'pembukaan', code: '2b', label: 'Masuk Ruang Pemeriksaan', resource_label: 'Encounter', desc: "Pasien dipanggil masuk ke ruang pemeriksaan. Status kunjungan naik dari 'arrived' menjadi 'in-progress'.", groups: [] },
  { id: 'klaim.akun', cluster: 'pembukaan', code: 'Klaim 4', label: 'Akun Billing Pasien', resource_label: 'Account', desc: 'Akun tujuan pembayaran atas kunjungan ini.', groups: [] },
  { id: 'klaim.tempel_akun', cluster: 'pembukaan', code: 'Klaim 4b', label: 'Tempelkan Akun ke Kunjungan', resource_label: 'Encounter', desc: 'Rujuk Akun Billing dari kunjungan pasien (PATCH Encounter, elemen account).', groups: [] },
  { id: 'asesmen.kondisi', cluster: 'asesmen', code: '3a', label: 'Keluhan Utama', resource_label: 'Condition', desc: 'Keluhan yang membawa pasien datang berobat hari ini.', groups: ['condition'], required: true },
  { id: 'asesmen.keluhan_penyerta', cluster: 'asesmen', code: '3b', label: 'Keluhan Penyerta', resource_label: 'Condition', desc: 'Condition keluhan penyerta pasien.', groups: [] },
  { id: 'asesmen.alergi', cluster: 'asesmen', code: '3c', label: 'Riwayat Alergi', resource_label: 'AllergyIntolerance', desc: 'Alergi obat, makanan, atau lingkungan.', groups: ['allergy'] },
  { id: 'asesmen.riwayat_penyakit_pribadi', cluster: 'asesmen', code: '3d', label: 'Riwayat Penyakit Pribadi', resource_label: 'Condition', desc: 'Penyakit yang pernah / sedang diderita pasien sendiri.', groups: [] },
  { id: 'asesmen.riwayat_penyakit_keluarga', cluster: 'asesmen', code: '3e', label: 'Riwayat Penyakit Keluarga', resource_label: 'FamilyMemberHistory', desc: 'Penyakit yang diderita anggota keluarga pasien.', groups: [] },
  { id: 'asesmen.riwayat_pengobatan', cluster: 'asesmen', code: '3f', label: 'Riwayat Pengobatan', resource_label: 'MedicationStatement', desc: 'Obat yang sedang atau pernah dikonsumsi pasien.', groups: [] },
  { id: 'asesmen.observasi', cluster: 'asesmen', code: '4', label: 'Hasil Pemeriksaan Fisik', resource_label: 'Observation', desc: 'Tanda vital, antropometri, tingkat kesadaran, dan pemeriksaan head-to-toe.', groups: ['observation'], required: true },
  { id: 'asesmen.fungsional', cluster: 'asesmen', code: '5', label: 'Pemeriksaan Fungsional', resource_label: 'Observation', desc: "Status psikologis dan penilaian fungsional lain. Observation dengan category 'survey'.", groups: [] },
  { id: 'asesmen.perjalanan_penyakit', cluster: 'asesmen', code: '6', label: 'Riwayat Perjalanan Penyakit', resource_label: 'ClinicalImpression', desc: 'Narasi kronologi perjalanan penyakit pasien sampai datang berobat.', groups: ['clinical_impression'] },
  { id: 'asesmen.tujuan', cluster: 'asesmen', code: '7', label: 'Tujuan Perawatan', resource_label: 'Goal', desc: 'Target yang ingin dicapai dari perawatan pasien pada kunjungan ini.', groups: [] },
  { id: 'asesmen.tujuan_progres', cluster: 'asesmen', code: '7b', label: 'Pembaruan Progres Tujuan Perawatan', resource_label: 'Goal', desc: 'Perbarui capaian tujuan yang sudah dikirim.', groups: [] },
  { id: 'asesmen.rencana_rawat', cluster: 'asesmen', code: '8', label: 'Rencana Rawat Pasien', resource_label: 'CarePlan', desc: 'Rencana perawatan yang disusun untuk pasien pada kunjungan ini.', groups: ['care_plan'] },
  { id: 'asesmen.instruksi_medik', cluster: 'asesmen', code: '9', label: 'Instruksi Medik dan Keperawatan', resource_label: 'CarePlan', desc: 'Instruksi yang harus dijalankan tenaga medis dan keperawatan.', groups: [] },
  { id: 'penunjang.puasa', cluster: 'penunjang', code: '10.1', label: 'Status Puasa Pasien', resource_label: 'Procedure', desc: 'Status puasa pasien sebelum pemeriksaan penunjang.', groups: [] },
  { id: 'penunjang.lab_permintaan', cluster: 'penunjang', code: '10.2', label: 'Permintaan Pemeriksaan Laboratorium', resource_label: 'ServiceRequest', desc: 'Permintaan pemeriksaan laboratorium kepada unit laboratorium.', groups: ['laboratory'], types: ['ServiceRequest'], required: true },
  { id: 'penunjang.lab_spesimen', cluster: 'penunjang', code: '10.3', label: 'Spesimen', resource_label: 'Specimen', desc: 'Spesimen yang dikirim untuk pemeriksaan laboratorium.', groups: ['laboratory'], types: ['Specimen'], required: true },
  { id: 'penunjang.lab_hasil', cluster: 'penunjang', code: '10.4', label: 'Hasil Pemeriksaan Laboratorium', resource_label: 'Observation', desc: 'Hasil pemeriksaan laboratorium pasien.', groups: ['laboratory'], types: ['Observation'], required: true },
  { id: 'penunjang.lab_laporan', cluster: 'penunjang', code: '10.5', label: 'Laporan Hasil Laboratorium', resource_label: 'DiagnosticReport', desc: 'Laporan hasil pemeriksaan laboratorium.', groups: ['laboratory'], types: ['DiagnosticReport'] },
  { id: 'penunjang.kehamilan', cluster: 'penunjang', code: '11.1', label: 'Status Kehamilan Pasien', resource_label: 'Observation', desc: 'Status kehamilan pasien sebelum pemeriksaan radiologi.', groups: [] },
  { id: 'penunjang.kontras', cluster: 'penunjang', code: '11.2', label: 'Status Alergi Bahan Kontras', resource_label: 'AllergyIntolerance', desc: 'Status alergi pasien terhadap bahan kontras radiologi.', groups: [] },
  { id: 'penunjang.rad_permintaan', cluster: 'penunjang', code: '11.3', label: 'Permintaan Pemeriksaan Radiologi', resource_label: 'ServiceRequest', desc: 'Permintaan pemeriksaan radiologi kepada unit radiologi.', groups: ['radiology'], types: ['ServiceRequest'], required: true },
  { id: 'penunjang.rad_dicom', cluster: 'penunjang', code: '11.4', label: 'Citra DICOM (ImagingStudy)', resource_label: 'ImagingStudy', desc: 'Citra DICOM hasil pemeriksaan radiologi.', groups: ['radiology'], types: ['ImagingStudy'] },
  { id: 'penunjang.rad_bacaan', cluster: 'penunjang', code: '11.5', label: 'Bacaan Hasil Pemeriksaan Radiologi', resource_label: 'Observation', desc: 'Bacaan hasil pemeriksaan radiologi oleh dokter.', groups: ['radiology'], types: ['Observation'] },
  { id: 'penunjang.rad_kesan', cluster: 'penunjang', code: '11.6', label: 'Kesan Hasil Pemeriksaan Radiologi', resource_label: 'DiagnosticReport', desc: 'Kesan hasil pemeriksaan radiologi.', groups: ['radiology'], types: ['DiagnosticReport'] },
  { id: 'keputusan.impresi', cluster: 'keputusan', code: '12', label: 'Rasional Klinis', resource_label: 'ClinicalImpression', desc: 'Ringkasan rasional klinis keputusan perawatan pasien.', required: true },
  { id: 'keputusan.diagnosis', cluster: 'keputusan', code: '13', label: 'Diagnosis', resource_label: 'Condition', desc: 'Diagnosis kerja dan diagnosis akhir kunjungan.', required: true },
  { id: 'keputusan.risiko', cluster: 'keputusan', code: '14', label: 'Penilaian Risiko', resource_label: 'RiskAssessment', desc: 'Penilaian risiko dan rencana mitigasi pasien.' },
  { id: 'keputusan.tindakan_permintaan', cluster: 'keputusan', code: '15a', label: 'Permintaan Tindakan / Prosedur Medis', resource_label: 'ServiceRequest', desc: 'Permintaan tindakan atau prosedur medis untuk pasien.' },
  { id: 'keputusan.tindakan', cluster: 'keputusan', code: '15b', label: 'Pelaksanaan Tindakan / Prosedur Medis', resource_label: 'Procedure', desc: 'Pelaksanaan tindakan atau prosedur medis (Procedure, ICD-9-CM).', groups: ['procedure'] },
  { id: 'keputusan.tindakan_hasil', cluster: 'keputusan', code: '15c', label: 'Hasil Tindakan / Prosedur Medis', resource_label: 'Observation', desc: 'Hasil pelaksanaan tindakan atau prosedur medis.' },
  { id: 'terapi.obat_data_resep', cluster: 'terapi', code: '16a', label: 'Data Obat (untuk Resep)', resource_label: 'Medication', desc: 'Data obat yang akan diresepkan untuk pasien.' },
  { id: 'terapi.obat', cluster: 'terapi', code: '16b', label: 'Peresepan Obat', resource_label: 'MedicationRequest', desc: 'Resep obat untuk pasien.' },
  { id: 'terapi.pengkajian_resep', cluster: 'terapi', code: '17', label: 'Pengkajian Resep', resource_label: 'QuestionnaireResponse', desc: 'Pengkajian resep oleh apoteker.' },
  { id: 'terapi.obat_data_serah', cluster: 'terapi', code: '18a', label: 'Data Obat (untuk Penyerahan)', resource_label: 'Medication', desc: 'Data obat yang akan diserahkan kepada pasien.' },
  { id: 'terapi.pengeluaran_obat', cluster: 'terapi', code: '18b', label: 'Pengeluaran Obat', resource_label: 'MedicationDispense', desc: 'Penyerahan obat kepada pasien.' },
  { id: 'terapi.pemberian_obat', cluster: 'terapi', code: '19', label: 'Pemberian Obat', resource_label: 'MedicationAdministration', desc: 'Pemberian obat kepada pasien.' },
  { id: 'terapi.diet', cluster: 'terapi', code: '20', label: 'Diet', resource_label: 'NutritionOrder', desc: 'Order diet atau nutrisi pasien.' },
  { id: 'terapi.edukasi', cluster: 'terapi', code: '21', label: 'Edukasi Pasien', resource_label: 'Procedure', desc: 'Edukasi kesehatan kepada pasien.' },
  { id: 'penutupan.prognosis', cluster: 'penutupan', code: '22', label: 'Prognosis', resource_label: 'ClinicalImpression', desc: 'Prognosis klinis pasien.' },
  { id: 'penutupan.rencana_tindak_lanjut', cluster: 'penutupan', code: '23', label: 'Rencana Tindak Lanjut', resource_label: 'ServiceRequest', desc: 'Rencana tindak lanjut pasien.' },
  { id: 'penutupan.rujukan', cluster: 'penutupan', code: '24', label: 'Rujukan ke Fasyankes Lain', resource_label: 'ServiceRequest', desc: 'Rujukan pasien ke fasilitas kesehatan lain.' },
  { id: 'penutupan.kondisi_keluar', cluster: 'penutupan', code: '25', label: 'Kondisi Saat Meninggalkan Fasyankes', resource_label: 'Condition', desc: 'Kondisi klinis pasien saat meninggalkan fasilitas kesehatan.', required: true },
  { id: 'penutupan.cara_keluar', cluster: 'penutupan', code: '26–27', label: 'Cara Keluar & Pembaharuan Kunjungan', resource_label: 'Encounter', desc: 'Cara keluar pasien dan pembaharuan kunjungan.' },
  { id: 'penutupan.resume_medis', cluster: 'penutupan', code: '28', label: 'Resume Medis', resource_label: 'Composition', desc: 'Ringkasan medis pasien.' },
  { id: 'klaim.billing_tindakan', cluster: 'penutupan', code: 'Klaim 6', label: 'Billing Tindakan & Layanan', resource_label: 'ChargeItem', desc: 'Billing tindakan dan layanan pasien.' },
  { id: 'klaim.invoice', cluster: 'penutupan', code: 'Klaim 7', label: 'Invoice Tagihan', resource_label: 'Invoice', desc: 'Invoice tagihan pasien.' }
];

const safeQuery = async (sql, params = []) => {
  try {
    const [rows] = await db.execute(sql, params);
    return rows || [];
  } catch (error) {
    return null;
  }
};

const toDateStr = (value) => {
  if (!value) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value);
};

const labDate = (value) => {
  const s = toDateStr(value);
  if (!s || s.startsWith('0000') || Number(s.slice(0, 4)) < 1900) return '';
  return s;
};

const shortId = (value) => {
  const text = String(value ?? '');
  if (text.length <= 26) return text;
  return `${text.slice(0, 12)}...${text.slice(-8)}`;
};

const codeableText = (cc) => {
  if (!cc) return '';
  if (typeof cc === 'string') return cc.trim();
  if (Array.isArray(cc)) {
    for (const item of cc) {
      const text = codeableText(item);
      if (text) return text;
    }
    return '';
  }
  if (typeof cc !== 'object') return '';
  const text = String(cc.text ?? '').trim();
  if (text) return text;
  for (const coding of Array.isArray(cc.coding) ? cc.coding : []) {
    const display = String(coding?.display ?? '').trim();
    if (display) return display;
  }
  for (const coding of Array.isArray(cc.coding) ? cc.coding : []) {
    const code = String(coding?.code ?? '').trim();
    if (code) return code;
  }
  return '';
};

const codeableCode = (cc) => {
  if (!cc || typeof cc !== 'object') return '';
  for (const coding of Array.isArray(cc.coding) ? cc.coding : []) {
    const code = String(coding?.code ?? '').trim();
    if (code) return code;
  }
  return '';
};

const observationValue = (res) => {
  if (res?.valueQuantity && typeof res.valueQuantity === 'object') {
    const v = res.valueQuantity;
    return `${v.value ?? ''} ${v.unit ?? v.code ?? ''}`.trim();
  }
  if (res?.valueString !== undefined && res?.valueString !== null) return String(res.valueString).trim();
  if (res?.valueCodeableConcept) return codeableText(res.valueCodeableConcept);
  if (res?.valueBoolean !== undefined && res?.valueBoolean !== null) return res.valueBoolean ? 'Ya' : 'Tidak';
  if (res?.valueInteger !== undefined && res?.valueInteger !== null) return String(res.valueInteger);
  if (Array.isArray(res?.component) && res.component.length) {
    const parts = [];
    for (const comp of res.component) {
      if (!comp || typeof comp !== 'object') continue;
      const label = codeableText(comp.code);
      const val = observationValue({
        valueQuantity: comp.valueQuantity,
        valueString: comp.valueString,
        valueCodeableConcept: comp.valueCodeableConcept
      });
      if (label || val) parts.push(`${label}: ${val}`.replace(/^: |: $/g, '').trim());
    }
    return parts.join('; ');
  }
  return '';
};

const summarizeEncounter = (enc, encounterId) => {
  const klass = enc?.class && typeof enc.class === 'object' ? enc.class : {};
  const subject = enc?.subject && typeof enc.subject === 'object' ? enc.subject : {};
  const participant = enc?.participant?.[0]?.individual && typeof enc.participant[0].individual === 'object'
    ? enc.participant[0].individual
    : {};
  const provider = enc?.serviceProvider && typeof enc.serviceProvider === 'object' ? enc.serviceProvider : {};
  const locations = [];
  for (const loc of Array.isArray(enc?.location) ? enc.location : []) {
    if (!loc || typeof loc !== 'object') continue;
    let label = String(loc?.location?.display ?? '').trim();
    if (!label) label = String(loc?.location?.reference ?? '').trim();
    if (label) locations.push(label);
  }
  const diagnoses = [];
  for (const diag of Array.isArray(enc?.diagnosis) ? enc.diagnosis : []) {
    if (!diag || typeof diag !== 'object') continue;
    const use = String(diag?.use?.coding?.[0]?.code ?? '');
    const ref = String(diag?.condition?.reference ?? '');
    const display = String(diag?.condition?.display ?? '');
    if (ref || display) {
      diagnoses.push(`${use ? `${use} · ` : ''}${ref}${display ? ` — ${display}` : ''}`.trim());
    }
  }
  return {
    id: encounterId,
    status: String(enc?.status ?? ''),
    class: String(klass.display ?? '').trim() || String(klass.code ?? ''),
    period_start: String(enc?.period?.start ?? ''),
    period_end: String(enc?.period?.end ?? ''),
    subject: String(subject.display ?? '').trim() || String(subject.reference ?? ''),
    practitioner: String(participant.display ?? '').trim() || String(participant.reference ?? ''),
    organization: String(provider.display ?? '').trim() || String(provider.reference ?? ''),
    locations,
    diagnoses,
    history_count: Array.isArray(enc?.statusHistory) ? enc.statusHistory.length : 0
  };
};

const summarizeResource = (res, type) => {
  const id = String(res?.id ?? '');
  const cc = res?.code ?? res?.medicationCodeableConcept ?? null;
  let title = codeableText(cc);
  let code = codeableCode(cc);
  const item = {
    id,
    type,
    title: title || type,
    code,
    status: '',
    date: '',
    details: []
  };
  const details = [];
  const statusParts = [];
  if (res?.clinicalStatus?.coding?.[0]?.code) statusParts.push(`Klinis: ${res.clinicalStatus.coding[0].code}`);
  if (res?.verificationStatus?.coding?.[0]?.code) statusParts.push(`Verifikasi: ${res.verificationStatus.coding[0].code}`);

  switch (type) {
    case 'Condition':
      if (Array.isArray(res?.category)) {
        const cats = res.category.map(codeableText).filter(Boolean);
        if (cats.length) details.push(`Kategori: ${cats.join(', ')}`);
      }
      details.push(...statusParts);
      item.status = String(res?.clinicalStatus?.coding?.[0]?.code ?? '');
      item.date = String(res?.recordedDate ?? res?.onsetDateTime ?? '');
      if (Array.isArray(res?.note)) {
        const notes = res.note.map((n) => String(n?.text ?? '').trim()).filter(Boolean);
        if (notes.length) details.push(`Catatan: ${notes.join(' | ')}`);
      }
      break;
    case 'Observation':
    case 'DiagnosticReport':
      if (Array.isArray(res?.category)) {
        const cats = res.category.map(codeableText).filter(Boolean);
        if (cats.length) details.push(`Kategori: ${cats.join(', ')}`);
      }
      if (type === 'Observation') {
        const valueText = observationValue(res);
        if (valueText) details.push(`Nilai: ${valueText}`);
      } else if (res?.conclusion) {
        details.push(`Kesimpulan: ${res.conclusion}`);
      }
      item.status = String(res?.status ?? '');
      item.date = String(res?.effectiveDateTime ?? res?.issued ?? '');
      break;
    case 'Procedure':
      item.status = String(res?.status ?? '');
      item.date = String(res?.performedDateTime ?? res?.performedPeriod?.start ?? '');
      for (const n of Array.isArray(res?.note) ? res.note : []) {
        const text = String(n?.text ?? '').trim();
        if (text) details.push(`Catatan: ${text}`);
      }
      break;
    case 'MedicationRequest':
    case 'MedicationDispense':
      item.status = String(res?.status ?? '');
      item.date = String(res?.authoredOn ?? res?.whenHandedOver ?? res?.whenPrepared ?? '');
      for (const dosage of Array.isArray(res?.dosageInstruction) ? res.dosageInstruction : []) {
        const text = String(dosage?.text ?? '').trim();
        if (text) details.push(`Aturan: ${text}`);
      }
      {
        const q = res?.quantity && typeof res.quantity === 'object'
          ? res.quantity
          : (res?.dispensedQuantity && typeof res.dispensedQuantity === 'object' ? res.dispensedQuantity : null);
        if (q && q.value !== undefined && q.value !== null) {
          details.push(`Jumlah: ${q.value} ${q.unit ?? ''}`.trim());
        }
      }
      break;
    case 'MedicationStatement':
      item.status = String(res?.status ?? '');
      item.date = String(res?.effectiveDateTime ?? res?.dateAsserted ?? '');
      for (const dosage of Array.isArray(res?.dosage) ? res.dosage : []) {
        const text = String(dosage?.text ?? '').trim();
        if (text) details.push(`Aturan: ${text}`);
      }
      break;
    case 'AllergyIntolerance':
      item.status = String(res?.clinicalStatus?.coding?.[0]?.code ?? '');
      item.date = String(res?.recordedDate ?? res?.onsetDateTime ?? '');
      details.push(...statusParts);
      if (res?.criticality) details.push(`Kritikalitas: ${res.criticality}`);
      if (Array.isArray(res?.category) && res.category.length) {
        details.push(`Kategori: ${res.category.join(', ')}`);
      }
      break;
    case 'FamilyMemberHistory': {
      const relText = codeableText(res?.relationship ?? null);
      const condCode = res?.condition?.[0]?.code && typeof res.condition[0].code === 'object' ? res.condition[0].code : null;
      const condText = codeableText(condCode);
      if (condText) item.title = condText;
      if (condCode) item.code = codeableCode(condCode);
      item.status = String(res?.status ?? '');
      item.date = String(res?.date ?? '');
      if (relText) details.push(`Hubungan: ${relText}`);
      for (const cond of Array.isArray(res?.condition) ? res.condition : []) {
        const onset = String(cond?.onsetString ?? '').trim();
        if (onset) details.push(`Keterangan: ${onset}`);
      }
      for (const n of Array.isArray(res?.note) ? res.note : []) {
        const text = String(n?.text ?? '').trim();
        if (text) details.push(`Catatan: ${text}`);
      }
      break;
    }
    case 'ClinicalImpression':
      item.status = String(res?.status ?? '');
      item.date = String(res?.effectiveDateTime ?? res?.date ?? '');
      if (res?.description) {
        details.push(codeableText(res.description) || (typeof res.description === 'string' ? res.description : ''));
      }
      if (res?.summary) details.push(`Ringkasan: ${res.summary}`);
      break;
    case 'Goal': {
      const goalDesc = codeableText(res?.description ?? null);
      if (goalDesc) item.title = goalDesc;
      item.status = String(res?.lifecycleStatus ?? '');
      item.date = String(res?.startDate ?? res?.statusDate ?? '');
      if (res?.statusReason) {
        const reasonText = codeableText(res.statusReason);
        if (reasonText) details.push(`Alasan Status: ${reasonText}`);
      }
      for (const n of Array.isArray(res?.note) ? res.note : []) {
        const text = String(n?.text ?? '').trim();
        if (text) details.push(`Catatan: ${text}`);
      }
      break;
    }
    case 'CarePlan':
      item.status = String(res?.status ?? '');
      item.date = String(res?.period?.start ?? res?.created ?? '');
      if (res?.intent) details.push(`Intent: ${res.intent}`);
      if (res?.description) details.push(`Deskripsi: ${res.description}`);
      break;
    case 'ServiceRequest':
      item.status = String(res?.status ?? '');
      item.date = String(res?.occurrenceDateTime ?? res?.authoredOn ?? '');
      if (res?.priority) details.push(`Prioritas: ${res.priority}`);
      break;
    default:
      break;
  }

  item.details = details.filter((line) => String(line ?? '').trim() !== '');
  return item;
};

class SatuSehatPlaybookService {
  static async getVisit(noRawat) {
    const rows = await safeQuery(
      `SELECT rp.no_rawat, rp.kd_dokter, rp.kd_poli, rp.tgl_registrasi, rp.jam_reg,
              rp.no_rkm_medis, rp.status_lanjut, rp.stts, rp.status_bayar, rp.biaya_reg,
              p.nm_pasien, p.no_ktp,
              d.nm_dokter,
              pl.nm_poli
       FROM reg_periksa rp
       LEFT JOIN pasien p ON p.no_rkm_medis = rp.no_rkm_medis
       LEFT JOIN dokter d ON d.kd_dokter = rp.kd_dokter
       LEFT JOIN poliklinik pl ON pl.kd_poli = rp.kd_poli
       WHERE rp.no_rawat = ? LIMIT 1`,
      [noRawat]
    );
    return rows?.[0] || null;
  }

  static async getVisitMapping(noRawat) {
    const rows = await safeQuery(`SELECT * FROM ${TABLE_VISIT} WHERE no_rawat = ? LIMIT 1`, [noRawat]);
    return rows?.[0] || null;
  }

  static async getLegacyEncounterId(noRawat) {
    const rows = await safeQuery(`SELECT id_encounter FROM ${TABLE_LEGACY} WHERE no_rawat = ? LIMIT 1`, [noRawat]);
    return String(rows?.[0]?.id_encounter ?? '').trim();
  }

  static async getEncounterId(noRawat, mapping) {
    let encounterId = String(mapping?.encounter_id ?? '').trim();
    if (!encounterId) encounterId = await SatuSehatPlaybookService.getLegacyEncounterId(noRawat);
    return encounterId;
  }

  static async fhirGet(path, settings) {
    const fhirUrl = SatuSehatRmeService.getSetting(settings, 'fhirurl');
    const token = await SatuSehatRmeService.getFhirAccessToken(settings);
    if (!fhirUrl || !token) {
      return { json: null, http_code: 0, error: 'Token/konfigurasi SATUSEHAT belum tersedia.' };
    }
    return SatuSehatRmeService.requestJson(
      `${fhirUrl.replace(/\/+$/, '')}/${path}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    );
  }

  /**
   * Ambil ERM dari SATUSEHAT berdasarkan Encounter kunjungan.
   * Mengikuti postPlaybookralanermss() pada plugin Satu Sehat mLITE.
   */
  static async fetchExternalErm(noRawat) {
    const nomor = SatuSehatRmeService.normalizeNoRawat(noRawat);
    const result = {
      status: 'error',
      message: '',
      no_rawat: nomor,
      encounter: {},
      groups: [],
      warnings: []
    };
    if (!nomor) {
      result.message = 'No. rawat wajib diisi.';
      return result;
    }

    const visit = await SatuSehatPlaybookService.getVisit(nomor);
    if (!visit) {
      result.message = `Kunjungan ${nomor} tidak ditemukan.`;
      return result;
    }

    const settings = await SatuSehatRmeService.getSettings();
    const mapping = await SatuSehatPlaybookService.getVisitMapping(nomor);
    const encounterId = await SatuSehatPlaybookService.getEncounterId(nomor, mapping);
    if (!encounterId) {
      result.message = 'Encounter kunjungan belum ada. Kirim langkah Pendaftaran Kunjungan lebih dulu.';
      return result;
    }

    const get = await SatuSehatPlaybookService.fhirGet(`Encounter/${encodeURIComponent(encounterId)}`, settings);
    const enc = get.json && typeof get.json === 'object' ? get.json : null;
    if (Number(get.http_code) !== 200 || !enc || enc.resourceType !== 'Encounter') {
      result.message = `Gagal mengambil Encounter dari SATUSEHAT (ID: ${encounterId}). ${get.error || ''}`.trim();
      return result;
    }
    result.encounter = summarizeEncounter(enc, encounterId);

    const queryEncounter = encodeURIComponent(`Encounter/${encounterId}`);
    const subjectRef = String(enc?.subject?.reference ?? '');
    const patientId = subjectRef.replace(/^Patient\//, '');
    const goalIds = await SatuSehatPlaybookService.encounterGoalIds(nomor);

    for (const [type, label] of Object.entries(ERMSS_TYPES)) {
      let path = `${type}?encounter=${queryEncounter}&_count=100`;
      if (type === 'AllergyIntolerance' && patientId) {
        path = `${type}?patient=${encodeURIComponent(patientId)}&encounter=${queryEncounter}&_count=100`;
      }
      if (type === 'FamilyMemberHistory') {
        if (!patientId) {
          result.warnings.push('FamilyMemberHistory: ID pasien tidak ditemukan pada Encounter.');
          result.groups.push({ type, label, count: 0, items: [] });
          continue;
        }
        path = `${type}?patient=${encodeURIComponent(patientId)}&_count=100`;
      }
      if (type === 'Goal') {
        if (!patientId) {
          result.warnings.push('Goal: ID pasien tidak ditemukan pada Encounter.');
          result.groups.push({ type, label, count: 0, items: [] });
          continue;
        }
        path = `${type}?subject=${encodeURIComponent(`Patient/${patientId}`)}&_count=100`;
      }
      if (type === 'MedicationStatement') {
        if (!patientId) {
          result.warnings.push('MedicationStatement: ID pasien tidak ditemukan pada Encounter.');
          result.groups.push({ type, label, count: 0, items: [] });
          continue;
        }
        path = `${type}?subject=${encodeURIComponent(`Patient/${patientId}`)}&_count=100`;
      }

      const resp = await SatuSehatPlaybookService.fhirGet(path, settings);
      const json = resp.json && typeof resp.json === 'object' ? resp.json : null;
      if (resp.error || Number(resp.http_code) >= 400 || !json || json.resourceType === 'OperationOutcome') {
        result.warnings.push(`${type}: ${resp.error || `HTTP ${resp.http_code}`}`);
        result.groups.push({ type, label, count: 0, items: [] });
        continue;
      }

      let resources = [];
      if (json.resourceType === type) {
        resources.push(json);
      } else if (json.resourceType === 'Bundle') {
        for (const entry of Array.isArray(json.entry) ? json.entry : []) {
          const resource = entry?.resource;
          if (resource && resource.resourceType === type) resources.push(resource);
        }
      }

      if (type === 'MedicationStatement') {
        const encounterRef = `Encounter/${encounterId}`;
        resources = resources.filter((r) => String(r?.context?.reference ?? '') === encounterRef);
      }
      if (type === 'Goal') {
        resources = resources.filter((r) => goalIds.has(String(r?.id ?? '')));
      }

      const items = resources.map((r) => summarizeResource(r, type));
      result.groups.push({ type, label, count: items.length, items });
    }

    result.status = 'success';
    result.message = 'Data ERM SATUSEHAT berhasil dimuat.';
    return result;
  }

  static async encounterGoalIds(noRawat) {
    const ids = new Set();
    const rows = await safeQuery(
      `SELECT resource_id FROM ${TABLE_MANUAL}
       WHERE no_rawat = ? AND resource_type = 'Goal' AND status = 'terkirim'
       AND resource_id LIKE 'Goal/%'`,
      [noRawat]
    );
    for (const row of rows || []) {
      const ref = String(row?.resource_id ?? '').trim();
      if (ref.startsWith('Goal/') && ref.length > 5) ids.add(ref.slice(5));
    }
    return ids;
  }

  /**
   * Susun playbook Rawat Jalan (board) untuk satu kunjungan.
   * Mengikuti getPlaybookralan($no_rawat) pada plugin Satu Sehat mLITE.
   */
  static async getBoard(noRawat) {
    const nomor = SatuSehatRmeService.normalizeNoRawat(noRawat);
    if (!nomor) return null;
    const visit = await SatuSehatPlaybookService.getVisit(nomor);
    if (!visit) return null;

    const settings = await SatuSehatRmeService.getSettings();
    const mapping = await SatuSehatPlaybookService.getVisitMapping(nomor);
    const encounterId = await SatuSehatPlaybookService.getEncounterId(nomor, mapping);

    let patientId = String(mapping?.patient_id ?? '').trim();
    if (!patientId && visit.no_ktp) {
      patientId = await SatuSehatRmeService.lookupPatientIdByNik(visit.no_ktp, settings);
    }
    let practitionerId = String(mapping?.practitioner_id ?? '').trim();
    if (!practitionerId) {
      const rows = await safeQuery(
        `SELECT practitioner_id FROM ${TABLE_PRAKTISI} WHERE kd_dokter = ? LIMIT 1`,
        [String(visit.kd_dokter ?? '')]
      );
      practitionerId = String(rows?.[0]?.practitioner_id ?? '').trim();
    }
    let locationId = String(mapping?.location_id ?? '').trim();
    if (!locationId) {
      const rows = await safeQuery(
        `SELECT id_lokasi_satusehat FROM ${TABLE_LOKASI} WHERE kode = ? LIMIT 1`,
        [String(visit.kd_poli ?? '')]
      );
      locationId = String(rows?.[0]?.id_lokasi_satusehat ?? '').trim();
    }
    const organizationId = String(mapping?.organization_id ?? '').trim()
      || SatuSehatRmeService.getSetting(settings, 'organizationid');

    const checks = { patient: patientId, practitioner: practitionerId, location: locationId, organization: organizationId };

    // Sent keys & entry ids dari mapping kunjungan.
    let resourceMap = {};
    try {
      resourceMap = mapping?.resource_map ? JSON.parse(String(mapping.resource_map)) : {};
    } catch (error) {
      resourceMap = {};
    }
    const sentKeyCounts = {};
    for (const key of Array.isArray(resourceMap?._sent_keys) ? resourceMap._sent_keys : []) {
      const text = String(key ?? '');
      if (!text) continue;
      sentKeyCounts[text] = (sentKeyCounts[text] ?? 0) + 1;
    }
    const sentTypeCounts = {};
    for (const [key, count] of Object.entries(sentKeyCounts)) {
      const type = key.split(';')[0];
      sentTypeCounts[type] = (sentTypeCounts[type] ?? 0) + count;
    }

    // State langkah & record manual.
    const stateRows = (await safeQuery(`SELECT * FROM ${TABLE_STATE} WHERE no_rawat = ?`, [nomor])) || [];
    const states = {};
    for (const row of stateRows) states[String(row?.step_id ?? '')] = row;

    const manualRows = (await safeQuery(
      `SELECT * FROM ${TABLE_MANUAL} WHERE no_rawat = ? ORDER BY updated_at DESC, created_at DESC`,
      [nomor]
    )) || [];
    const manualByStep = {};
    for (const row of manualRows) {
      const stepId = String(row?.step_id ?? '');
      if (!stepId) continue;
      if (!manualByStep[stepId]) manualByStep[stepId] = [];
      manualByStep[stepId].push(row);
    }

    // Ringkasan Encounter di SATUSEHAT untuk kartu "Kunjungan berjalan" (langkah 2b).
    let encounterSummary = null;
    if (encounterId) {
      const encResp = await SatuSehatPlaybookService.fhirGet(`Encounter/${encodeURIComponent(encounterId)}`, settings);
      const encJson = encResp.json && typeof encResp.json === 'object' ? encResp.json : null;
      if (Number(encResp.http_code) === 200 && encJson && encJson.resourceType === 'Encounter') {
        const loc = Array.isArray(encJson.location) && encJson.location[0] && typeof encJson.location[0] === 'object'
          ? encJson.location[0]
          : {};
        const locRef = String(loc?.location?.reference ?? '');
        encounterSummary = {
          ok: true,
          id: encounterId,
          status: String(encJson.status ?? ''),
          location_id: locRef.startsWith('Location/') ? locRef.slice(9) : '',
          location_display: String(loc?.location?.display ?? ''),
          period_start: String(encJson?.period?.start ?? ''),
          history_count: Array.isArray(encJson.statusHistory) ? encJson.statusHistory.length : 0,
          location_count: Array.isArray(encJson.location) ? encJson.location.length : 0
        };
      } else {
        encounterSummary = {
          ok: false,
          id: encounterId,
          error: encResp.error || `Gagal mengambil Encounter (HTTP ${encResp.http_code}).`
        };
      }
    }

    // Keluhan Utama (3a): ambil dari pemeriksaan_ranap bila rawat inap, else pemeriksaan_ralan.
    const isRawatInap = /ranap|inap/i.test(String(visit.status_lanjut ?? ''));
    const keluhanTable = isRawatInap ? 'pemeriksaan_ranap' : 'pemeriksaan_ralan';
    const keluhanRows = await safeQuery(
      `SELECT tgl_perawatan, jam_rawat, keluhan FROM ${keluhanTable}
       WHERE no_rawat = ? AND TRIM(COALESCE(keluhan, '')) <> ''
       ORDER BY tgl_perawatan DESC, jam_rawat DESC LIMIT 1`,
      [nomor]
    );
    const keluhanRow = keluhanRows?.[0] || null;

    // Hasil Pemeriksaan Fisik (4): semua baris tanda vital & pemeriksaan dari tabel pemeriksaan.
    const fisikCols = ['suhu_tubuh', 'tensi', 'nadi', 'respirasi', 'tinggi', 'berat', 'gcs'];
    if (isRawatInap) fisikCols.push('spo2');
    const fisikSelect = ['tgl_perawatan', 'jam_rawat', ...fisikCols, 'pemeriksaan'];
    const fisikWhere = [...fisikCols, 'pemeriksaan']
      .map((c) => `TRIM(COALESCE(\`${c}\`, '')) <> ''`)
      .join(' OR ');
    const fisikRows = await safeQuery(
      `SELECT ${fisikSelect.map((c) => `\`${c}\``).join(', ')} FROM ${keluhanTable}
       WHERE no_rawat = ? AND (${fisikWhere})
       ORDER BY tgl_perawatan DESC, jam_rawat DESC`,
      [nomor]
    );
    const fisikItems = (fisikRows || []).map((r) => {
      const values = {};
      for (const c of fisikCols) {
        const v = String(r[c] ?? '').trim();
        if (v) values[c] = v;
      }
      const pemeriksaan = String(r.pemeriksaan ?? '').trim();
      if (pemeriksaan) values.pemeriksaan = pemeriksaan;
      return {
        tgl_perawatan: toDateStr(r.tgl_perawatan),
        jam_rawat: String(r.jam_rawat ?? ''),
        values
      };
    });

    // Laboratorium (10.2 ServiceRequest): header permintaan_lab + item permintaan_pemeriksaan_lab.
    const labOrderRows = await safeQuery(
      `SELECT noorder, tgl_permintaan, jam_permintaan, tgl_sampel, jam_sampel, tgl_hasil, jam_hasil,
              dokter_perujuk, status, kategori
       FROM permintaan_lab WHERE no_rawat = ?
       ORDER BY tgl_permintaan DESC, jam_permintaan DESC, noorder DESC`,
      [nomor]
    );
    const labItemRows = await safeQuery(
      `SELECT pp.noorder, pp.kd_jenis_prw, pp.stts_bayar, j.nm_perawatan
       FROM permintaan_pemeriksaan_lab pp
       INNER JOIN permintaan_lab pl ON pl.noorder = pp.noorder
       LEFT JOIN jns_perawatan_lab j ON j.kd_jenis_prw = pp.kd_jenis_prw
       WHERE pl.no_rawat = ?`,
      [nomor]
    );
    const labItemsByOrder = {};
    for (const it of labItemRows || []) {
      const key = String(it.noorder ?? '');
      if (!labItemsByOrder[key]) labItemsByOrder[key] = [];
      labItemsByOrder[key].push({
        kd_jenis_prw: String(it.kd_jenis_prw ?? ''),
        nm_perawatan: String(it.nm_perawatan ?? ''),
        stts_bayar: String(it.stts_bayar ?? '')
      });
    }
    const labRequests = (labOrderRows || []).map((o) => ({
      noorder: String(o.noorder ?? ''),
      tgl_permintaan: labDate(o.tgl_permintaan),
      jam_permintaan: String(o.jam_permintaan ?? ''),
      tgl_sampel: labDate(o.tgl_sampel),
      jam_sampel: String(o.jam_sampel ?? ''),
      tgl_hasil: labDate(o.tgl_hasil),
      jam_hasil: String(o.jam_hasil ?? ''),
      dokter_perujuk: String(o.dokter_perujuk ?? ''),
      status: String(o.status ?? ''),
      kategori: String(o.kategori ?? ''),
      items: labItemsByOrder[String(o.noorder ?? '')] || []
    }));

    // Laboratorium (10.3 Specimen): waktu sampel dari permintaan_lab.
    const labSpecimens = labRequests
      .filter((o) => o.tgl_sampel || (o.jam_sampel && o.jam_sampel !== '00:00:00'))
      .map((o) => ({
        noorder: o.noorder,
        tgl_sampel: o.tgl_sampel,
        jam_sampel: o.jam_sampel,
        kategori: o.kategori,
        items: o.items
      }));

    // Laboratorium (10.4 Observation): periksa_lab + detail_periksa_lab + template_laboratorium.
    const labResultRows = await safeQuery(
      `SELECT p.kd_jenis_prw, p.tgl_periksa, p.jam, p.status, j.nm_perawatan,
              d.id_template, d.nilai, d.nilai_rujukan, d.keterangan, t.Pemeriksaan, t.satuan
       FROM periksa_lab p
       LEFT JOIN jns_perawatan_lab j ON j.kd_jenis_prw = p.kd_jenis_prw
       LEFT JOIN detail_periksa_lab d
         ON d.no_rawat = p.no_rawat AND d.kd_jenis_prw = p.kd_jenis_prw
         AND d.tgl_periksa = p.tgl_periksa AND d.jam = p.jam
       LEFT JOIN template_laboratorium t ON t.id_template = d.id_template
       WHERE p.no_rawat = ?
       ORDER BY p.tgl_periksa DESC, p.jam DESC, t.urut ASC, d.id_template ASC`,
      [nomor]
    );
    const labResultGroups = [];
    const labGroupIndex = {};
    for (const r of labResultRows || []) {
      const key = `${r.kd_jenis_prw}|${toDateStr(r.tgl_periksa)}|${r.jam}`;
      if (!(key in labGroupIndex)) {
        labGroupIndex[key] = labResultGroups.length;
        labResultGroups.push({
          kd_jenis_prw: String(r.kd_jenis_prw ?? ''),
          nm_perawatan: String(r.nm_perawatan ?? ''),
          tgl_periksa: labDate(r.tgl_periksa),
          jam: String(r.jam ?? ''),
          status: String(r.status ?? ''),
          details: []
        });
      }
      if (r.id_template != null || String(r.nilai ?? '').trim()) {
        labResultGroups[labGroupIndex[key]].details.push({
          nama: String(r.Pemeriksaan ?? ''),
          nilai: String(r.nilai ?? '').trim(),
          satuan: String(r.satuan ?? ''),
          nilai_rujukan: String(r.nilai_rujukan ?? '').trim(),
          keterangan: String(r.keterangan ?? '').trim()
        });
      }
    }

    const remainingTypeCounts = { ...sentTypeCounts };
    const built = [];
    for (const step of STEPS) {
      const state = states[step.id] || null;
      const row = {
        id: step.id,
        cluster: step.cluster,
        label: step.label,
        code: String(step.code ?? ''),
        resource_label: String(step.resource_label ?? ''),
        desc: String(step.desc ?? ''),
        type: step.check ? 'check' : 'resource',
        required: Boolean(step.required),
        primary: Boolean(step.primary),
        total: 0,
        sent: 0,
        remaining: 0,
        ref_id: '',
        counts_text: '',
        status: '',
        badge_class: 'label label-default',
        badge_text: '',
        locked: false,
        lock_reason: '',
        can_send: false,
        last_message: state ? String(state.message ?? '') : '',
        last_at: state ? String(state.updated_at ?? '') : '',
        manual_items: [],
        manual_count: 0
      };

      if (step.check) {
        const value = String(checks[step.check] ?? '');
        row.ref_id = value;
        row.status = value ? 'tersedia' : 'belum';
        row.badge_class = value ? 'label label-success' : 'label label-warning';
        row.badge_text = value ? 'TERSEDIA' : 'BELUM ADA';
        row.counts_text = value ? shortId(value) : 'Belum dipetakan';
        built.push(row);
        continue;
      }

      // Resource steps: hitung resource terkirim berdasarkan tipe resource.
      const groups = Array.isArray(step.groups) ? step.groups : [];
      const allowedTypes = Array.isArray(step.types) && step.types.length
        ? step.types
        : (groups.length ? [step.resource_label] : []);
      let sentMatched = 0;
      for (const type of allowedTypes) {
        const available = remainingTypeCounts[type] ?? 0;
        if (available > 0) {
          sentMatched += available;
          remainingTypeCounts[type] = 0;
        }
      }

      if (step.id === 'pembukaan.kunjungan') {
        const missing = [];
        const labels = {
          patient: 'Identitas Pasien',
          practitioner: 'Praktisi / DPJP',
          location: 'Lokasi / Poliklinik',
          organization: 'Organisasi Faskes'
        };
        for (const [key, label] of Object.entries(labels)) {
          if (!String(checks[key] ?? '').trim()) missing.push(label);
        }
        if (missing.length) {
          row.locked = true;
          row.lock_reason = `Lengkapi prasyarat: ${missing.join(', ')}.`;
        }
      } else if (!encounterId) {
        row.locked = true;
        row.lock_reason = 'Encounter belum terkirim. Kirim langkah Pendaftaran Kunjungan lebih dulu.';
      }

      const stateTotal = Number(state?.total || 0);
      const stateSent = Number(state?.sent || 0);
      const total = Math.max(stateTotal, sentMatched);
      const sent = Math.max(stateSent, sentMatched);
      row.total = total;
      row.sent = sent;
      row.remaining = Math.max(0, total - sent);
      row.counts_text = total > 0
        ? `${sent}/${total} resource terkirim`
        : 'Tidak ada data pada kunjungan ini';

      if (total === 0) {
        row.status = 'kosong';
        if (row.required) {
          row.badge_class = 'label label-warning';
          row.badge_text = 'BELUM';
        } else {
          row.badge_class = 'label label-default';
          row.badge_text = 'OPSIONAL';
        }
        row.locked = false;
        row.lock_reason = '';
      } else if (sent >= total) {
        row.status = 'terkirim';
        row.badge_class = 'label label-success';
        row.badge_text = 'TERKIRIM';
        row.locked = false;
        row.lock_reason = '';
      } else {
        const stateStatus = String(state?.status ?? '');
        if (sent === 0 && ['gagal', 'invalid'].includes(stateStatus)) {
          row.status = stateStatus;
          row.badge_class = stateStatus === 'invalid' ? 'label label-warning' : 'label label-danger';
          row.badge_text = stateStatus === 'invalid' ? 'INVALID' : 'GAGAL';
        } else if (sent > 0) {
          row.status = 'sebagian';
          row.badge_class = 'label label-info';
          row.badge_text = 'SEBAGIAN';
        } else if (row.locked) {
          row.status = 'terkunci';
          row.badge_class = 'label label-default';
          row.badge_text = 'TERKUNCI';
        } else {
          row.status = 'siap';
          row.badge_class = 'label label-primary';
          row.badge_text = 'SIAP KIRIM';
        }
        row.can_send = !row.locked && ['siap', 'sebagian', 'gagal', 'invalid'].includes(row.status);
      }

      // Record manual pada langkah ini.
      const items = [];
      for (const manual of manualByStep[step.id] || []) {
        const status = String(manual?.status ?? 'draft');
        let badge = 'label label-default';
        if (status === 'terkirim') badge = 'label label-success';
        else if (status === 'gagal') badge = 'label label-danger';
        else if (status === 'invalid') badge = 'label label-warning';
        items.push({
          id: String(manual?.id ?? ''),
          resource_type: String(manual?.resource_type ?? ''),
          status,
          status_text: status.toUpperCase(),
          badge_class: badge,
          resource_id: String(manual?.resource_id ?? ''),
          message: String(manual?.message ?? ''),
          updated_at: String(manual?.updated_at ?? '')
        });
      }
      row.manual_items = items;
      row.manual_count = items.length;
      const sentManual = items.filter((item) => item.status === 'terkirim').length;

      if (step.id === 'pembukaan.pasien') {
        if (patientId) {
          row.status = 'terkirim';
          row.badge_class = 'label label-success';
          row.badge_text = '1 terkirim';
          row.counts_text = '1 resource terkirim';
        }
      } else if (sentManual > 0) {
        row.total = Math.max(row.total, sentManual);
        row.sent = Math.max(row.sent, sentManual);
        row.remaining = 0;
        row.status = 'terkirim';
        row.badge_class = 'label label-success';
        row.badge_text = `${row.sent} terkirim`;
        row.counts_text = `${sentManual} resource terkirim`;
        row.locked = false;
        row.lock_reason = '';
        if (step.id === 'klaim.tempel_akun') row.can_send = false;
      }

      // Pendaftaran Kunjungan (2a): status Terkirim bila Encounter sudah ada,
      // dan tampilkan detail kunjungan dari reg_periksa.
      if (step.id === 'pembukaan.kunjungan') {
        row.visit_detail = {
          no_rawat: String(visit.no_rawat ?? ''),
          no_rkm_medis: String(visit.no_rkm_medis ?? ''),
          nm_pasien: String(visit.nm_pasien ?? ''),
          no_ktp: String(visit.no_ktp ?? ''),
          tgl_registrasi: toDateStr(visit.tgl_registrasi),
          jam_reg: String(visit.jam_reg ?? ''),
          kd_poli: String(visit.kd_poli ?? ''),
          nm_poli: String(visit.nm_poli ?? ''),
          kd_dokter: String(visit.kd_dokter ?? ''),
          nm_dokter: String(visit.nm_dokter ?? ''),
          status_lanjut: String(visit.status_lanjut ?? ''),
          stts: String(visit.stts ?? ''),
          status_bayar: String(visit.status_bayar ?? ''),
          biaya_reg: String(visit.biaya_reg ?? '')
        };
        row.encounter_id = encounterId;
        if (encounterId) {
          const sentCount = Math.max(row.sent, 1);
          row.total = Math.max(row.total, sentCount);
          row.sent = sentCount;
          row.remaining = 0;
          row.status = 'terkirim';
          row.badge_class = 'label label-success';
          row.badge_text = `${sentCount} terkirim`;
          row.counts_text = `${sentCount} resource terkirim`;
          row.locked = false;
          row.lock_reason = '';
          row.can_send = false;
        }
      }

      // Keluhan Utama (3a): tampilkan keluhan dari pemeriksaan_ralan / pemeriksaan_ranap.
      if (step.id === 'asesmen.kondisi') {
        row.keluhan_utama = {
          source: keluhanTable,
          keluhan: String(keluhanRow?.keluhan ?? '').trim(),
          tgl_perawatan: toDateStr(keluhanRow?.tgl_perawatan),
          jam_rawat: String(keluhanRow?.jam_rawat ?? '')
        };
      }

      // Hasil Pemeriksaan Fisik (4): tampilkan semua data dari pemeriksaan_ralan / pemeriksaan_ranap.
      if (step.id === 'asesmen.observasi') {
        row.pemeriksaan_fisik = {
          source: keluhanTable,
          items: fisikItems
        };
      }

      // Laboratorium (10.2, 10.3, 10.4): tampilkan data dari tabel laboratorium.
      if (step.id === 'penunjang.lab_permintaan') {
        row.lab_permintaan = { items: labRequests };
      }
      if (step.id === 'penunjang.lab_spesimen') {
        row.lab_spesimen = { items: labSpecimens };
      }
      if (step.id === 'penunjang.lab_hasil') {
        row.lab_hasil = { groups: labResultGroups };
      }

      // Masuk Ruang Pemeriksaan (2b): kartu "Kunjungan berjalan" dari Encounter SATUSEHAT.
      if (step.id === 'pembukaan.ruang_pemeriksaan' && encounterSummary) {
        row.encounter_summary = encounterSummary;
      }

      built.push(row);
    }

    // Progress langkah berdata yang terkirim.
    let doneSteps = 0;
    let availableSteps = 0;
    for (const row of built) {
      if (row.type === 'check') continue;
      if (row.total > 0) {
        availableSteps += 1;
        if (row.status === 'terkirim') doneSteps += 1;
      }
    }
    const progressPercent = availableSteps > 0 ? Math.round((doneSteps / availableSteps) * 100) : 0;
    const progressText = availableSteps > 0
      ? `${doneSteps}/${availableSteps} langkah berdata sudah terkirim`
      : 'Belum ada resource yang bisa dikirim';

    const clusters = Object.entries(CLUSTERS).map(([key, label]) => {
      const steps = built.filter((row) => row.cluster === key);
      const done = steps.filter((row) => row.status === 'terkirim').length;
      return {
        key,
        label,
        steps,
        total: steps.length,
        done,
        percent: steps.length > 0 ? Math.round((done / steps.length) * 100) : 0
      };
    });

    return {
      no_rawat: nomor,
      no_rkm_medis: String(visit.no_rkm_medis ?? ''),
      nm_pasien: String(visit.nm_pasien ?? ''),
      tgl_registrasi: toDateStr(visit.tgl_registrasi),
      jam_reg: String(visit.jam_reg ?? ''),
      nm_poli: String(visit.nm_poli ?? ''),
      nm_dokter: String(visit.nm_dokter ?? ''),
      kd_dokter: String(visit.kd_dokter ?? ''),
      status_kirim: String(mapping?.status_kirim ?? 'belum'),
      encounter_id: encounterId,
      patient_id: patientId,
      practitioner_id: practitionerId,
      location_id: locationId,
      organization_id: organizationId,
      clusters,
      done_steps: doneSteps,
      total_steps: availableSteps,
      progress_percent: progressPercent,
      progress_text: progressText
    };
  }
}

export default SatuSehatPlaybookService;

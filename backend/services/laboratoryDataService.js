import dotenv from 'dotenv';
import DigitalFilesService from './digitalFilesService.js';
import { acquireConnection, createServicePool } from '../config/database.js';

dotenv.config();

// Pool bersama untuk service ini. Sebelumnya setiap request membuka koneksi
// MySQL baru (mysql.createConnection) lalu menutupnya, sehingga handshake ke
// server database terjadi terus-menerus. timezone tetap +00:00 agar nilai
// tanggal yang dikembalikan tidak berubah.
const laboratoryPool = createServicePool(
  { timezone: '+00:00' },
  { connectionLimit: Number(process.env.DB_LAB_POOL_LIMIT || 5), label: 'laboratory' }
);

class LaboratoryDataService {
  async getConnection() {
    return await acquireConnection(laboratoryPool);
  }

  normalizeStatusRawat(value) {
    const normalizedValue = String(value || '').trim().toLowerCase();

    if (normalizedValue === 'ranap' || normalizedValue === 'rawat inap') {
      return 'ranap';
    }

    if (
      normalizedValue === 'igd' ||
      normalizedValue === 'gawat darurat' ||
      normalizedValue === 'instalasi gawat darurat'
    ) {
      return 'ralan';
    }

    if (normalizedValue === 'ralan' || normalizedValue === 'rawat jalan') {
      return 'ralan';
    }

    return null;
  }

  normalizeKlinis(value) {
    return String(value ?? '').trim();
  }

  normalizeDate(value) {
    const normalizedValue = String(value || '').trim();
    if (!normalizedValue) {
      return null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(normalizedValue)) {
      return normalizedValue;
    }

    const parsedDate = new Date(normalizedValue);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new Error('Tanggal tidak valid');
    }

    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  normalizeTime(value) {
    const normalizedValue = String(value || '').trim();
    if (!normalizedValue) {
      return null;
    }

    const fullTimeMatch = normalizedValue.match(/^(\d{2}):(\d{2}):(\d{2})$/);
    if (fullTimeMatch) {
      return `${fullTimeMatch[1]}:${fullTimeMatch[2]}:${fullTimeMatch[3]}`;
    }

    const shortTimeMatch = normalizedValue.match(/^(\d{2}):(\d{2})$/);
    if (shortTimeMatch) {
      return `${shortTimeMatch[1]}:${shortTimeMatch[2]}:00`;
    }

    throw new Error('Jam tidak valid');
  }

  getCurrentSystemDateTime() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    return {
      date: `${year}-${month}-${day}`,
      time: `${hours}:${minutes}:${seconds}`
    };
  }

  async getLaboratoryResponsibleDoctor(connection) {
    const query = `
      SELECT
        TRIM(ms.value) AS kd_dokter,
        COALESCE(TRIM(d.nm_dokter), '') AS nm_dokter
      FROM mlite_settings ms
      LEFT JOIN dokter d ON TRIM(d.kd_dokter) = TRIM(ms.value)
      WHERE ms.module = 'settings' AND ms.field = 'pj_Laboratorium'
      LIMIT 1
    `;

    const [rows] = await connection.execute(query);
    return {
      kd_dokter: String(rows?.[0]?.kd_dokter || '').trim(),
      nm_dokter: String(rows?.[0]?.nm_dokter || '').trim()
    };
  }

  normalizeDuplicateExaminations(rows = []) {
    const duplicates = new Map();

    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const kode = String(row?.kd_jenis_prw || '').trim();
      if (!kode || duplicates.has(kode)) {
        return;
      }

      duplicates.set(kode, {
        kd_jenis_prw: kode,
        nm_perawatan: String(row?.nm_perawatan || '').trim() || kode,
        tanggal: String(row?.tanggal || '').trim()
      });
    });

    return Array.from(duplicates.values());
  }

  async findCompletedLabExaminations(connection, noRawat, examinations = []) {
    const normalizedNoRawat = String(noRawat || '').trim();
    const serviceCodes = (Array.isArray(examinations) ? examinations : [])
      .map((item) => String(item?.kd_jenis_prw || '').trim())
      .filter(Boolean);

    const uniqueServiceCodes = [...new Set(serviceCodes)];

    if (!normalizedNoRawat || uniqueServiceCodes.length === 0) {
      return [];
    }

    const placeholders = uniqueServiceCodes.map(() => '?').join(', ');
    const query = `
      SELECT
        pl.kd_jenis_prw,
        COALESCE(jp.nm_perawatan, '') AS nm_perawatan,
        CONCAT(DATE(pl.tgl_periksa), ' ', COALESCE(pl.jam, '')) AS tanggal
      FROM periksa_lab pl
      LEFT JOIN jns_perawatan_lab jp ON jp.kd_jenis_prw = pl.kd_jenis_prw
      WHERE pl.no_rawat = ?
        AND pl.kd_jenis_prw IN (${placeholders})
      ORDER BY pl.tgl_periksa DESC, pl.jam DESC, pl.kd_jenis_prw ASC
    `;

    const [rows] = await connection.execute(query, [normalizedNoRawat, ...uniqueServiceCodes]);
    return this.normalizeDuplicateExaminations(rows);
  }

  async getLabRequests(no_rawat) {
    const connection = await this.getConnection();
    try {
      const query = `
        SELECT pl.*, d.nm_dokter 
        FROM permintaan_lab pl
        LEFT JOIN dokter d ON pl.dokter_perujuk = d.kd_dokter
        WHERE pl.no_rawat = ?
        ORDER BY pl.tgl_permintaan DESC, pl.jam_permintaan DESC
      `;
      
      const [rows] = await connection.execute(query, [no_rawat]);
      return rows;
    } finally {
      connection.release();
    }
  }

  async getLabRequestDetails(noorder) {
    const connection = await this.getConnection();
    try {
      // Get laboratory request examinations
      const examinationQuery = `
        SELECT ppl.*, jpl.nm_perawatan, jpl.total_byr
        FROM permintaan_pemeriksaan_lab ppl
        LEFT JOIN jns_perawatan_lab jpl ON ppl.kd_jenis_prw = jpl.kd_jenis_prw
        WHERE ppl.noorder = ?
      `;
      
      // Get laboratory request details
      const detailQuery = `
        SELECT pdpl.*, jpl.nm_perawatan, tl.Pemeriksaan as template_name
        FROM permintaan_detail_permintaan_lab pdpl
        LEFT JOIN jns_perawatan_lab jpl ON pdpl.kd_jenis_prw = jpl.kd_jenis_prw
        LEFT JOIN template_laboratorium tl ON pdpl.id_template = tl.id_template
        WHERE pdpl.noorder = ?
      `;
      const klinisQuery = `
        SELECT klinis
        FROM diagnosa_pasien_klinis
        WHERE noorder = ?
        LIMIT 1
      `;
      
      const [[examinations], [details], [klinisRows]] = await Promise.all([
        connection.execute(examinationQuery, [noorder]),
        connection.execute(detailQuery, [noorder]),
        connection.execute(klinisQuery, [noorder])
      ]);
      
      return {
        examinations,
        details,
        klinis: klinisRows?.[0]?.klinis || ''
      };
    } finally {
      connection.release();
    }
  }

  async getLabServices(search = '') {
    const connection = await this.getConnection();
    try {
      const normalizedSearch = String(search || '').trim();
      const params = [];
      const conditions = ["status = '1'"];

      if (normalizedSearch) {
        const searchTerm = `%${normalizedSearch}%`;
        conditions.push('(kd_jenis_prw LIKE ? OR nm_perawatan LIKE ?)');
        params.push(searchTerm, searchTerm);
      }

      const query = `
        SELECT kd_jenis_prw, nm_perawatan, total_byr
        FROM jns_perawatan_lab
        WHERE ${conditions.join(' AND ')}
        ORDER BY nm_perawatan
        LIMIT 100
      `;
      
      const [rows] = await connection.execute(query, params);
      if (!rows.length) {
        return [];
      }

      const serviceCodes = rows
        .map((row) => String(row.kd_jenis_prw || '').trim())
        .filter(Boolean);

      if (!serviceCodes.length) {
        return rows;
      }

      const templateQuery = `
        SELECT
          kd_jenis_prw,
          id_template,
          Pemeriksaan,
          satuan,
          nilai_rujukan_ld,
          nilai_rujukan_la,
          nilai_rujukan_pd,
          nilai_rujukan_pa
        FROM template_laboratorium
        WHERE kd_jenis_prw IN (${serviceCodes.map(() => '?').join(', ')})
        ORDER BY kd_jenis_prw, Pemeriksaan
      `;

      const [templateRows] = await connection.execute(templateQuery, serviceCodes);
      const templatesByServiceCode = templateRows.reduce((result, row) => {
        const serviceCode = String(row.kd_jenis_prw || '').trim();
        if (!serviceCode) {
          return result;
        }

        if (!result.has(serviceCode)) {
          result.set(serviceCode, []);
        }

        result.get(serviceCode).push({
          id_template: row.id_template,
          Pemeriksaan: row.Pemeriksaan,
          satuan: row.satuan,
          nilai_rujukan_ld: row.nilai_rujukan_ld,
          nilai_rujukan_la: row.nilai_rujukan_la,
          nilai_rujukan_pd: row.nilai_rujukan_pd,
          nilai_rujukan_pa: row.nilai_rujukan_pa
        });

        return result;
      }, new Map());

      return rows.map((row) => ({
        ...row,
        templates: templatesByServiceCode.get(String(row.kd_jenis_prw || '').trim()) || []
      }));
    } finally {
      connection.release();
    }
  }

  async getLabTemplates(kd_jenis_prw) {
    const connection = await this.getConnection();
    try {
      const query = `
        SELECT id_template, Pemeriksaan, satuan, nilai_rujukan_ld, nilai_rujukan_la, nilai_rujukan_pd, nilai_rujukan_pa
        FROM template_laboratorium
        WHERE kd_jenis_prw = ?
        ORDER BY Pemeriksaan
      `;
      
      const [rows] = await connection.execute(query, [kd_jenis_prw]);
      return rows;
    } finally {
      connection.release();
    }
  }

  normalizePagination(page = 1, itemsPerPage = 10) {
    const normalizedPage = Math.max(parseInt(page, 10) || 1, 1);
    const normalizedItemsPerPage = parseInt(itemsPerPage, 10) || 10;
    const limit = normalizedItemsPerPage === -1
      ? 10000
      : Math.min(Math.max(normalizedItemsPerPage, 1), 100);
    const offset = limit === 10000 ? 0 : (normalizedPage - 1) * limit;

    return {
      page: normalizedPage,
      limit,
      offset
    };
  }

  buildListFilters({ search = '', date = '', startDate = '', endDate = '' } = {}) {
    const conditions = [];
    const params = [];

    if (search && search.trim()) {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(
        p.nm_pasien LIKE ? OR
        rp.no_rkm_medis LIKE ? OR
        rp.no_rawat LIKE ? OR
        d.nm_dokter LIKE ? OR
        layanan.nm_perawatan LIKE ?
      )`);
      params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (startDate && endDate) {
      conditions.push('rp.tgl_registrasi BETWEEN ? AND ?');
      params.push(startDate, endDate);
    } else if (startDate) {
      conditions.push('rp.tgl_registrasi >= ?');
      params.push(startDate);
    } else if (endDate) {
      conditions.push('rp.tgl_registrasi <= ?');
      params.push(endDate);
    } else {
      const effectiveDate = String(date || '').trim() || this.getCurrentSystemDateTime().date;
      conditions.push('rp.tgl_registrasi = ?');
      params.push(effectiveDate);
    }

    return {
      whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
      params
    };
  }

  async getDailyLabPatients({
    page = 1,
    itemsPerPage = 10,
    search = '',
    date = '',
    startDate = '',
    endDate = ''
  } = {}) {
    const connection = await this.getConnection();
    try {
      const { page: normalizedPage, limit, offset } = this.normalizePagination(page, itemsPerPage);
      const { whereClause, params } = this.buildListFilters({ search, date, startDate, endDate });

      const countQuery = `
        SELECT COUNT(DISTINCT rp.no_rawat) AS total
        FROM reg_periksa rp
        INNER JOIN pasien p ON rp.no_rkm_medis = p.no_rkm_medis
        LEFT JOIN permintaan_lab plr ON plr.no_rawat = rp.no_rawat
        LEFT JOIN dokter d ON plr.dokter_perujuk = d.kd_dokter
        INNER JOIN periksa_lab pl ON rp.no_rawat = pl.no_rawat
        LEFT JOIN jns_perawatan_lab layanan ON pl.kd_jenis_prw = layanan.kd_jenis_prw
        ${whereClause}
      `;

      const listQuery = `
        SELECT
          rp.no_rawat,
          rp.no_rkm_medis,
          rp.tgl_registrasi,
          rp.jam_reg,
          rp.status_lanjut,
          p.nm_pasien,
          p.umur,
          COALESCE(GROUP_CONCAT(DISTINCT d.nm_dokter ORDER BY d.nm_dokter SEPARATOR ' | '), '') AS nm_dokter,
          GROUP_CONCAT(DISTINCT layanan.nm_perawatan ORDER BY layanan.nm_perawatan SEPARATOR ' | ') AS pemeriksaan
        FROM reg_periksa rp
        INNER JOIN pasien p ON rp.no_rkm_medis = p.no_rkm_medis
        LEFT JOIN permintaan_lab plr ON plr.no_rawat = rp.no_rawat
        LEFT JOIN dokter d ON plr.dokter_perujuk = d.kd_dokter
        INNER JOIN periksa_lab pl ON rp.no_rawat = pl.no_rawat
        LEFT JOIN jns_perawatan_lab layanan ON pl.kd_jenis_prw = layanan.kd_jenis_prw
        ${whereClause}
        GROUP BY
          rp.no_rawat,
          rp.no_rkm_medis,
          rp.tgl_registrasi,
          rp.jam_reg,
          rp.status_lanjut,
          p.nm_pasien,
          p.umur
        ORDER BY rp.tgl_registrasi DESC, rp.jam_reg DESC
        ${limit === 10000 ? '' : 'LIMIT ? OFFSET ?'}
      `;

      const [[countRows], [rows]] = await Promise.all([
        connection.execute(countQuery, params),
        connection.execute(listQuery, limit === 10000 ? params : [...params, limit, offset])
      ]);

      const total = Number(countRows?.[0]?.total || 0);
      const totalPages = limit === 10000 ? 1 : Math.max(Math.ceil(total / limit), 1);

      return {
        success: true,
        data: rows.map((row) => ({
          no_rawat: row.no_rawat,
          no_rkm_medis: row.no_rkm_medis,
          tgl_registrasi: row.tgl_registrasi,
          jam_reg: row.jam_reg,
          status_lanjut: row.status_lanjut,
          nm_pasien: row.nm_pasien,
          umur: row.umur,
          nm_dokter: row.nm_dokter,
          pemeriksaan: row.pemeriksaan || ''
        })),
        total,
        page: normalizedPage,
        limit,
        totalPages
      };
    } finally {
      connection.release();
    }
  }

  async getLabPatientDetail(no_rawat) {
    const connection = await this.getConnection();
    try {
      const patientQuery = `
        SELECT
          rp.no_rkm_medis,
          rp.no_rawat,
          rp.status_lanjut,
          rp.kd_pj,
          p.nm_pasien,
          p.umur,
          COALESCE(GROUP_CONCAT(DISTINCT d.nm_dokter ORDER BY d.nm_dokter SEPARATOR ' | '), '') AS nm_dokter,
          GROUP_CONCAT(DISTINCT layanan.nm_perawatan ORDER BY layanan.nm_perawatan SEPARATOR ' | ') AS nm_perawatan
        FROM reg_periksa rp
        INNER JOIN pasien p ON rp.no_rkm_medis = p.no_rkm_medis
        LEFT JOIN permintaan_lab plr ON plr.no_rawat = rp.no_rawat
        LEFT JOIN dokter d ON plr.dokter_perujuk = d.kd_dokter
        INNER JOIN periksa_lab pl ON rp.no_rawat = pl.no_rawat
        LEFT JOIN jns_perawatan_lab layanan ON pl.kd_jenis_prw = layanan.kd_jenis_prw
        WHERE rp.no_rawat = ?
        GROUP BY
          rp.no_rkm_medis,
          rp.no_rawat,
          rp.status_lanjut,
          rp.kd_pj,
          p.nm_pasien,
          p.umur
        LIMIT 1
      `;

      const resultsQuery = `
        SELECT
          dpl.tgl_periksa,
          dpl.jam,
          COALESCE(layanan.nm_perawatan, 'Template Lainnya') AS template_name,
          tl.Pemeriksaan AS pemeriksaan,
          dpl.nilai,
          tl.satuan,
          dpl.nilai_rujukan,
          dpl.keterangan
        FROM detail_periksa_lab dpl
        INNER JOIN template_laboratorium tl ON dpl.id_template = tl.id_template
        LEFT JOIN jns_perawatan_lab layanan ON tl.kd_jenis_prw = layanan.kd_jenis_prw
        WHERE dpl.no_rawat = ?
        ORDER BY dpl.tgl_periksa DESC, dpl.jam ASC, dpl.kd_jenis_prw ASC, dpl.id_template ASC
      `;

      const impressionQuery = `
        SELECT
          no_rawat,
          tgl_periksa,
          jam,
          saran,
          kesan
        FROM saran_kesan_lab
        WHERE no_rawat = ?
        ORDER BY tgl_periksa DESC, jam DESC
        LIMIT 1
      `;

      const attachmentsQuery = `
        SELECT lokasi_file
        FROM berkas_digital_perawatan
        WHERE kode = '005' AND no_rawat = ?
        ORDER BY lokasi_file ASC
      `;

      const doctorPerSheetQuery = `
        SELECT DISTINCT
          pl.tgl_periksa,
          pl.jam,
          pl.kd_dokter,
          COALESCE(d.nm_dokter, '') AS nm_dokter,
          pl.dokter_perujuk AS kd_dokter_perujuk,
          COALESCE(d2.nm_dokter, '') AS nm_dokter_perujuk,
          COALESCE(layanan.nm_perawatan, '') AS nm_perawatan
        FROM periksa_lab pl
        LEFT JOIN dokter d ON pl.kd_dokter = d.kd_dokter
        LEFT JOIN dokter d2 ON pl.dokter_perujuk = d2.kd_dokter
        LEFT JOIN jns_perawatan_lab layanan ON pl.kd_jenis_prw = layanan.kd_jenis_prw
        WHERE pl.no_rawat = ?
      `;

      const responsibleDoctorQuery = `
        SELECT
          pl.kd_dokter,
          COALESCE(d.nm_dokter, '') AS nm_dokter
        FROM periksa_lab pl
        LEFT JOIN dokter d ON pl.kd_dokter = d.kd_dokter
        WHERE pl.no_rawat = ?
        ORDER BY pl.tgl_periksa DESC, pl.jam DESC
        LIMIT 1
      `;

      const [[responsibleDoctorRows], [patientRows], [resultRows], [impressionRows], [attachmentRows], [doctorPerSheetRows]] = await Promise.all([
        connection.execute(responsibleDoctorQuery, [no_rawat]),
        connection.execute(patientQuery, [no_rawat]),
        connection.execute(resultsQuery, [no_rawat]),
        connection.execute(impressionQuery, [no_rawat]),
        connection.execute(attachmentsQuery, [no_rawat]),
        connection.execute(doctorPerSheetQuery, [no_rawat])
      ]);

      const responsibleDoctor = responsibleDoctorRows?.[0] || null;

      const patient = patientRows?.[0];
      if (!patient) {
        throw new Error('Data pasien laboratorium tidak ditemukan');
      }

      // Build map of (tgl_periksa, jam) -> doctor info from periksa_lab
      const doctorBySheet = new Map();
      for (const row of doctorPerSheetRows) {
        const sheetKey = `${String(row.tgl_periksa || '').trim()}|${String(row.jam || '').trim()}`;
        if (!doctorBySheet.has(sheetKey)) {
          doctorBySheet.set(sheetKey, {
            kd_dokter: String(row.kd_dokter || '').trim(),
            nm_dokter: String(row.nm_dokter || '').trim(),
            kd_dokter_perujuk: String(row.kd_dokter_perujuk || '').trim(),
            nm_dokter_perujuk: String(row.nm_dokter_perujuk || '').trim(),
            requested_tests: []
          });
        }

        const doctorSheet = doctorBySheet.get(sheetKey);
        const examinationName = String(row.nm_perawatan || '').trim();
        if (doctorSheet && examinationName && !doctorSheet.requested_tests.includes(examinationName)) {
          doctorSheet.requested_tests.push(examinationName);
        }
      }

      // Build sheets from ALL periksa_lab entries first (even those without detail results)
      const sheetsMap = new Map();
      for (const row of doctorPerSheetRows) {
        const sheetKey = `${String(row.tgl_periksa || '').trim()}|${String(row.jam || '').trim()}`;
        if (!sheetsMap.has(sheetKey)) {
          sheetsMap.set(sheetKey, {
            tgl_periksa: row.tgl_periksa || '',
            jam: row.jam || '',
            kd_dokter: String(row.kd_dokter || '').trim(),
            nm_dokter: String(row.nm_dokter || '').trim(),
            kd_dokter_perujuk: String(row.kd_dokter_perujuk || '').trim(),
            nm_dokter_perujuk: String(row.nm_dokter_perujuk || '').trim(),
            requested_tests: [],
            results: []
          });
        }

        const sheet = sheetsMap.get(sheetKey);
        const examinationName = String(row.nm_perawatan || '').trim();
        if (sheet && examinationName && !sheet.requested_tests.includes(examinationName)) {
          sheet.requested_tests.push(examinationName);
        }
      }

      // Then add results from detail_periksa_lab to existing (or new) sheets
      for (const row of resultRows) {
        const sheetKey = `${String(row.tgl_periksa || '').trim()}|${String(row.jam || '').trim()}`;
        // Create sheet if not already present (e.g., periksa_lab missing but detail exists)
        if (!sheetsMap.has(sheetKey)) {
          const doctorInfo = doctorBySheet.get(sheetKey) || {
            kd_dokter: '',
            nm_dokter: '',
            kd_dokter_perujuk: '',
            nm_dokter_perujuk: '',
            requested_tests: []
          };
          sheetsMap.set(sheetKey, {
            tgl_periksa: row.tgl_periksa || '',
            jam: row.jam || '',
            kd_dokter: doctorInfo.kd_dokter,
            nm_dokter: doctorInfo.nm_dokter,
            kd_dokter_perujuk: doctorInfo.kd_dokter_perujuk,
            nm_dokter_perujuk: doctorInfo.nm_dokter_perujuk,
            requested_tests: doctorInfo.requested_tests || [],
            results: []
          });
        }
        sheetsMap.get(sheetKey).results.push({
          template_name: row.template_name || 'Template Lainnya',
          pemeriksaan: row.pemeriksaan || '',
          nilai: row.nilai || '',
          satuan: row.satuan || '',
          nilai_rujukan: row.nilai_rujukan || '',
          keterangan: row.keterangan || ''
        });
      }

      // Sort sheets by date descending
      const resultSheets = Array.from(sheetsMap.values()).sort((a, b) => {
        const dateCompare = String(b.tgl_periksa || '').localeCompare(String(a.tgl_periksa || ''));
        if (dateCompare !== 0) return dateCompare;
        return String(b.jam || '').localeCompare(String(a.jam || ''));
      });

      // Flatten all results for backward compatibility
      const flatResults = resultRows.map((row) => ({
        template_name: row.template_name || 'Template Lainnya',
        pemeriksaan: row.pemeriksaan || '',
        nilai: row.nilai || '',
        satuan: row.satuan || '',
        nilai_rujukan: row.nilai_rujukan || '',
        keterangan: row.keterangan || ''
      }));

      // #region debug-point A:lab-detail-payload
      fetch("http://127.0.0.1:7777/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:"lab-results-missing",runId:"pre-fix",hypothesisId:"A",location:"backend/services/laboratoryDataService.js:getLabPatientDetail",msg:"[DEBUG] Laboratory detail payload built",data:{no_rawat:String(no_rawat||""),doctorSheetRowsCount:Array.isArray(doctorPerSheetRows)?doctorPerSheetRows.length:0,resultRowsCount:Array.isArray(resultRows)?resultRows.length:0,resultSheetsCount:resultSheets.length,sheets:resultSheets.map((sheet)=>({tgl_periksa:String(sheet?.tgl_periksa||""),jam:String(sheet?.jam||""),requested_tests_count:Array.isArray(sheet?.requested_tests)?sheet.requested_tests.length:0,requested_tests:Array.isArray(sheet?.requested_tests)?sheet.requested_tests:[],results_count:Array.isArray(sheet?.results)?sheet.results.length:0}))},ts:Date.now()})}).catch(()=>{});
      // #endregion

      return {
        success: true,
        data: {
          no_rkm_medis: patient.no_rkm_medis,
          no_rawat: patient.no_rawat,
          nm_pasien: patient.nm_pasien,
          umur: patient.umur,
          status_lanjut: patient.status_lanjut,
          kd_pj: patient.kd_pj,
          nm_dokter: patient.nm_dokter,
          lab_responsible_doctor_code: String(responsibleDoctor?.kd_dokter || '').trim(),
          lab_responsible_doctor_name: String(responsibleDoctor?.nm_dokter || '').trim(),
          nm_perawatan: patient.nm_perawatan || '',
          attachments: attachmentRows.map((row) => {
            const lokasiFile = String(row.lokasi_file || '').trim();
            return {
              lokasi_file: lokasiFile,
              nama_file: DigitalFilesService.extractFileName(lokasiFile),
              url: DigitalFilesService.buildFileUrl(lokasiFile)
            };
          }),
          results: flatResults,
          result_sheets: resultSheets,
          review: impressionRows?.[0] || {
            kesan: '',
            saran: ''
          }
        }
      };
    } finally {
      connection.release();
    }
  }

  async saveLabReview(no_rawat, kesan = '', saran = '', reviewDate, reviewTime) {
    const connection = await this.getConnection();
    try {
      const normalizedNoRawat = String(no_rawat || '').trim();
      const normalizedKesan = String(kesan || '').trim();
      const normalizedSaran = String(saran || '').trim();

      if (!normalizedNoRawat) {
        throw new Error('no_rawat wajib diisi');
      }

      if (!normalizedKesan && !normalizedSaran) {
        throw new Error('Kesan atau saran wajib diisi');
      }

      const currentSystemDateTime = this.getCurrentSystemDateTime();
      const normalizedReviewDate = this.normalizeDate(reviewDate) || currentSystemDateTime.date;
      const normalizedReviewTime = this.normalizeTime(reviewTime) || currentSystemDateTime.time;

      await connection.execute(
        `
          INSERT INTO saran_kesan_lab (no_rawat, tgl_periksa, jam, saran, kesan)
          VALUES (?, ?, ?, ?, ?)
        `,
        [normalizedNoRawat, normalizedReviewDate, normalizedReviewTime, normalizedSaran, normalizedKesan]
      );

      return {
        success: true,
        no_rawat: normalizedNoRawat
      };
    } finally {
      connection.release();
    }
  }

  async createLabRequest(no_rawat, dokter_perujuk, examinations, details, status_rawat, klinis = '', requestDate, requestTime) {
    const connection = await this.getConnection();
    try {
      await connection.beginTransaction();
      const normalizedStatusRawat = this.normalizeStatusRawat(status_rawat) || 'ralan';
      const normalizedKlinis = this.normalizeKlinis(klinis);
      const currentSystemDateTime = this.getCurrentSystemDateTime();
      const normalizedRequestDate = this.normalizeDate(requestDate) || currentSystemDateTime.date;
      const normalizedRequestTime = this.normalizeTime(requestTime) || currentSystemDateTime.time;
      const today = normalizedRequestDate.replace(/-/g, '');
      const [sequenceRows] = await connection.execute(
        `
          SELECT MAX(noorder) AS last_noorder
          FROM permintaan_lab
          WHERE noorder LIKE ?
        `,
        [`PL${today}%`]
      );
      const lastNoorder = sequenceRows[0]?.last_noorder || '';
      const lastSequence = Number(String(lastNoorder).slice(`PL${today}`.length)) || 0;
      const nextSequence = String(lastSequence + 1).padStart(4, '0');
      const noorder = `PL${today}${nextSequence}`;
      
      const insertLabRequestQuery = `
        INSERT INTO permintaan_lab (noorder, no_rawat, tgl_permintaan, jam_permintaan, tgl_sampel, jam_sampel, tgl_hasil, jam_hasil, dokter_perujuk, status, kategori)
        VALUES (?, ?, ?, ?, '0000-00-00', '00:00:00', '0000-00-00', '00:00:00', ?, ?, 'PK')
      `;
      
      await connection.execute(insertLabRequestQuery, [
        noorder,
        no_rawat,
        normalizedRequestDate,
        normalizedRequestTime,
        dokter_perujuk,
        normalizedStatusRawat
      ]);

      if (normalizedKlinis) {
        await connection.execute(
          `
            INSERT INTO diagnosa_pasien_klinis (noorder, klinis)
            VALUES (?, ?)
          `,
          [noorder, normalizedKlinis]
        );
      }
      
      if (examinations && examinations.length > 0) {
        for (const examination of examinations) {
          const insertExaminationQuery = `
            INSERT INTO permintaan_pemeriksaan_lab (noorder, kd_jenis_prw, stts_bayar)
            VALUES (?, ?, 'Belum')
          `;
          await connection.execute(insertExaminationQuery, [noorder, examination.kd_jenis_prw]);
        }
      }
      
      if (details && details.length > 0) {
        for (const detail of details) {
          const insertDetailQuery = `
            INSERT INTO permintaan_detail_permintaan_lab (noorder, kd_jenis_prw, id_template, stts_bayar)
            VALUES (?, ?, ?, 'Belum')
          `;
          await connection.execute(insertDetailQuery, [noorder, detail.kd_jenis_prw, detail.id_template]);
        }
      }
      
      const duplicateExaminations = await this.findCompletedLabExaminations(connection, no_rawat, examinations);
      await connection.commit();
      return {
        success: true,
        noorder,
        status_rawat: normalizedStatusRawat,
        duplicate_examinations: duplicateExaminations
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async updateLabRequest(noorder, examinations, details, status_rawat, username = '', klinis = '') {
    const connection = await this.getConnection();
    try {
      await connection.beginTransaction();
      const normalizedUsername = String(username || '').trim();
      const normalizedStatusRawat = this.normalizeStatusRawat(status_rawat);
      const normalizedKlinis = this.normalizeKlinis(klinis);
      let existingNoRawat = '';

      if (normalizedUsername) {
        const [rows] = await connection.execute(
          'SELECT dokter_perujuk, no_rawat FROM permintaan_lab WHERE noorder = ? LIMIT 1',
          [noorder]
        );

        if (!rows.length) {
          throw new Error('Permintaan laboratorium tidak ditemukan atau sudah dihapus');
        }

        existingNoRawat = String(rows[0].no_rawat || '').trim();

        if (String(rows[0].dokter_perujuk || '').trim() !== normalizedUsername) {
          throw new Error('Anda tidak berhak mengedit permintaan laboratorium ini');
        }
      } else {
        const [rows] = await connection.execute(
          'SELECT no_rawat FROM permintaan_lab WHERE noorder = ? LIMIT 1',
          [noorder]
        );
        existingNoRawat = String(rows?.[0]?.no_rawat || '').trim();
      }

      if (normalizedStatusRawat) {
        await connection.execute(
          'UPDATE permintaan_lab SET status = ? WHERE noorder = ?',
          [normalizedStatusRawat, noorder]
        );
      }
      
      await connection.execute('DELETE FROM diagnosa_pasien_klinis WHERE noorder = ?', [noorder]);
      await connection.execute('DELETE FROM permintaan_pemeriksaan_lab WHERE noorder = ?', [noorder]);
      await connection.execute('DELETE FROM permintaan_detail_permintaan_lab WHERE noorder = ?', [noorder]);

      if (normalizedKlinis) {
        await connection.execute(
          `
            INSERT INTO diagnosa_pasien_klinis (noorder, klinis)
            VALUES (?, ?)
          `,
          [noorder, normalizedKlinis]
        );
      }
      
      if (examinations && examinations.length > 0) {
        for (const examination of examinations) {
          const insertExaminationQuery = `
            INSERT INTO permintaan_pemeriksaan_lab (noorder, kd_jenis_prw, stts_bayar)
            VALUES (?, ?, 'Belum')
          `;
          await connection.execute(insertExaminationQuery, [noorder, examination.kd_jenis_prw]);
        }
      }
      
      if (details && details.length > 0) {
        for (const detail of details) {
          const insertDetailQuery = `
            INSERT INTO permintaan_detail_permintaan_lab (noorder, kd_jenis_prw, id_template, stts_bayar)
            VALUES (?, ?, ?, 'Belum')
          `;
          await connection.execute(insertDetailQuery, [noorder, detail.kd_jenis_prw, detail.id_template]);
        }
      }
      
      const duplicateExaminations = await this.findCompletedLabExaminations(connection, existingNoRawat, examinations);
      await connection.commit();
      return {
        success: true,
        status_rawat: normalizedStatusRawat,
        duplicate_examinations: duplicateExaminations
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async deleteLabRequest(noorder, username = '') {
    const connection = await this.getConnection();
    try {
      const normalizedUsername = String(username || '').trim();

      if (normalizedUsername) {
        const [rows] = await connection.execute(
          'SELECT dokter_perujuk FROM permintaan_lab WHERE noorder = ? LIMIT 1',
          [noorder]
        );

        if (!rows.length) {
          throw new Error('Permintaan laboratorium tidak ditemukan atau sudah dihapus');
        }

        if (String(rows[0].dokter_perujuk || '').trim() !== normalizedUsername) {
          throw new Error('Anda tidak berhak menghapus permintaan laboratorium ini');
        }
      }

      await connection.execute('DELETE FROM diagnosa_pasien_klinis WHERE noorder = ?', [noorder]);
      const deleteQuery = `DELETE FROM permintaan_lab WHERE noorder = ?`;
      
      await connection.execute(deleteQuery, [noorder]);
      return { success: true };
    } finally {
      connection.release();
    }
  }

  /**
   * Perbandingan hasil laboratorium pasien dalam bentuk matriks
   * (baris = item pemeriksaan, kolom = tanggal/jam hasil).
   * mode kunjungan: berdasarkan no_rawat. mode semua kunjungan: berdasarkan No RM
   * dibatasi rentang bulan terakhir.
   */
  async getLabComparison({ no_rawat = '', no_rkm_medis = '', allVisits = false, months = 2 } = {}) {
    const connection = await this.getConnection();
    try {
      const normalizedNoRawat = String(no_rawat || '').trim();
      const normalizedNoRm = String(no_rkm_medis || '').trim();
      const rawAllVisits = String(allVisits ?? '').trim().toLowerCase();
      const useAllVisits = allVisits === true || rawAllVisits === '1' || rawAllVisits === 'true';
      const requestedMonths = Number(months);
      const normalizedMonths = Number.isFinite(requestedMonths) && requestedMonths > 0
        ? Math.min(Math.trunc(requestedMonths), 24)
        : 2;

      if (useAllVisits && !normalizedNoRm) {
        throw new Error('no_rkm_medis is required');
      }

      if (!useAllVisits && !normalizedNoRawat) {
        throw new Error('no_rawat is required');
      }

      const formatYmd = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const periodEndDate = new Date();
      const periodStartDate = new Date();
      periodStartDate.setMonth(periodStartDate.getMonth() - normalizedMonths);
      const periodStart = formatYmd(periodStartDate);
      const periodEnd = formatYmd(periodEndDate);

      const scopeClause = useAllVisits
        ? 'rp.no_rkm_medis = ? AND dpl.tgl_periksa >= ?'
        : 'dpl.no_rawat = ?';
      const scopeParams = useAllVisits ? [normalizedNoRm, periodStart] : [normalizedNoRawat];

      const resultsQuery = `
        SELECT
          dpl.no_rawat,
          dpl.tgl_periksa,
          dpl.jam,
          COALESCE(NULLIF(jpl.nm_perawatan, ''), 'Pemeriksaan Lainnya') AS panel_name,
          COALESCE(NULLIF(tl.Pemeriksaan, ''), '-') AS item_name,
          COALESCE(tl.satuan, '') AS satuan,
          dpl.nilai,
          dpl.nilai_rujukan,
          dpl.keterangan,
          COALESCE(tl.urut, 9999) AS urut
        FROM detail_periksa_lab dpl
        INNER JOIN reg_periksa rp ON rp.no_rawat = dpl.no_rawat
        LEFT JOIN template_laboratorium tl ON tl.id_template = dpl.id_template
        LEFT JOIN jns_perawatan_lab jpl
          ON jpl.kd_jenis_prw = COALESCE(NULLIF(dpl.kd_jenis_prw, ''), tl.kd_jenis_prw)
        WHERE ${scopeClause}
        ORDER BY dpl.tgl_periksa DESC, dpl.jam DESC, panel_name ASC, urut ASC, tl.id_template ASC
      `;

      const patientQuery = `
        SELECT rp.no_rawat, rp.no_rkm_medis, COALESCE(p.nm_pasien, '') AS nm_pasien
        FROM reg_periksa rp
        LEFT JOIN pasien p ON p.no_rkm_medis = rp.no_rkm_medis
        WHERE ${useAllVisits ? 'rp.no_rkm_medis = ?' : 'rp.no_rawat = ?'}
        ORDER BY rp.tgl_registrasi DESC
        LIMIT 1
      `;

      const [[resultRows], [patientRows]] = await Promise.all([
        connection.execute(resultsQuery, scopeParams),
        connection.execute(patientQuery, [useAllVisits ? normalizedNoRm : normalizedNoRawat])
      ]);

      const toDateString = (value) => {
        if (value instanceof Date) {
          return formatYmd(value);
        }
        return String(value || '').slice(0, 10);
      };
      const toTimeString = (value) => {
        if (value instanceof Date) {
          const hours = String(value.getHours()).padStart(2, '0');
          const minutes = String(value.getMinutes()).padStart(2, '0');
          const seconds = String(value.getSeconds()).padStart(2, '0');
          return `${hours}:${minutes}:${seconds}`;
        }
        return String(value || '').slice(0, 8);
      };

      const dates = [];
      const dateIndex = new Map();
      const groups = [];
      const groupIndex = new Map();
      let minDate = '';
      let maxDate = '';

      for (const row of Array.isArray(resultRows) ? resultRows : []) {
        const tglPeriksa = toDateString(row.tgl_periksa);
        if (!tglPeriksa) {
          continue;
        }

        const jamPeriksa = toTimeString(row.jam);
        const dateKey = `${tglPeriksa}|${jamPeriksa}`;

        if (!dateIndex.has(dateKey)) {
          dateIndex.set(dateKey, dates.length);
          dates.push({ key: dateKey, tgl_periksa: tglPeriksa, jam: jamPeriksa });
        }

        if (!minDate || tglPeriksa < minDate) minDate = tglPeriksa;
        if (!maxDate || tglPeriksa > maxDate) maxDate = tglPeriksa;

        const groupName = String(row.panel_name || '').trim() || 'Pemeriksaan Lainnya';
        if (!groupIndex.has(groupName)) {
          groupIndex.set(groupName, groups.length);
          groups.push({ name: groupName, items: [], itemIndex: new Map() });
        }
        const group = groups[groupIndex.get(groupName)];

        const itemName = String(row.item_name || '').trim() || '-';
        const itemKey = itemName.toLowerCase();
        if (!group.itemIndex.has(itemKey)) {
          group.itemIndex.set(itemKey, group.items.length);
          group.items.push({
            name: itemName,
            unit: String(row.satuan || '').trim(),
            reference: '',
            order: Number(row.urut) || 9999,
            values: {}
          });
        }
        const item = group.items[group.itemIndex.get(itemKey)];

        const reference = String(row.nilai_rujukan || '').trim();
        if (!item.reference && reference) {
          item.reference = reference;
        }
        if (!item.unit && String(row.satuan || '').trim()) {
          item.unit = String(row.satuan).trim();
        }

        const rawFlag = String(row.keterangan || '').trim().toUpperCase();
        item.values[dateKey] = {
          value: row.nilai === null || row.nilai === undefined ? '' : String(row.nilai).trim(),
          flag: rawFlag === 'H' || rawFlag === 'L' ? rawFlag : '',
          reference
        };
      }

      const normalizedGroups = groups.map((group) => ({
        name: group.name,
        items: group.items
          .slice()
          .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name))
          .map((item) => ({
            name: item.name,
            unit: item.unit,
            reference: item.reference,
            values: item.values
          }))
      }));

      const patient = patientRows?.[0] || {};

      return {
        success: true,
        data: {
          scope: useAllVisits ? 'patient' : 'visit',
          months: normalizedMonths,
          no_rawat: useAllVisits ? '' : normalizedNoRawat,
          no_rkm_medis: normalizedNoRm || String(patient.no_rkm_medis || '').trim(),
          patient_name: String(patient.nm_pasien || '').trim(),
          period_start: useAllVisits ? periodStart : '',
          period_end: useAllVisits ? periodEnd : '',
          range: { start: minDate, end: maxDate },
          dates,
          groups: normalizedGroups,
          summary: {
            groupCount: normalizedGroups.length,
            itemCount: normalizedGroups.reduce((total, group) => total + group.items.length, 0),
            dateCount: dates.length
          }
        }
      };
    } finally {
      connection.release();
    }
  }
}

export default new LaboratoryDataService();

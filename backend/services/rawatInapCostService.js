import pool from '../config/database.js';

/**
 * Perkiraan biaya rawat inap secara realtime berdasarkan transaksi yang sudah
 * tercatat, lengkap dengan rincian per komponen (item obat, tindakan, lab, rad, operasi, dll).
 *
 * Catatan: tabel `billing` sengaja tidak diikutsertakan karena isinya adalah hasil
 * konsolidasi tagihan kasir yang berpotensi menimbulkan perhitungan ganda.
 */

// Menghitung total biaya operasi. Wajib memakai alias karena sebagian nama kolom
// (akomodasi, bagian_rs, dll) juga ada di tabel paket_operasi.
const operasiBiayaSum = (alias = 'op') => `
  COALESCE(${alias}.biayaoperator1, 0) + COALESCE(${alias}.biayaoperator2, 0) + COALESCE(${alias}.biayaoperator3, 0)
  + COALESCE(${alias}.biayaasisten_operator1, 0) + COALESCE(${alias}.biayaasisten_operator2, 0) + COALESCE(${alias}.biayaasisten_operator3, 0)
  + COALESCE(${alias}.biayainstrumen, 0) + COALESCE(${alias}.biayadokter_anak, 0) + COALESCE(${alias}.biayaperawaat_resusitas, 0)
  + COALESCE(${alias}.biayadokter_anestesi, 0) + COALESCE(${alias}.biayaasisten_anestesi, 0) + COALESCE(${alias}.biayaasisten_anestesi2, 0)
  + COALESCE(${alias}.biayabidan, 0) + COALESCE(${alias}.biayabidan2, 0) + COALESCE(${alias}.biayabidan3, 0) + COALESCE(${alias}.biayaperawat_luar, 0)
  + COALESCE(${alias}.biayaalat, 0) + COALESCE(${alias}.biayasewaok, 0) + COALESCE(${alias}.akomodasi, 0) + COALESCE(${alias}.bagian_rs, 0)
  + COALESCE(${alias}.biaya_omloop, 0) + COALESCE(${alias}.biaya_omloop2, 0) + COALESCE(${alias}.biaya_omloop3, 0)
  + COALESCE(${alias}.biaya_omloop4, 0) + COALESCE(${alias}.biaya_omloop5, 0)
  + COALESCE(${alias}.biayasarpras, 0) + COALESCE(${alias}.biaya_dokter_pjanak, 0) + COALESCE(${alias}.biaya_dokter_umum, 0)
`;

// Daftar komponen beserta query rinciannya. Setiap query mengembalikan:
// name (nama item), qty (jumlah), unit_price (harga satuan, boleh NULL), total (subtotal).
const COMPONENT_QUERIES = [
  {
    key: 'akomodasi',
    label: 'Akomodasi Kamar',
    paramCount: 1,
    sql: `
      SELECT
        CONCAT(ki.kd_kamar, CASE WHEN bg.nm_bangsal IS NULL OR bg.nm_bangsal = '' THEN '' ELSE CONCAT(' - ', bg.nm_bangsal) END) AS name,
        ki.lama AS qty,
        ki.trf_kamar AS unit_price,
        ki.ttl_biaya AS total
      FROM kamar_inap ki
      LEFT JOIN kamar k ON k.kd_kamar = ki.kd_kamar
      LEFT JOIN bangsal bg ON bg.kd_bangsal = k.kd_bangsal
      WHERE ki.no_rawat = ?
      ORDER BY ki.tgl_masuk ASC
    `
  },
  {
    key: 'tindakan_dokter',
    label: 'Tindakan Dokter',
    paramCount: 2,
    sql: `
      SELECT t.name AS name, SUM(t.qty) AS qty, NULL AS unit_price, SUM(t.total) AS total
      FROM (
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rd.kd_jenis_prw) AS name, 1 AS qty, rd.biaya_rawat AS total
        FROM rawat_inap_dr rd
        LEFT JOIN jns_perawatan_inap jp ON jp.kd_jenis_prw = rd.kd_jenis_prw
        WHERE rd.no_rawat = ?
        UNION ALL
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rjd.kd_jenis_prw) AS name, 1 AS qty, rjd.biaya_rawat AS total
        FROM rawat_jl_dr rjd
        LEFT JOIN jns_perawatan jp ON jp.kd_jenis_prw = rjd.kd_jenis_prw
        WHERE rjd.no_rawat = ?
      ) t
      GROUP BY t.name
      ORDER BY total DESC
    `
  },
  {
    key: 'tindakan_paramedis',
    label: 'Tindakan Perawatan / Paramedis',
    paramCount: 4,
    sql: `
      SELECT t.name AS name, SUM(t.qty) AS qty, NULL AS unit_price, SUM(t.total) AS total
      FROM (
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rp.kd_jenis_prw) AS name, 1 AS qty, rp.biaya_rawat AS total
        FROM rawat_inap_pr rp
        LEFT JOIN jns_perawatan_inap jp ON jp.kd_jenis_prw = rp.kd_jenis_prw
        WHERE rp.no_rawat = ?
        UNION ALL
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rdp.kd_jenis_prw) AS name, 1 AS qty, rdp.biaya_rawat AS total
        FROM rawat_inap_drpr rdp
        LEFT JOIN jns_perawatan_inap jp ON jp.kd_jenis_prw = rdp.kd_jenis_prw
        WHERE rdp.no_rawat = ?
        UNION ALL
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rjp.kd_jenis_prw) AS name, 1 AS qty, rjp.biaya_rawat AS total
        FROM rawat_jl_pr rjp
        LEFT JOIN jns_perawatan jp ON jp.kd_jenis_prw = rjp.kd_jenis_prw
        WHERE rjp.no_rawat = ?
        UNION ALL
        SELECT COALESCE(NULLIF(jp.nm_perawatan, ''), rjdp.kd_jenis_prw) AS name, 1 AS qty, rjdp.biaya_rawat AS total
        FROM rawat_jl_drpr rjdp
        LEFT JOIN jns_perawatan jp ON jp.kd_jenis_prw = rjdp.kd_jenis_prw
        WHERE rjdp.no_rawat = ?
      ) t
      GROUP BY t.name
      ORDER BY total DESC
    `
  },
  {
    key: 'obat',
    label: 'Obat & BHP',
    paramCount: 1,
    sql: `
      SELECT
        COALESCE(NULLIF(db.nama_brng, ''), dpo.kode_brng) AS name,
        SUM(dpo.jml) AS qty,
        MAX(dpo.biaya_obat) AS unit_price,
        SUM(dpo.total) AS total
      FROM detail_pemberian_obat dpo
      LEFT JOIN databarang db ON db.kode_brng = dpo.kode_brng
      WHERE dpo.no_rawat = ?
      GROUP BY dpo.kode_brng, db.nama_brng
      ORDER BY total DESC
    `
  },
  {
    key: 'laboratorium',
    label: 'Laboratorium',
    paramCount: 1,
    sql: `
      SELECT
        COALESCE(NULLIF(jl.nm_perawatan, ''), pl.kd_jenis_prw) AS name,
        COUNT(*) AS qty,
        NULL AS unit_price,
        SUM(pl.biaya) AS total
      FROM periksa_lab pl
      LEFT JOIN jns_perawatan_lab jl ON jl.kd_jenis_prw = pl.kd_jenis_prw
      WHERE pl.no_rawat = ?
      GROUP BY pl.kd_jenis_prw, jl.nm_perawatan
      ORDER BY total DESC
    `
  },
  {
    key: 'radiologi',
    label: 'Radiologi',
    paramCount: 1,
    sql: `
      SELECT
        COALESCE(NULLIF(jr.nm_perawatan, ''), pr.kd_jenis_prw) AS name,
        COUNT(*) AS qty,
        NULL AS unit_price,
        SUM(pr.biaya) AS total
      FROM periksa_radiologi pr
      LEFT JOIN jns_perawatan_radiologi jr ON jr.kd_jenis_prw = pr.kd_jenis_prw
      WHERE pr.no_rawat = ?
      GROUP BY pr.kd_jenis_prw, jr.nm_perawatan
      ORDER BY total DESC
    `
  },
  {
    key: 'operasi',
    label: 'Operasi',
    paramCount: 1,
    sql: `
      SELECT
        COALESCE(NULLIF(po.nm_perawatan, ''), NULLIF(op.kode_paket, ''), 'Operasi') AS name,
        1 AS qty,
        NULL AS unit_price,
        (${operasiBiayaSum('op')}) AS total
      FROM operasi op
      LEFT JOIN paket_operasi po ON po.kode_paket = op.kode_paket
      WHERE op.no_rawat = ?
      ORDER BY op.tgl_operasi ASC
    `
  },
  {
    key: 'registrasi',
    label: 'Biaya Registrasi',
    paramCount: 1,
    sql: `
      SELECT
        'Biaya Registrasi' AS name,
        1 AS qty,
        COALESCE(rp.biaya_reg, 0) AS unit_price,
        COALESCE(rp.biaya_reg, 0) AS total
      FROM reg_periksa rp
      WHERE rp.no_rawat = ?
      LIMIT 1
    `
  }
];

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeItem = (row) => ({
  name: String(row.name || '-'),
  qty: toNumber(row.qty),
  unit_price: row.unit_price === null || row.unit_price === undefined ? null : toNumber(row.unit_price),
  total: toNumber(row.total)
});

class RawatInapCostService {
  static async getEstimate(noRawatInput) {
    const noRawat = String(noRawatInput || '').trim();
    if (!noRawat) {
      throw new Error('no_rawat wajib diisi');
    }

    const components = await Promise.all(
      COMPONENT_QUERIES.map(async (component) => {
        try {
          const params = Array.from({ length: component.paramCount }, () => noRawat);
          const [rows] = await pool.execute(component.sql, params);
          const items = (Array.isArray(rows) ? rows : []).map(normalizeItem);
          const total = items.reduce((sum, item) => sum + item.total, 0);

          return {
            key: component.key,
            label: component.label,
            total,
            items
          };
        } catch (error) {
          console.error(`Gagal menghitung komponen biaya ${component.key}:`, error.message);
          return {
            key: component.key,
            label: component.label,
            total: 0,
            items: []
          };
        }
      })
    );

    const total = components.reduce((sum, component) => sum + component.total, 0);

    return {
      success: true,
      data: {
        no_rawat: noRawat,
        components,
        total,
        generated_at: new Date().toISOString()
      }
    };
  }
}

export default RawatInapCostService;

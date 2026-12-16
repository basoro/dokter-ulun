import pool from '../config/database.js';

class SaveExaminationService {
  /**
   * Save examination data to appropriate table based on status_rawat
   * @param {Object} examinationData - Examination data
   * @returns {Promise<Object>} Result object
   */
  static async saveExamination(examinationData) {
    const connection = await pool.getConnection();
    
    try {
      const {
        no_rawat,
        status_rawat,
        tgl_perawatan,
        jam_rawat,
        suhu,
        tensi,
        nadi,
        respirasi,
        tinggi,
        berat,
        spo2,
        gcs,
        kesadaran,
        keluhan,
        pemeriksaan,
        rtl,
        penilaian,
        instruksi,
        evaluasi,
        nip
      } = examinationData;

      console.log('Save examination request:', { no_rawat, status_rawat, tgl_perawatan });

      // Validate required fields
      if (!no_rawat || !status_rawat || !tgl_perawatan || !jam_rawat || !nip) {
        throw new Error('Missing required fields: no_rawat, status_rawat, tgl_perawatan, jam_rawat, nip');
      }

      let result;
      let tableName;

      if (status_rawat === 'Ralan') {
        // Insert into pemeriksaan_ralan table
        tableName = 'pemeriksaan_ralan';
        
        const query = `
          INSERT INTO pemeriksaan_ralan (
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh, tensi, nadi, respirasi,
            tinggi, berat, gcs, keluhan, pemeriksaan, alergi, imun_ke, rtl, penilaian, nip, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
          ON DUPLICATE KEY UPDATE
          suhu_tubuh = VALUES(suhu_tubuh),
          tensi = VALUES(tensi),
          nadi = VALUES(nadi),
          respirasi = VALUES(respirasi),
          tinggi = VALUES(tinggi),
          berat = VALUES(berat),
          gcs = VALUES(gcs),
          keluhan = VALUES(keluhan),
          pemeriksaan = VALUES(pemeriksaan),
          alergi = VALUES(alergi),
          imun_ke = VALUES(imun_ke),
          rtl = VALUES(rtl),
          penilaian = VALUES(penilaian),
          nip = VALUES(nip),
          created_at = NOW()
        `;
        
        const values = [
          no_rawat, tgl_perawatan, jam_rawat, suhu, tensi, nadi, respirasi,
          tinggi, berat, gcs, keluhan, pemeriksaan, 'tidak ada', '-', rtl, penilaian, nip
        ];
        [result] = await connection.execute(query, values);
        
      } else {
        // Insert into pemeriksaan_ranap table
        tableName = 'pemeriksaan_ranap';

        const [existingRows] = await connection.execute(
          `
            SELECT verified_at
            FROM pemeriksaan_ranap
            WHERE no_rawat = ? AND tgl_perawatan = ? AND jam_rawat = ?
            LIMIT 1
          `,
          [no_rawat, tgl_perawatan, jam_rawat]
        );

        if (existingRows.length > 0 && existingRows[0]?.verified_at) {
          throw new Error('SOAP harian rawat inap yang sudah diverifikasi tidak dapat diubah');
        }
        
        const query = `
          INSERT INTO pemeriksaan_ranap (
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh, tensi, nadi, respirasi,
            tinggi, berat, spo2, gcs, keluhan, pemeriksaan, alergi, rtl, penilaian, instruksi, evaluasi, nip
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
          suhu_tubuh = VALUES(suhu_tubuh),
          tensi = VALUES(tensi),
          nadi = VALUES(nadi),
          respirasi = VALUES(respirasi),
          tinggi = VALUES(tinggi),
          berat = VALUES(berat),
          spo2 = VALUES(spo2),
          gcs = VALUES(gcs),
          keluhan = VALUES(keluhan),
          pemeriksaan = VALUES(pemeriksaan),
          alergi = VALUES(alergi),
          rtl = VALUES(rtl),
          penilaian = VALUES(penilaian),
          instruksi = VALUES(instruksi),
          evaluasi = VALUES(evaluasi),
          nip = VALUES(nip)
        `;
        
        const values = [
          no_rawat, tgl_perawatan, jam_rawat, suhu, tensi, nadi, respirasi,
          tinggi, berat, spo2, gcs, keluhan, pemeriksaan, '', rtl, penilaian, instruksi, evaluasi, nip
        ];
        [result] = await connection.execute(query, values);
      }

      console.log(`Examination saved to ${tableName}:`, {
        affectedRows: result.affectedRows,
        insertId: result.insertId
      });

      return {
        success: true,
        message: 'Examination saved successfully',
        table: tableName,
        data: {
          no_rawat,
          tgl_perawatan,
          jam_rawat,
          affectedRows: result.affectedRows,
          action: result.affectedRows === 1 ? 'created' : 'updated'
        }
      };

    } catch (error) {
      console.error('Error saving examination:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Get examination data by no_rawat and date
   * @param {string} no_rawat - Patient admission number
   * @param {string} tgl_perawatan - Treatment date
   * @param {string} status_rawat - Treatment status (Ralan/Ranap)
   * @returns {Promise<Object>} Examination data
   */
  static async getExamination(no_rawat, tgl_perawatan, status_rawat) {
    const connection = await pool.getConnection();
    
    try {
      const tableName = status_rawat === 'Ralan' ? 'pemeriksaan_ralan' : 'pemeriksaan_ranap';
      
      let query;
      if (status_rawat === 'Ralan') {
        query = `
          SELECT 
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh as suhu, tensi, nadi, respirasi,
            tinggi, berat, gcs, keluhan, pemeriksaan, rtl, penilaian, nip
          FROM pemeriksaan_ralan 
          WHERE no_rawat = ? AND tgl_perawatan = ?
          ORDER BY jam_rawat DESC
        `;
      } else {
        query = `
          SELECT 
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh as suhu, tensi, nadi, respirasi,
            tinggi, berat, spo2, gcs, NULL as kesadaran, keluhan, pemeriksaan, rtl, penilaian, instruksi, evaluasi, nip
          FROM pemeriksaan_ranap 
          WHERE no_rawat = ? AND tgl_perawatan = ?
          ORDER BY jam_rawat DESC
        `;
      }
      
      const [rows] = await connection.execute(query, [no_rawat, tgl_perawatan]);
      
      return {
        success: true,
        data: rows,
        table: tableName
      };
      
    } catch (error) {
      console.error('Error getting examination:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Delete examination data
   * @param {string} no_rawat - Patient admission number
   * @param {string} tgl_perawatan - Treatment date
   * @param {string} jam_rawat - Treatment time
   * @param {string} status_rawat - Treatment status (Ralan/Ranap)
   * @returns {Promise<Object>} Result object
   */
  static async deleteExamination(no_rawat, tgl_perawatan, jam_rawat, status_rawat) {
    const connection = await pool.getConnection();
    
    try {
      const tableName = status_rawat === 'Ralan' ? 'pemeriksaan_ralan' : 'pemeriksaan_ranap';
      
      const query = `
        DELETE FROM ${tableName} 
        WHERE no_rawat = ? AND tgl_perawatan = ? AND jam_rawat = ?
      `;
      
      const [result] = await connection.execute(query, [no_rawat, tgl_perawatan, jam_rawat]);
      
      if (result.affectedRows === 0) {
        throw new Error('Examination not found');
      }
      
      return {
        success: true,
        message: 'Examination deleted successfully',
        table: tableName,
        affectedRows: result.affectedRows
      };
      
    } catch (error) {
      console.error('Error deleting examination:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Get examination history for a patient
   * @param {string} no_rawat - Patient admission number
   * @param {string} status_rawat - Treatment status (Ralan/Ranap)
   * @param {number} limit - Number of records to return
   * @returns {Promise<Object>} Examination history
   */
  static async getExaminationHistory(no_rawat, status_rawat, limit = 10) {
    const connection = await pool.getConnection();
    
    try {
      const tableName = status_rawat === 'Ralan' ? 'pemeriksaan_ralan' : 'pemeriksaan_ranap';
      
      let query;
      if (status_rawat === 'Ralan') {
        query = `
          SELECT 
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh as suhu, tensi, nadi, respirasi,
            tinggi, berat, gcs, keluhan, pemeriksaan, rtl, penilaian, nip
          FROM pemeriksaan_ralan 
          WHERE no_rawat = ?
          ORDER BY tgl_perawatan DESC, jam_rawat DESC
          LIMIT ?
        `;
      } else {
        query = `
          SELECT 
            no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh as suhu, tensi, nadi, respirasi,
            tinggi, berat, spo2, gcs, NULL as kesadaran, keluhan, pemeriksaan, rtl, penilaian, instruksi, evaluasi, nip
          FROM pemeriksaan_ranap 
          WHERE no_rawat = ?
          ORDER BY tgl_perawatan DESC, jam_rawat DESC
          LIMIT ?
        `;
      }
      
      const [rows] = await connection.execute(query, [no_rawat, limit]);
      
      return {
        success: true,
        data: rows,
        table: tableName,
        count: rows.length
      };
      
    } catch (error) {
      console.error('Error getting examination history:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Simpan catatan Konsul Terapi ke pemeriksaan_ralan.
   * Hanya no_rawat, rtl (catatan), penilaian ('Konsul Terapi'), nip, dan waktu yang diisi;
   * kolom lain diisi '-'.
   */
  static async saveKonsulTerapi(payload = {}) {
    const noRawat = String(payload.no_rawat || '').trim();
    const catatan = String(payload.catatan ?? payload.rtl ?? '').trim();
    const nip = String(payload.nip || '').trim();

    if (!noRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    if (!nip) {
      throw new Error('Missing required field: nip');
    }

    if (!catatan) {
      throw new Error('Catatan konsul terapi tidak boleh kosong');
    }

    const connection = await pool.getConnection();

    try {
      const query = `
        INSERT INTO pemeriksaan_ralan (
          no_rawat, tgl_perawatan, jam_rawat, suhu_tubuh, tensi, nadi, respirasi,
          tinggi, berat, gcs, keluhan, pemeriksaan, alergi, imun_ke, rtl, penilaian, nip, created_at
        ) VALUES (?, CURDATE(), CURTIME(), '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', ?, 'Konsul Terapi', ?, NOW())
      `;

      const [result] = await connection.execute(query, [noRawat, catatan, nip]);

      return {
        success: true,
        message: 'Konsul terapi berhasil disimpan',
        table: 'pemeriksaan_ralan',
        data: {
          no_rawat: noRawat,
          affectedRows: result.affectedRows
        }
      };
    } catch (error) {
      console.error('Error saving konsul terapi:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Riwayat catatan Konsul Terapi pada pemeriksaan_ralan untuk satu kunjungan.
   */
  static async getKonsulTerapiHistory(noRawat) {
    const normalizedNoRawat = String(noRawat || '').trim();

    if (!normalizedNoRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    const connection = await pool.getConnection();

    try {
      const query = `
        SELECT
          DATE_FORMAT(pr.tgl_perawatan, '%Y-%m-%d') AS tgl_perawatan,
          TIME_FORMAT(pr.jam_rawat, '%H:%i:%s') AS jam_rawat,
          pr.rtl,
          pr.penilaian,
          pr.nip,
          d.nm_dokter,
          pr.created_at
        FROM pemeriksaan_ralan pr
        LEFT JOIN dokter d ON pr.nip = d.kd_dokter
        WHERE pr.no_rawat = ?
        AND pr.penilaian = 'Konsul Terapi'
        ORDER BY pr.tgl_perawatan DESC, pr.jam_rawat DESC, pr.created_at DESC
      `;

      const [rows] = await connection.execute(query, [normalizedNoRawat]);

      return {
        success: true,
        data: rows
      };
    } catch (error) {
      console.error('Error getting konsul terapi history:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Hapus satu catatan Konsul Terapi berdasarkan kunci pemeriksaan_ralan.
   * Hanya baris dengan penilaian 'Konsul Terapi' yang boleh dihapus dari endpoint ini.
   */
  static async deleteKonsulTerapi({ no_rawat, tgl_perawatan, jam_rawat } = {}) {
    const normalizedNoRawat = String(no_rawat || '').trim();
    const normalizedTglPerawatan = String(tgl_perawatan || '').trim();
    const normalizedJamRawat = String(jam_rawat || '').trim();

    if (!normalizedNoRawat || !normalizedTglPerawatan || !normalizedJamRawat) {
      throw new Error('Missing required fields: no_rawat, tgl_perawatan, jam_rawat');
    }

    const connection = await pool.getConnection();

    try {
      const query = `
        DELETE FROM pemeriksaan_ralan
        WHERE no_rawat = ?
        AND tgl_perawatan = ?
        AND jam_rawat = ?
        AND penilaian = 'Konsul Terapi'
      `;

      const [result] = await connection.execute(query, [
        normalizedNoRawat,
        normalizedTglPerawatan,
        normalizedJamRawat
      ]);

      if (result.affectedRows === 0) {
        throw new Error('Data konsul terapi tidak ditemukan');
      }

      return {
        success: true,
        message: 'Konsul terapi berhasil dihapus',
        table: 'pemeriksaan_ralan',
        data: {
          no_rawat: normalizedNoRawat,
          affectedRows: result.affectedRows
        }
      };
    } catch (error) {
      console.error('Error deleting konsul terapi:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Simpan data Monitoring Observasi ke tabel mlite_observasi.
   * Field tabel: td, hr, rr, t, gcs, spo2, akral, urine, ntg, drain, terapy, petugas.
   */
  static async saveObservasi(payload = {}) {
    const noRawat = String(payload.no_rawat || '').trim();
    const petugas = String(payload.petugas || '').trim();

    if (!noRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    const connection = await pool.getConnection();

    try {
      const fields = ['td', 'hr', 'rr', 't', 'gcs', 'spo2', 'akral', 'urine', 'ntg', 'drain', 'terapy'];
      const values = fields.map((field) => String(payload[field] ?? '').trim());

      const query = `
        INSERT INTO mlite_observasi (
          no_rawat, tanggal, jam, td, hr, rr, t, gcs, spo2, akral, urine, ntg, drain, terapy, petugas
        ) VALUES (?, CURDATE(), CURTIME(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const [result] = await connection.execute(query, [noRawat, ...values, petugas]);

      return {
        success: true,
        message: 'Data observasi berhasil disimpan',
        table: 'mlite_observasi',
        data: {
          no_rawat: noRawat,
          affectedRows: result.affectedRows,
          id: result.insertId
        }
      };
    } catch (error) {
      console.error('Error saving observasi:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Riwayat Monitoring Observasi dari tabel mlite_observasi untuk satu kunjungan.
   */
  static async getObservasiHistory(noRawat) {
    const normalizedNoRawat = String(noRawat || '').trim();

    if (!normalizedNoRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    const connection = await pool.getConnection();

    try {
      const query = `
        SELECT
          o.id,
          o.no_rawat,
          DATE_FORMAT(o.tanggal, '%Y-%m-%d') AS tanggal,
          TIME_FORMAT(o.jam, '%H:%i:%s') AS jam,
          o.td, o.hr, o.rr, o.t, o.gcs, o.spo2, o.akral, o.urine, o.ntg, o.drain, o.terapy,
          o.keterangan,
          o.petugas,
          COALESCE(NULLIF(mu.fullname, ''), o.petugas) AS petugas_nama,
          o.created_at, o.updated_at
        FROM mlite_observasi o
        LEFT JOIN mlite_users mu ON mu.username = o.petugas
        WHERE o.no_rawat = ?
        ORDER BY o.tanggal DESC, o.jam DESC, o.created_at DESC
      `;

      const [rows] = await connection.execute(query, [normalizedNoRawat]);

      return {
        success: true,
        data: rows
      };
    } catch (error) {
      console.error('Error getting observasi history:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Hapus satu data Monitoring Observasi berdasarkan id.
   */
  static async deleteObservasi({ id } = {}) {
    const normalizedId = Number(id);

    if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
      throw new Error('Missing required field: id');
    }

    const connection = await pool.getConnection();

    try {
      const query = `DELETE FROM mlite_observasi WHERE id = ?`;
      const [result] = await connection.execute(query, [normalizedId]);

      if (result.affectedRows === 0) {
        throw new Error('Data observasi tidak ditemukan');
      }

      return {
        success: true,
        message: 'Data observasi berhasil dihapus',
        table: 'mlite_observasi',
        data: {
          id: normalizedId,
          affectedRows: result.affectedRows
        }
      };
    } catch (error) {
      console.error('Error deleting observasi:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Simpan/ubah Form GERD-Q ke tabel mlite_gerd.
   * 6 pertanyaan dengan skor 0-3, hasil = jumlah skor.
   */
  static async saveGerd(payload = {}) {
    const noRawat = String(payload.no_rawat || '').trim();
    const petugas = String(payload.petugas || '').trim();

    if (!noRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    if (!petugas) {
      throw new Error('Missing required field: petugas');
    }

    const fields = ['heartburn', 'regurgitasi', 'nyeri_ulu_hati', 'mual', 'sulit_tidur', 'obat_tambahan'];
    const scores = fields.map((field) => {
      const value = Number(payload[field]);

      if (!Number.isFinite(value) || value < 0 || value > 3) {
        throw new Error(`Nilai tidak valid untuk ${field}`);
      }

      return Math.trunc(value);
    });

    const hasil = scores.reduce((total, value) => total + value, 0);

    const connection = await pool.getConnection();

    try {
      const [existing] = await connection.execute(
        'SELECT no_rawat FROM mlite_gerd WHERE no_rawat = ? LIMIT 1',
        [noRawat]
      );

      if (existing.length > 0) {
        const updateQuery = `
          UPDATE mlite_gerd SET
            heartburn = ?, regurgitasi = ?, nyeri_ulu_hati = ?, mual = ?, sulit_tidur = ?, obat_tambahan = ?,
            hasil = ?, petugas = ?
          WHERE no_rawat = ?
        `;

        await connection.execute(updateQuery, [...scores, hasil, petugas, noRawat]);
      } else {
        const insertQuery = `
          INSERT INTO mlite_gerd (
            no_rawat, heartburn, regurgitasi, nyeri_ulu_hati, mual, sulit_tidur, obat_tambahan, hasil, created_at, petugas
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
        `;

        await connection.execute(insertQuery, [noRawat, ...scores, hasil, petugas]);
      }

      return {
        success: true,
        message: 'Form GERD berhasil disimpan',
        table: 'mlite_gerd',
        data: {
          no_rawat: noRawat,
          hasil
        }
      };
    } catch (error) {
      console.error('Error saving gerd:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Ambil Form GERD-Q terbaru untuk satu kunjungan dari tabel mlite_gerd.
   */
  static async getGerd(noRawat) {
    const normalizedNoRawat = String(noRawat || '').trim();

    if (!normalizedNoRawat) {
      throw new Error('Missing required field: no_rawat');
    }

    const connection = await pool.getConnection();

    try {
      const query = `
        SELECT
          g.no_rawat,
          g.heartburn, g.regurgitasi, g.nyeri_ulu_hati, g.mual, g.sulit_tidur, g.obat_tambahan,
          g.hasil,
          g.petugas,
          COALESCE(NULLIF(mu.fullname, ''), g.petugas) AS petugas_nama,
          g.created_at
        FROM mlite_gerd g
        LEFT JOIN mlite_users mu ON mu.username = g.petugas
        WHERE g.no_rawat = ?
        ORDER BY g.created_at DESC
        LIMIT 1
      `;

      const [rows] = await connection.execute(query, [normalizedNoRawat]);

      return {
        success: true,
        data: rows[0] || null
      };
    } catch (error) {
      console.error('Error getting gerd:', error);
      throw error;
    } finally {
      connection.release();
    }
  }
}

export default SaveExaminationService;

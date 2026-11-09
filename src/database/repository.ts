import fs from 'fs';
import path from 'path';
import { pgPool } from './connection';
import { ParsedDicomHierarchy } from '../utils/dicom-tag-parser';

export class PacsRepository {
  private static instance: PacsRepository;

  private constructor() {}

  public static getInstance(): PacsRepository {
    if (!PacsRepository.instance) {
      PacsRepository.instance = new PacsRepository();
    }
    return PacsRepository.instance;
  }

  public async initSchema(): Promise<void> {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const ddl = fs.readFileSync(schemaPath, 'utf-8');
    await pgPool.query(ddl);
  }

  public async indexDicomInstance(
    meta: ParsedDicomHierarchy,
    filePath: string,
    fileSizeBytes: number
  ): Promise<void> {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');

      // 1. Upsert Patient & return patient_pk in a single round-trip
      const patientRes = await client.query<{ patient_pk: number }>(
        `INSERT INTO patients (patient_id, patient_name, patient_birth_date, patient_sex)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (patient_id) DO UPDATE SET
           patient_name = EXCLUDED.patient_name,
           updated_at = CURRENT_TIMESTAMP
         RETURNING patient_pk`,
        [
          meta.patient.patientId,
          meta.patient.patientName,
          meta.patient.patientBirthDate,
          meta.patient.patientSex,
        ]
      );
      const patientPk = patientRes.rows[0].patient_pk;

      // 2. Upsert Study
      await client.query(
        `INSERT INTO studies (
           study_instance_uid, patient_pk, study_id, accession_number,
           study_date, study_time, study_description, referring_physician_name, institution_name
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (study_instance_uid) DO UPDATE SET
           updated_at = CURRENT_TIMESTAMP`,
        [
          meta.study.studyInstanceUid,
          patientPk,
          meta.study.studyId,
          meta.study.accessionNumber,
          meta.study.studyDate,
          meta.study.studyTime,
          meta.study.studyDescription,
          meta.study.referringPhysicianName,
          meta.study.institutionName,
        ]
      );

      // 3. Upsert Series
      await client.query(
        `INSERT INTO series (
           series_instance_uid, study_instance_uid, series_number,
           modality, series_description, body_part_examined, station_name
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (series_instance_uid) DO NOTHING`,
        [
          meta.series.seriesInstanceUid,
          meta.study.studyInstanceUid,
          meta.series.seriesNumber,
          meta.series.modality,
          meta.series.seriesDescription,
          meta.series.bodyPartExamined,
          meta.series.stationName,
        ]
      );

      // 4. Upsert Instance
      await client.query(
        `INSERT INTO instances (
           sop_instance_uid, series_instance_uid, sop_class_uid, instance_number,
           transfer_syntax_uid, image_rows, image_columns, bits_allocated,
           number_of_frames, was_uid_sanitized, original_sop_uid, file_path, file_size_bytes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (sop_instance_uid) DO UPDATE SET
           file_path = EXCLUDED.file_path,
           file_size_bytes = EXCLUDED.file_size_bytes`,
        [
          meta.instance.sopInstanceUid,
          meta.series.seriesInstanceUid,
          meta.instance.sopClassUid,
          meta.instance.instanceNumber,
          meta.instance.transferSyntaxUid,
          meta.instance.rows,
          meta.instance.columns,
          meta.instance.bitsAllocated,
          meta.instance.numberOfFrames,
          meta.instance.wasUidSanitized,
          meta.instance.originalSopUid,
          filePath,
          fileSizeBytes,
        ]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async recomputeStudyCounters(studyUid: string): Promise<void> {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `UPDATE series s SET num_series_instances = (
           SELECT COUNT(*) FROM instances i WHERE i.series_instance_uid = s.series_instance_uid
         ) WHERE s.study_instance_uid = $1`,
        [studyUid]
      );

      await client.query(
        `UPDATE studies SET
           modalities_in_study = COALESCE((
             SELECT STRING_AGG(DISTINCT modality, ',') FROM series WHERE study_instance_uid = $1
           ), ''),
           num_study_series = (
             SELECT COUNT(*) FROM series WHERE study_instance_uid = $1
           ),
           num_study_instances = (
             SELECT COUNT(*) FROM instances i
             JOIN series s ON i.series_instance_uid = s.series_instance_uid
             WHERE s.study_instance_uid = $1
           )
         WHERE study_instance_uid = $1`,
        [studyUid]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async queryStudies(filters: {
    modality?: string;
    patientName?: string;
    accessionNumber?: string;
  }) {
    let sql = `
      SELECT st.*, p.patient_id, p.patient_name, p.patient_birth_date, p.patient_sex
      FROM studies st
      JOIN patients p ON st.patient_pk = p.patient_pk
      WHERE 1=1
    `;
    const values: any[] = [];
    let idx = 1;

    if (filters.modality) {
      sql += ` AND st.modalities_in_study ILIKE $${idx++}`;
      values.push(`%${filters.modality}%`);
    }
    if (filters.patientName) {
      sql += ` AND p.patient_name ILIKE $${idx++}`;
      values.push(`%${filters.patientName}%`);
    }
    if (filters.accessionNumber) {
      sql += ` AND st.accession_number = $${idx++}`;
      values.push(filters.accessionNumber);
    }

    sql += ` ORDER BY st.created_at DESC`;
    const res = await pgPool.query(sql, values);
    return res.rows;
  }

  public async querySeriesByStudy(studyInstanceUid: string) {
    const res = await pgPool.query(
      `SELECT * FROM series WHERE study_instance_uid = $1 ORDER BY series_number ASC`,
      [studyInstanceUid]
    );
    return res.rows;
  }

  public async queryInstancesBySeries(seriesInstanceUid: string) {
    const res = await pgPool.query(
      `SELECT * FROM instances WHERE series_instance_uid = $1 ORDER BY instance_number ASC`,
      [seriesInstanceUid]
    );
    return res.rows;
  }

  public async getInstanceFilePath(
    sopInstanceUid: string
  ): Promise<{ file_path: string } | undefined> {
    const res = await pgPool.query<{ file_path: string }>(
      `SELECT file_path FROM instances WHERE sop_instance_uid = $1`,
      [sopInstanceUid]
    );
    return res.rows[0];
  }
}
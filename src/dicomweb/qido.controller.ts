import { Request, Response } from 'express';
import { PacsRepository } from '../database/repository';

export class QidoController {
  public static async searchStudies(req: Request, res: Response) {
    try {
      const repo = PacsRepository.getInstance();
      const rows = await repo.queryStudies({
        modality: (req.query.Modality || req.query.modality) as string | undefined,
        patientName: (req.query.PatientName || req.query.patientName) as string | undefined,
        accessionNumber: (req.query.AccessionNumber || req.query.accessionNumber) as string | undefined,
      });

      const dicomJson = rows.map((r: any) => ({
        '00080020': { vr: 'DA', Value: [r.study_date || ''] },
        '00080030': { vr: 'TM', Value: [r.study_time || ''] },
        '00080050': { vr: 'SH', Value: [r.accession_number || ''] },
        '00080061': {
          vr: 'CS',
          Value: r.modalities_in_study ? r.modalities_in_study.split(',') : [],
        },
        '00081030': { vr: 'LO', Value: [r.study_description || ''] },
        '00100010': { vr: 'PN', Value: [{ Alphabetic: r.patient_name }] },
        '00100020': { vr: 'LO', Value: [r.patient_id] },
        '00100030': { vr: 'DA', Value: [r.patient_birth_date || ''] },
        '00100040': { vr: 'CS', Value: [r.patient_sex || 'O'] },
        '0020000D': { vr: 'UI', Value: [r.study_instance_uid] },
        '00200010': { vr: 'SH', Value: [r.study_id || ''] },
        '00201206': { vr: 'IS', Value: [r.num_study_series] },
        '00201208': { vr: 'IS', Value: [r.num_study_instances] },
      }));

      res.setHeader('Content-Type', 'application/dicom+json');
      res.json(dicomJson);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  public static async searchSeries(req: Request, res: Response) {
    try {
      const repo = PacsRepository.getInstance();
      const rows = await repo.querySeriesByStudy(req.params.studyUid);

      const dicomJson = rows.map((s: any) => ({
        '00080060': { vr: 'CS', Value: [s.modality] },
        '0008103E': { vr: 'LO', Value: [s.series_description || ''] },
        '00180015': { vr: 'CS', Value: [s.body_part_examined || ''] },
        '0020000D': { vr: 'UI', Value: [s.study_instance_uid] },
        '0020000E': { vr: 'UI', Value: [s.series_instance_uid] },
        '00200011': { vr: 'IS', Value: [s.series_number] },
        '00201209': { vr: 'IS', Value: [s.num_series_instances] },
      }));

      res.setHeader('Content-Type', 'application/dicom+json');
      res.json(dicomJson);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  public static async searchInstances(req: Request, res: Response) {
    try {
      const repo = PacsRepository.getInstance();
      const rows = await repo.queryInstancesBySeries(req.params.seriesUid);

      const dicomJson = rows.map((i: any) => ({
        '00080016': { vr: 'UI', Value: [i.sop_class_uid] },
        '00080018': { vr: 'UI', Value: [i.sop_instance_uid] },
        '00200013': { vr: 'IS', Value: [i.instance_number] },
        '00280010': { vr: 'US', Value: [i.image_rows] },
        '00280011': { vr: 'US', Value: [i.image_columns] },
        '00280100': { vr: 'US', Value: [i.bits_allocated] },
      }));

      res.setHeader('Content-Type', 'application/dicom+json');
      res.json(dicomJson);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
}
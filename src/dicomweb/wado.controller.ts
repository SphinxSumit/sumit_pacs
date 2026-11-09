import { Request, Response } from 'express';
import fs from 'fs';
import { PacsRepository } from '../database/repository';

export class WadoController {
  /**
   * WADO-URI: Stream raw .dcm binary via query param (?objectUID=...)
   */
  public static async retrieveWadoUri(req: Request, res: Response) {
    try {
      const objectUid = req.query.objectUID as string;
      if (!objectUid) {
        res.status(400).json({ error: 'Missing objectUID query parameter' });
        return;
      }

      const record = await PacsRepository.getInstance().getInstanceFilePath(objectUid);
      if (!record || !fs.existsSync(record.file_path)) {
        res.status(404).json({ error: `SOPInstanceUID ${objectUid} not found on disk` });
        return;
      }

      res.setHeader('Content-Type', 'application/dicom');
      fs.createReadStream(record.file_path).pipe(res);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * WADO-RS: Retrieve Instance via REST path
   * GET /dicom-web/studies/:studyUid/series/:seriesUid/instances/:sopUid
   */
  public static async retrieveInstance(req: Request, res: Response) {
    try {
      const { sopUid } = req.params;
      const record = await PacsRepository.getInstance().getInstanceFilePath(sopUid);
      if (!record || !fs.existsSync(record.file_path)) {
        res.status(404).json({ error: `SOPInstanceUID ${sopUid} not found on disk` });
        return;
      }

      res.setHeader('Content-Type', 'application/dicom');
      fs.createReadStream(record.file_path).pipe(res);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
}
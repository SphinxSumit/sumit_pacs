import { Request, Response } from 'express';
import { IngestionService } from '../services/ingestion.service';
import { PacsRepository } from '../database/repository';

export class StowController {
  /**
   * STOW-RS: Direct HTTP binary upload of a .dcm file
   * POST /dicom-web/studies
   */
  public static async storeInstances(req: Request, res: Response) {
    try {
      const rawBuffer = req.body as Buffer;
      if (!rawBuffer || !rawBuffer.byteLength) {
        res.status(400).json({ error: 'Empty DICOM payload' });
        return;
      }

      const hierarchy = await IngestionService.ingestBuffer(rawBuffer);
      await PacsRepository.getInstance().recomputeStudyCounters(
        hierarchy.study.studyInstanceUid
      );

      res.status(200).json({
        '00081199': {
          vr: 'SQ',
          Value: [
            {
              '00081150': { vr: 'UI', Value: [hierarchy.instance.sopClassUid] },
              '00081155': { vr: 'UI', Value: [hierarchy.instance.sopInstanceUid] },
            },
          ],
        },
        status: 'SUCCESS',
        studyInstanceUid: hierarchy.study.studyInstanceUid,
        seriesInstanceUid: hierarchy.series.seriesInstanceUid,
        sopInstanceUid: hierarchy.instance.sopInstanceUid,
        wasUidSanitized: hierarchy.instance.wasUidSanitized,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
}
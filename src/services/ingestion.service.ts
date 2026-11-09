import { parseDicomBuffer, ParsedDicomHierarchy } from '../utils/dicom-tag-parser';
import { StorageService } from './storage.service';
import { PacsRepository } from '../database/repository';

export class IngestionService {
  /**
   * Complete Ingestion Pipeline:
   * 1. Parse headers (halting before PixelData) & sanitize UIDs
   * 2. Write .dcm file to deterministic local disk tree
   * 3. Execute atomic 4-Tier PostgreSQL UPSERT transaction
   */
  public static async ingestBuffer(rawBuffer: Buffer): Promise<ParsedDicomHierarchy> {
    const hierarchy = parseDicomBuffer(rawBuffer);

    const filePath = await StorageService.saveDicomBuffer(
      hierarchy.study.studyInstanceUid,
      hierarchy.series.seriesInstanceUid,
      hierarchy.instance.sopInstanceUid,
      rawBuffer
    );

    await PacsRepository.getInstance().indexDicomInstance(
      hierarchy,
      filePath,
      rawBuffer.byteLength
    );

    return hierarchy;
  }
}
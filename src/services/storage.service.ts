import fs from 'fs/promises';
import path from 'path';
import { CONFIG } from '../config/env';

export class StorageService {
  /**
   * Writes raw .dcm Part 10 buffer to deterministic tree:
   * /pacs-storage/{StudyInstanceUID}/{SeriesInstanceUID}/{SOPInstanceUID}.dcm
   */
  public static async saveDicomBuffer(
    studyUid: string,
    seriesUid: string,
    sopUid: string,
    buffer: Buffer
  ): Promise<string> {
    const targetDir = path.join(CONFIG.STORAGE_DIR, studyUid, seriesUid);
    await fs.mkdir(targetDir, { recursive: true });

    const filePath = path.join(targetDir, `${sopUid}.dcm`);
    await fs.writeFile(filePath, buffer);
    return filePath;
  }
}
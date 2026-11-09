import express from 'express';
import cors from 'cors';
import { CONFIG } from './config/env';
import { PacsRepository } from './database/repository';
import { startDimseServer } from './dimse/scp-server';
import { dicomWebRouter } from './dicomweb/router';

async function bootstrap() {
  // 1. Initialize 4-Tier PostgreSQL Schema
  const repo = PacsRepository.getInstance();
  await repo.initSchema();
  console.log(`[DB] 4-Tier PostgreSQL schema verified & connected via pg.Pool`);

  // 2. Start DIMSE SCP Server (C-ECHO, C-STORE)
  startDimseServer(CONFIG.DIMSE_PORT);

  // 3. Start Express DICOMweb Server (QIDO-RS, WADO-RS, WADO-URI, STOW-RS)
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ONLINE',
      database: 'PostgreSQL (pg.Pool)',
      aet: CONFIG.PACS_AET,
      dimsePort: CONFIG.DIMSE_PORT,
      httpPort: CONFIG.HTTP_PORT,
    });
  });

  app.use('/dicom-web', dicomWebRouter);

  app.listen(CONFIG.HTTP_PORT, () => {
    console.log(
      `[HTTP] DICOMweb REST Gateway running at http://localhost:${CONFIG.HTTP_PORT}/dicom-web`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[FATAL] Failed to boot SUMIT_PACS:', err);
  process.exit(1);
});
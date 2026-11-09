import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const CONFIG = {
  HTTP_PORT: parseInt(process.env.PORT || '5000', 10),
  DIMSE_PORT: parseInt(process.env.DIMSE_PORT || '11112', 10),
  PACS_AET: (process.env.AET || 'SUMIT_PACS').trim(),
  STORAGE_DIR: path.resolve(process.cwd(), process.env.STORAGE_DIR || './pacs-storage'),
  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/sumit_pacs',
};
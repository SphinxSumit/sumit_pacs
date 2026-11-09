import express from 'express';
import { QidoController } from './qido.controller';
import { WadoController } from './wado.controller';
import { StowController } from './stow.controller';

export const dicomWebRouter = express.Router();

// QIDO-RS Endpoints
dicomWebRouter.get('/studies', QidoController.searchStudies);
dicomWebRouter.get('/studies/:studyUid/series', QidoController.searchSeries);
dicomWebRouter.get(
  '/studies/:studyUid/series/:seriesUid/instances',
  QidoController.searchInstances
);

// WADO-URI & WADO-RS Endpoints
dicomWebRouter.get('/wado', WadoController.retrieveWadoUri);
dicomWebRouter.get(
  '/studies/:studyUid/series/:seriesUid/instances/:sopUid',
  WadoController.retrieveInstance
);

// STOW-RS Endpoint
dicomWebRouter.post(
  '/studies',
  express.raw({ type: ['application/dicom', 'application/octet-stream'], limit: '200mb' }),
  StowController.storeInstances
);
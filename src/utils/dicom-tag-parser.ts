import dicomParser from 'dicom-parser';
import { sanitizeDicomUid } from './uid-sanitizer';

export interface ParsedDicomHierarchy {
  patient: {
    patientId: string;
    patientName: string;
    patientBirthDate: string;
    patientSex: string;
  };
  study: {
    studyInstanceUid: string;
    studyId: string;
    accessionNumber: string;
    studyDate: string;
    studyTime: string;
    studyDescription: string;
    referringPhysicianName: string;
    institutionName: string;
  };
  series: {
    seriesInstanceUid: string;
    seriesNumber: number;
    modality: string;
    seriesDescription: string;
    bodyPartExamined: string;
    stationName: string;
  };
  instance: {
    sopInstanceUid: string;
    sopClassUid: string;
    instanceNumber: number;
    transferSyntaxUid: string;
    rows: number;
    columns: number;
    bitsAllocated: number;
    numberOfFrames: number;
    wasUidSanitized: boolean;
    originalSopUid: string | null;
  };
}

export function parseDicomBuffer(buffer: Buffer): ParsedDicomHierarchy {
  const byteArray = new Uint8Array(buffer);
  // Stop parsing immediately before PixelData (7FE0,0010) to avoid scanning multi-MB cine/frame buffers
  const dataSet = dicomParser.parseDicom(byteArray, { untilTag: 'x7fe00010' });

  const getString = (tag: string, fallback = ''): string =>
    (dataSet.string(tag) || fallback).trim().replace(/\0/g, '');

  const getNumber = (tag: string, fallback = 0): number => {
    const val = dataSet.intString(tag);
    return val !== undefined ? val : fallback;
  };

  const getUint16 = (tag: string, fallback = 0): number =>
    dataSet.uint16(tag) ?? fallback;

  const rawStudyUid = getString('x0020000d');
  const rawSeriesUid = getString('x0020000e');
  const rawSopUid = getString('x00080018');

  const studySanitized = sanitizeDicomUid(rawStudyUid);
  const seriesSanitized = sanitizeDicomUid(rawSeriesUid);
  const sopSanitized = sanitizeDicomUid(rawSopUid);

  const wasSanitized =
    studySanitized.modified || seriesSanitized.modified || sopSanitized.modified;

  return {
    patient: {
      patientId: getString('x00100020', 'UNKNOWN_PID'),
      patientName: getString('x00100010', 'ANONYMOUS'),
      patientBirthDate: getString('x00100030'),
      patientSex: getString('x00100040', 'O'),
    },
    study: {
      studyInstanceUid: studySanitized.uid,
      studyId: getString('x00200010'),
      accessionNumber: getString('x00080050'),
      studyDate: getString('x00080020'),
      studyTime: getString('x00080030'),
      studyDescription: getString('x00081030'),
      referringPhysicianName: getString('x00080090'),
      institutionName: getString('x00080080'),
    },
    series: {
      seriesInstanceUid: seriesSanitized.uid,
      seriesNumber: getNumber('x00200011', 1),
      modality: getString('x00080060', 'OT'),
      seriesDescription: getString('x0008103e'),
      bodyPartExamined: getString('x00180015'),
      stationName: getString('x00081010'),
    },
    instance: {
      sopInstanceUid: sopSanitized.uid,
      sopClassUid: getString('x00080016'),
      instanceNumber: getNumber('x00200013', 1),
      transferSyntaxUid: getString('x00020010', '1.2.840.10008.1.2.1'),
      rows: getUint16('x00280010'),
      columns: getUint16('x00280011'),
      bitsAllocated: getUint16('x00280100', 16),
      numberOfFrames: getNumber('x00280008', 1),
      wasUidSanitized: wasSanitized,
      originalSopUid: wasSanitized ? rawSopUid : null,
    },
  };
}
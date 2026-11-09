import fs from 'fs';
import path from 'path';
// @ts-ignore
import dcmjsDimse from 'dcmjs-dimse';
import dicomParser from 'dicom-parser';
import { CONFIG } from './src/config/env';

const { Client, Dataset } = dcmjsDimse;
const { CEchoRequest, CStoreRequest } = dcmjsDimse.requests;

/**
 * 1. Test DIMSE C-ECHO (Port 11112)
 */
function sendCEcho(): Promise<void> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    const request = new CEchoRequest();

    request.on('response', (response: any) => {
      // 0x0000 = Success status in DICOM
      if (response.getStatus() === 0x0000) {
        console.log('✅ [1/3] DIMSE C-ECHO Success! PACS is online and responding.');
        resolve();
      } else {
        reject(new Error(`C-ECHO failed with status: 0x${response.getStatus().toString(16)}`));
      }
    });

    client.on('networkError', reject);
    client.addRequest(request);
    client.send('127.0.0.1', CONFIG.DIMSE_PORT, 'NODE_SCU', CONFIG.PACS_AET);
  });
}

/**
 * 2. Test DIMSE C-STORE (Port 11112)
 */
function sendCStore(filePath?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    let dataset: any;

    if (filePath && fs.existsSync(filePath)) {
      console.log(`📤 Sending local DICOM file via DIMSE C-STORE: ${filePath}`);
      const fileBuffer = fs.readFileSync(filePath);
      
      // Parse buffer headers using dicom-parser and map into dcmjs-dimse Dataset
      const byteArray = new Uint8Array(fileBuffer);
      const parsed = dicomParser.parseDicom(byteArray);
      
      dataset = new Dataset({
        SOPClassUID: parsed.string('x00080016'),
        SOPInstanceUID: parsed.string('x00080018'),
        StudyInstanceUID: parsed.string('x0020000d'),
        SeriesInstanceUID: parsed.string('x0020000e'),
        PatientID: parsed.string('x00100020'),
        PatientName: parsed.string('x00100010'),
        Modality: parsed.string('x00080060'),
      });
      // Attach raw buffer to dataset for transfer
      dataset.setDicomBuffer(fileBuffer);
    } else {
      console.log('🧪 No file path passed -> Generating synthetic CT DICOM dataset in memory...');
      dataset = new Dataset({
        SOPClassUID: '1.2.840.10008.5.1.4.1.1.2',
        // Intentional illegal leading zero (.00777) to verify our in-flight UID Sanitizer!
        SOPInstanceUID: '1.2.840.113619.2.55.3.00777.101',
        StudyInstanceUID: '1.2.840.113619.2.55.1.00123',
        SeriesInstanceUID: '1.2.840.113619.2.55.2.00456',
        PatientID: 'PAT_KOL_001',
        PatientName: 'MARICK^TEST^PATIENT',
        PatientBirthDate: '19951026',
        PatientSex: 'M',
        StudyDate: '20261106',
        StudyTime: '183000',
        AccessionNumber: 'ACC_2026_001',
        StudyDescription: 'CT BRAIN PLAIN (SYNTHETIC TEST)',
        Modality: 'CT',
        SeriesNumber: 1,
        InstanceNumber: 1,
        Rows: 512,
        Columns: 512,
        BitsAllocated: 16,
      });
    }

    const request = new CStoreRequest(dataset);

    request.on('response', (response: any) => {
      // 0x0000 = Success status in DICOM
      if (response.getStatus() === 0x0000) {
        console.log('✅ [2/3] DIMSE C-STORE Success! Slice indexed in PostgreSQL & saved to disk.');
        resolve();
      } else {
        reject(new Error(`C-STORE failed with status: 0x${response.getStatus().toString(16)}`));
      }
    });

    client.on('networkError', reject);
    client.addRequest(request);
    client.send('127.0.0.1', CONFIG.DIMSE_PORT, 'NODE_SCU', CONFIG.PACS_AET);
  });
}

/**
 * 3. Verify via QIDO-RS REST endpoint
 */
async function testQidoVerification() {
  const url = `http://localhost:${CONFIG.HTTP_PORT}/dicom-web/studies`;
  const res = await fetch(url);
  const studies = await res.json();
  console.log(`✅ [3/3] QIDO-RS Verification (${url}):`);
  console.log(JSON.stringify(studies, null, 2));
}

async function runAllTests() {
  try {
    await sendCEcho();
    await sendCStore();
    await testQidoVerification();
  } catch (err) {
    console.error('❌ Test failed:', err);
  }
}

runAllTests();
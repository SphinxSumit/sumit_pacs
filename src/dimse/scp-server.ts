// @ts-ignore - dcmjs-dimse ships without strict TS declarations
import dcmjsDimse from 'dcmjs-dimse';
import { CONFIG } from '../config/env';
import { validateCalledAeTitle } from './association-validator';
import { IngestionService } from '../services/ingestion.service';
import { PacsRepository } from '../database/repository';

const { Server, Scp, Status } = dcmjsDimse;

export class SumitPacsScp extends Scp {
  private activeStudyUids = new Set<string>();

  constructor(socket: any, opts: any) {
    super(socket, opts);
  }

  associationRequested(association: any) {
    const calledAe = association.getCalledAeTitle()?.trim();
    const callingAe = association.getCallingAeTitle()?.trim();

    console.log(`[DIMSE] Association Request: ${callingAe} -> ${calledAe}`);

    if (!validateCalledAeTitle(calledAe)) {
      console.warn(
        `[DIMSE] Rejected unknown Called AE Title: ${calledAe} (Expected: ${CONFIG.PACS_AET})`
      );
      this.sendAssociationReject(
        dcmjsDimse.constants.RejectResult.Permanent,
        dcmjsDimse.constants.RejectSource.ServiceUser,
        dcmjsDimse.constants.RejectReason.CalledAeNotRecognized
      );
      return;
    }

    const contexts = association.getPresentationContexts();
    contexts.forEach((ctx: any) => {
      const context = association.getPresentationContext(ctx.id);
      const transferSyntaxes = context.getTransferSyntaxUids();
      context.setResult(
        dcmjsDimse.constants.PresentationContextResult.Accept,
        transferSyntaxes[0]
      );
    });

    this.sendAssociationAccept();
  }

  cEchoRequest(request: any, callback: (response: any) => void) {
    console.log(`[DIMSE] C-ECHO-RQ received and verified.`);
    const response = dcmjsDimse.responses.CEchoResponse.fromRequest(request);
    response.setStatus(Status.Success);
    callback(response);
  }

  async cStoreRequest(request: any, callback: (response: any) => void) {
    const response = dcmjsDimse.responses.CStoreResponse.fromRequest(request);
    try {
      const dataset = request.getDataset();
      const rawBuffer: Buffer = Buffer.from(dataset.toBuffer());

      const hierarchy = await IngestionService.ingestBuffer(rawBuffer);
      this.activeStudyUids.add(hierarchy.study.studyInstanceUid);

      console.log(
        `[C-STORE] Indexed SOP: ${hierarchy.instance.sopInstanceUid} | Modality: ${hierarchy.series.modality} | Sanitized: ${hierarchy.instance.wasUidSanitized}`
      );

      response.setStatus(Status.Success);
    } catch (err) {
      console.error(`[C-STORE ERROR] Processing failure:`, err);
      response.setStatus(Status.ProcessingFailure);
    }
    callback(response);
  }

  async associationReleaseRequested() {
    const repo = PacsRepository.getInstance();
    try {
      for (const studyUid of this.activeStudyUids) {
        await repo.recomputeStudyCounters(studyUid);
      }
    } catch (err) {
      console.error('[DIMSE] Counter recompute error:', err);
    }
    this.activeStudyUids.clear();
    this.sendAssociationReleaseResponse();
  }
}

export function startDimseServer(port = CONFIG.DIMSE_PORT) {
  const server = new Server(SumitPacsScp);
  server.on('networkError', (e: Error) => console.error('[DIMSE Network Error]', e));
  server.listen(port);
  console.log(`[DIMSE] SCP listening on 0.0.0.0:${port} (AE Title: ${CONFIG.PACS_AET})`);
}
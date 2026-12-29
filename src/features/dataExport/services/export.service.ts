import "server-only";

import { EXPORT_FILES, type ExportKind } from "@/features/dataExport/exportFiles";
import { readExport } from "@/features/dataExport/repositories/export.repository";
import { CSV_START, toCsv } from "@/lib/csv";
import { logger } from "@/lib/logger";

/** The first page is read before anything is sent, so a refusal can still be explained. */
export async function streamExportFile(clinicId: string, exportId: string, kind: ExportKind): Promise<ReadableStream<Uint8Array>> {
  const pages = readExport(clinicId, exportId, kind);
  const encoder = new TextEncoder();
  let next = await pages.next();
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(CSV_START + toCsv([EXPORT_FILES[kind].headings])));
    },
    async pull(controller) {
      try {
        if (next.done) return controller.close();
        controller.enqueue(encoder.encode(toCsv(next.value.map(({ cells }) => cells))));
        next = await pages.next();
      } catch (error) {
        // Breaking off makes the browser report a failed download instead of saving half a file.
        logger.error("export_interrupted", { file: kind });
        controller.error(error);
      }
    },
    async cancel() {
      await pages.return();
    },
  });
}

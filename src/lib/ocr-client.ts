type OcrProgress = (progress: number, status: string) => void;

export async function extractTextFromImage(dataUrl: string, onProgress?: OcrProgress): Promise<string> {
  const { createWorker } = await import("tesseract.js");

  const worker = await createWorker("eng", 1, {
    logger: (message: { status?: string; progress?: number }) => {
      if (!onProgress) return;
      const progress = typeof message.progress === "number" ? Math.round(message.progress * 100) : 0;
      const statusMap: Record<string, string> = {
        "loading tesseract core": "Loading OCR engine",
        "initializing tesseract": "Initializing OCR",
        "loading language traineddata": "Loading English recognition data",
        "initializing api": "Preparing text reader",
        "recognizing text": "Reading question text",
      };
      onProgress(progress, message.status ? statusMap[message.status] ?? message.status : "Processing");
    },
  });

  try {
    const { data } = await worker.recognize(dataUrl);
    return (data.text ?? "").trim();
  } finally {
    await worker.terminate();
  }
}

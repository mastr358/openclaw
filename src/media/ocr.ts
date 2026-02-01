import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runExec } from "../process/exec.js";

export type OcrResult = {
  text: string;
};

/**
 * Extracts text from an image buffer using Tesseract OCR.
 * Requires `tesseract` binary to be installed on the system.
 *
 * @param buffer - Image buffer (JPEG, PNG, TIFF, BMP, etc.)
 * @param lang - Tesseract language code(s), e.g. "eng", "eng+ces" (default: "eng")
 * @returns Extracted text, or null if OCR fails or no text found
 */
export async function extractText(buffer: Buffer, lang = "eng"): Promise<OcrResult | null> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "moltbot-ocr-"));
  try {
    const input = path.join(dir, "input.png");
    const outputBase = path.join(dir, "output");
    await fs.writeFile(input, buffer);

    await runExec("tesseract", [input, outputBase, "-l", lang, "--psm", "3"], {
      timeoutMs: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    });

    // Tesseract writes to outputBase + ".txt"
    const text = await fs.readFile(`${outputBase}.txt`, "utf8");
    const trimmed = text.trim();
    if (!trimmed) {
      return null;
    }
    return { text: trimmed };
  } catch {
    return null;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Checks whether the tesseract binary is available on the system.
 */
export async function isAvailable(): Promise<boolean> {
  try {
    await runExec("tesseract", ["--version"], { timeoutMs: 5_000 });
    return true;
  } catch {
    return false;
  }
}

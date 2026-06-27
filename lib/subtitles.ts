export type SubtitleCue = {
  start: number;
  end: number;
  text: string;
};

export type SubtitlePositionSettings = {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  opacity: number;
  color: string;
  backgroundOpacity: number;
  align: "left" | "center" | "right";
};

export const defaultSubtitleSettings: SubtitlePositionSettings = {
  x: 50,
  y: 88,
  width: 80,
  height: 56,
  fontSize: 24,
  opacity: 1,
  color: "#ffffff",
  backgroundOpacity: 0.28,
  align: "center",
};

function parseTimestamp(value: string): number | null {
  const cleaned = value.trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2}):(\d{2})([.,](\d{1,3}))?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = Number((match[4] ?? ".0").replace(/[.,]/, ""));
  return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
}

function cleanText(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\\N/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\h/g, " ")
    .replace(/\\r/g, "")
    .replace(/\{[^}]+\}/g, "")
    .replace(/\s+\n/g, "\n")
    .replace(/\n+/g, "\n")
    .trim();
}

function parseSrtOrVtt(content: string): SubtitleCue[] {
  const blocks = content
    .replace(/\uFEFF/g, "")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) continue;

    const timeLine = lines[1];
    const timeMatch = timeLine.match(/(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/);
    if (!timeMatch) continue;

    const start = parseTimestamp(timeMatch[1]);
    const end = parseTimestamp(timeMatch[2]);
    if (start == null || end == null || end <= start) continue;

    const text = cleanText(lines.slice(2).join("\n"));
    if (text) cues.push({ start, end, text });
  }

  return cues;
}

function parseAssOrSsa(content: string): SubtitleCue[] {
  const lines = content.split(/\r?\n/);
  const cues: SubtitleCue[] = [];
  let inEvents = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("[")) {
      inEvents = line.toLowerCase() === "[events]";
      continue;
    }
    if (!inEvents || !line.startsWith("Dialogue:")) continue;

    const parts = line.split(",");
    if (parts.length < 3) continue;
    const start = parseTimestamp(parts[1]);
    const end = parseTimestamp(parts[2]);
    if (start == null || end == null || end <= start) continue;
    const text = cleanText(parts.slice(9).join(","));
    if (text) cues.push({ start, end, text });
  }

  return cues;
}

export async function parseSubtitleFile(file: File): Promise<SubtitleCue[]> {
  const text = await file.text();
  const trimmed = text.trim();

  if (!trimmed) return [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as { start?: number; end?: number; text?: string } | Array<{ start?: number; end?: number; text?: string }>;
      if (Array.isArray(parsed)) {
        return parsed.flatMap((item) => {
          const start = typeof item?.start === "number" ? item.start : null;
          const end = typeof item?.end === "number" ? item.end : null;
          const text = typeof item?.text === "string" ? item.text : "";
          return start != null && end != null && end > start && text ? [{ start, end, text: cleanText(text) }] : [];
        });
      }
      if (parsed && typeof parsed.start === "number" && typeof parsed.end === "number" && typeof parsed.text === "string") {
        return [{ start: parsed.start, end: parsed.end, text: cleanText(parsed.text) }];
      }
    } catch {
      // fall through to format-specific parsers
    }
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith(".ass") || lower.endsWith(".ssa")) return parseAssOrSsa(text);
  if (lower.endsWith(".vtt")) return parseSrtOrVtt(text.replace(/^WEBVTT[\s\S]*?\n\n/, ""));
  if (lower.endsWith(".srt") || lower.endsWith(".txt")) return parseSrtOrVtt(text);

  return parseSrtOrVtt(text);
}

export function getSubtitleForTime(cues: SubtitleCue[], currentTime: number, offsetSeconds: number): SubtitleCue | null {
  const effectiveTime = currentTime + offsetSeconds;
  for (let index = cues.length - 1; index >= 0; index -= 1) {
    const cue = cues[index];
    if (cue.start <= effectiveTime && effectiveTime <= cue.end) {
      return cue;
    }
  }
  return null;
}

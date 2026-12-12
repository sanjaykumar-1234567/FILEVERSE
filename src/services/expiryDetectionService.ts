import { FileRecord, VaultCategory } from '../types/fileverse';

export type ExpiryDateKind = 'expiry' | 'renewal' | 'issue';
export type ExpiryUrgency = 'expired' | '1-day' | '7-days' | '30-days' | '90-days' | 'safe';

export interface ExpiryCandidate {
  id: string;
  fileId: string;
  fileName: string;
  detectedDate: string; // YYYY-MM-DD
  dateKind: ExpiryDateKind;
  matchedPhrase: string;
  supportingText: string;
  suggestedCategory: VaultCategory;
}

const PHRASE_RULES: Array<{ regex: RegExp; kind: ExpiryDateKind; label: string }> = [
  { regex: /\b(?:policy\s+expiration|expiration\s+date|expiry\s+date|expires\s+on|expires)\b/i, kind: 'expiry', label: 'Expiry Date' },
  { regex: /\b(?:valid\s+until|valid\s+through|valid\s+thru)\b/i, kind: 'expiry', label: 'Valid Until' },
  { regex: /\b(?:renewal\s+date|renew\s+by|next\s+renewal)\b/i, kind: 'renewal', label: 'Renewal Date' },
  { regex: /\b(?:issue\s+date|issued\s+on|date\s+of\s+issue)\b/i, kind: 'issue', label: 'Issue Date' },
];

const MONTHS: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function normalizeDateString(raw: string): string | null {
  const s = raw.trim();

  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const y = iso[1];
    const m = iso[2].padStart(2, '0');
    const d = iso[3].padStart(2, '0');
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // DD/MM/YYYY or MM/DD/YYYY (prefer YYYY > 1900)
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = slash[3];
    // If first part > 12, it's DD/MM/YYYY; otherwise default MM/DD/YYYY
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Month DD, YYYY
  const mdy = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdy) {
    const m = MONTHS[mdy[1].toLowerCase()];
    const d = mdy[2].padStart(2, '0');
    if (m && Number(d) >= 1 && Number(d) <= 31) {
      return `${mdy[3]}-${m}-${d}`;
    }
  }

  // DD Month YYYY
  const dmy = s.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (dmy) {
    const m = MONTHS[dmy[2].toLowerCase()];
    const d = dmy[1].padStart(2, '0');
    if (m && Number(d) >= 1 && Number(d) <= 31) {
      return `${dmy[3]}-${m}-${d}`;
    }
  }

  return null;
}

function inferVaultCategory(file: FileRecord): VaultCategory {
  const text = `${file.name} ${file.aiCategory || ''} ${file.tags.join(' ')}`.toLowerCase();
  if (/passport|license|id|identity|visa/.test(text)) return 'Identity';
  if (/certificate|diploma|transcript|university|academic/.test(text)) return 'Academic';
  if (/invoice|tax|bank|policy|insurance|financial/.test(text)) return 'Financial';
  if (/resume|offer|contract|employment|career/.test(text)) return 'Career';
  return 'Personal';
}

const DATE_TOKEN_REGEX =
  /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*,?\s+\d{4})\b/gi;

export function detectExpiryCandidates(files: FileRecord[]): ExpiryCandidate[] {
  const candidates: ExpiryCandidate[] = [];

  for (const file of files) {
    const corpus = [file.extractedText, file.ocrText, file.summary]
      .filter(Boolean)
      .join('\n')
      .trim();
    if (!corpus) continue;

    const dismissed = new Set(file.vault?.dismissedExpiryCandidates || []);
    const lines = corpus.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const seenDatesForFile = new Set<string>();

    for (const line of lines) {
      for (const rule of PHRASE_RULES) {
        const phraseMatch = line.match(rule.regex);
        if (!phraseMatch) continue;

        // Look for date after the phrase (or anywhere in the same line)
        const afterIdx = phraseMatch.index ?? 0;
        const windowText = line.slice(afterIdx, afterIdx + 120);
        const dateMatches = windowText.match(DATE_TOKEN_REGEX) || line.match(DATE_TOKEN_REGEX) || [];

        for (const rawDate of dateMatches) {
          const isoDate = normalizeDateString(rawDate);
          if (!isoDate) continue;
          const candidateKey = `${isoDate}:${rule.kind}`;
          if (seenDatesForFile.has(candidateKey)) continue;
          if (dismissed.has(isoDate)) continue;
          if (file.vault?.enabled && file.vault.expiryDate === isoDate && rule.kind !== 'issue') continue;

          seenDatesForFile.add(candidateKey);
          candidates.push({
            id: `${file.id}:${isoDate}:${rule.kind}`,
            fileId: file.id,
            fileName: file.name,
            detectedDate: isoDate,
            dateKind: rule.kind,
            matchedPhrase: rule.label,
            supportingText: line.length > 180 ? `${line.slice(0, 180)}…` : line,
            suggestedCategory: file.vault?.category || inferVaultCategory(file),
          });
        }
      }
    }
  }

  return candidates.sort((a, b) => a.detectedDate.localeCompare(b.detectedDate));
}

export function classifyExpiryUrgency(expiryDateIso: string, nowMs = Date.now()): {
  urgency: ExpiryUrgency;
  daysRemaining: number;
  label: string;
} {
  const targetMs = new Date(`${expiryDateIso}T23:59:59`).getTime();
  const daysRemaining = Math.ceil((targetMs - nowMs) / 86400000);

  if (daysRemaining < 0) {
    return { urgency: 'expired', daysRemaining, label: `Expired ${Math.abs(daysRemaining)}d ago` };
  }
  if (daysRemaining <= 1) {
    return { urgency: '1-day', daysRemaining, label: daysRemaining === 0 ? 'Expires today' : '1 day left' };
  }
  if (daysRemaining <= 7) {
    return { urgency: '7-days', daysRemaining, label: `${daysRemaining} days left (≤7d)` };
  }
  if (daysRemaining <= 30) {
    return { urgency: '30-days', daysRemaining, label: `${daysRemaining} days left (≤30d)` };
  }
  if (daysRemaining <= 90) {
    return { urgency: '90-days', daysRemaining, label: `${daysRemaining} days left (≤90d)` };
  }
  return { urgency: 'safe', daysRemaining, label: `${daysRemaining} days left` };
}

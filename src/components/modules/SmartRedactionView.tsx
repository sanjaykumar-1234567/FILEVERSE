import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Eye, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { FileRecord } from '../../types/fileverse';

interface PiiFinding {
  file: FileRecord;
  emails: string[];
  phones: string[];
  keys: string[];
  ips: string[];
  total: number;
}

const PII_RULES = {
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  phone: /(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/g,
  key: /\b(?:sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,})\b/g,
  ip: /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
};

function scanFileForPii(file: FileRecord): PiiFinding | null {
  const text = [file.extractedText, file.ocrText].filter(Boolean).join('\n');
  if (!text.trim()) return null;

  const emails = Array.from(new Set(text.match(PII_RULES.email) || []));
  const phones = Array.from(new Set(text.match(PII_RULES.phone) || []));
  const keys = Array.from(new Set(text.match(PII_RULES.key) || []));
  const ips = Array.from(new Set(text.match(PII_RULES.ip) || []));

  const total = emails.length + phones.length + keys.length + ips.length;
  if (total === 0) return null;

  return { file, emails, phones, keys, ips, total };
}

function redactText(raw: string): string {
  return raw
    .replace(PII_RULES.key, '[REDACTED_SECRET_KEY]')
    .replace(PII_RULES.email, '[REDACTED_EMAIL]')
    .replace(PII_RULES.phone, '[REDACTED_PHONE]')
    .replace(PII_RULES.ip, '[REDACTED_IP]');
}

export const SmartRedactionView: React.FC = () => {
  const { files, setPreviewFile, pushToast } = useFileverse();
  const [selectedFileId, setSelectedFileId] = useState<string>('');

  const findings = useMemo(
    () => files.map(scanFileForPii).filter((f): f is PiiFinding => Boolean(f)),
    [files]
  );

  const chartData = useMemo(() => {
    let emails = 0;
    let phones = 0;
    let keys = 0;
    let ips = 0;
    for (const f of findings) {
      emails += f.emails.length;
      phones += f.phones.length;
      keys += f.keys.length;
      ips += f.ips.length;
    }
    return [
      { kind: 'Emails', count: emails },
      { kind: 'Phones', count: phones },
      { kind: 'API Keys/Tokens', count: keys },
      { kind: 'IP Addresses', count: ips },
    ];
  }, [findings]);

  const activeFinding = useMemo(
    () => findings.find((f) => f.file.id === selectedFileId) || findings[0] || null,
    [findings, selectedFileId]
  );

  const handleDownloadRedacted = (finding: PiiFinding) => {
    const raw = [finding.file.extractedText, finding.file.ocrText].filter(Boolean).join('\n\n');
    const safeText = redactText(raw);
    const blob = new Blob([safeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${finding.file.name.replace(/\.[^.]+$/, '')}-REDACTED.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'Exported redacted TXT copy',
      description: `Masked ${finding.total} sensitive pattern(s).`,
    });
  };

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/15 px-3 py-1 text-[11px] font-semibold text-[#10B981]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy Shield • Local PII &amp; Secret Scanner
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Sensitive Data Detection &amp; Safe Redaction</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Scans extracted text and OCR output 100% locally for emails, phone numbers, IP addresses, and leaked API keys, and exports redacted TXT copies.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#070B18] px-4 py-2 text-xs">
          <div className="text-[#8E9BB8]">Files with Sensitive Patterns</div>
          <div className="mt-0.5 text-lg font-extrabold text-amber-300">
            {findings.length} / {files.length}
          </div>
        </div>
      </div>

      {/* Chart + Findings */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Detected Patterns by Category
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="kind" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-7 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Flagged Files ({findings.length})
          </h3>
          {findings.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#070B18]/75 p-8 text-center text-xs text-[#10B981]">
              No emails, phone numbers, IPs, or secret keys detected in your indexed text.
            </div>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {findings.map((item) => (
                <div
                  key={item.file.id}
                  onClick={() => setSelectedFileId(item.file.id)}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs transition ${
                    activeFinding?.file.id === item.file.id
                      ? 'neon-border-active bg-[#3478FF]/15'
                      : 'border-white/10 bg-[#070B18]/75 hover:border-[#3478FF]/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-bold text-white">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                      {item.file.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
                      {item.emails.length} email • {item.phones.length} phone • {item.keys.length} key • {item.ips.length} IP
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewFile(item.file);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#00E5FF]"
                    >
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownloadRedacted(item);
                      }}
                      className="neon-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Download className="h-3 w-3" /> Redacted TXT
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

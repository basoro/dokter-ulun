import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { BookOpen, Braces, Check, CheckCircle2, ChevronDown, Clock, Code2, Copy, FileText, HeartPulse, Loader2, MapPin, RefreshCw, Network } from 'lucide-react';
import { API_URLS } from '@/config/api';

interface RmeSatuSehatModalProps {
  isOpen: boolean;
  onClose: () => void;
  noRawat: string;
  patientName?: string;
}

interface ErmssItem {
  id?: string;
  type?: string;
  title?: string;
  code?: string;
  status?: string;
  date?: string;
  details?: string[];
}

interface ErmssGroup {
  type: string;
  label: string;
  count: number;
  items: ErmssItem[];
}

interface ErmssData {
  status: string;
  message: string;
  no_rawat?: string;
  encounter?: {
    id?: string;
    status?: string;
    class?: string;
    period_start?: string;
    period_end?: string;
    subject?: string;
    practitioner?: string;
    organization?: string;
    locations?: string[];
    diagnoses?: string[];
  };
  groups?: ErmssGroup[];
  warnings?: string[];
}

interface BoardStep {
  id: string;
  cluster: string;
  label: string;
  code: string;
  resource_label: string;
  desc: string;
  type: string;
  total: number;
  sent: number;
  ref_id: string;
  counts_text: string;
  status: string;
  badge_class: string;
  badge_text: string;
  locked: boolean;
  lock_reason: string;
  last_message: string;
  last_at: string;
  encounter_id?: string;
  keluhan_utama?: {
    source?: string;
    keluhan?: string;
    tgl_perawatan?: string;
    jam_rawat?: string;
  };
  pemeriksaan_fisik?: {
    source?: string;
    items?: Array<{
      tgl_perawatan?: string;
      jam_rawat?: string;
      values?: Record<string, string>;
    }>;
  };
  lab_permintaan?: {
    items?: Array<{
      noorder?: string;
      tgl_permintaan?: string;
      jam_permintaan?: string;
      tgl_sampel?: string;
      jam_sampel?: string;
      tgl_hasil?: string;
      jam_hasil?: string;
      dokter_perujuk?: string;
      status?: string;
      kategori?: string;
      items?: Array<{ kd_jenis_prw?: string; nm_perawatan?: string; stts_bayar?: string }>;
    }>;
  };
  lab_spesimen?: {
    items?: Array<{
      noorder?: string;
      tgl_sampel?: string;
      jam_sampel?: string;
      kategori?: string;
      items?: Array<{ kd_jenis_prw?: string; nm_perawatan?: string; stts_bayar?: string }>;
    }>;
  };
  lab_hasil?: {
    groups?: Array<{
      kd_jenis_prw?: string;
      nm_perawatan?: string;
      tgl_periksa?: string;
      jam?: string;
      status?: string;
      details?: Array<{
        nama?: string;
        nilai?: string;
        satuan?: string;
        nilai_rujukan?: string;
        keterangan?: string;
      }>;
    }>;
  };
  encounter_summary?: {
    ok: boolean;
    id?: string;
    status?: string;
    location_id?: string;
    location_display?: string;
    period_start?: string;
    history_count?: number;
    location_count?: number;
    error?: string;
  };
  visit_detail?: {
    no_rawat?: string;
    no_rkm_medis?: string;
    nm_pasien?: string;
    no_ktp?: string;
    tgl_registrasi?: string;
    jam_reg?: string;
    kd_poli?: string;
    nm_poli?: string;
    kd_dokter?: string;
    nm_dokter?: string;
    status_lanjut?: string;
    stts?: string;
    status_bayar?: string;
    biaya_reg?: string;
  };
  manual_items?: Array<{
    id: string;
    resource_type: string;
    status: string;
    status_text: string;
    badge_class: string;
    resource_id: string;
    message: string;
    updated_at: string;
  }>;
  manual_count?: number;
  resume_medis?: {
    visit_label?: string;
    encounter_id?: string;
    encounter_text?: string;
    title?: string;
    document_date?: string;
    sections?: Array<{
      key?: string;
      path?: string;
      preview?: string;
      count?: number;
    }>;
    included_count?: number;
    omitted_count?: number;
    omitted_text?: string;
    preview_json?: string;
    sent_records?: Array<{
      id?: string;
      title?: string;
      remote_id?: string;
      short_id?: string;
      time_text?: string;
    }>;
    sent_count?: number;
    can_send?: boolean;
  };
}

interface BoardCluster {
  key: string;
  label: string;
  steps: BoardStep[];
  total: number;
  done: number;
  percent: number;
}

interface BoardData {
  no_rawat: string;
  no_rkm_medis: string;
  nm_pasien: string;
  tgl_registrasi: string;
  jam_reg: string;
  nm_poli: string;
  nm_dokter: string;
  encounter_id: string;
  progress_percent: number;
  progress_text: string;
  clusters: BoardCluster[];
}

const badgeClass = (badge: string) => {
  switch (true) {
    case badge.includes('success'):
      return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300';
    case badge.includes('danger'):
      return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';
    case badge.includes('warning'):
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case badge.includes('info'):
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case badge.includes('primary'):
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';
    default:
      return 'bg-muted text-muted-foreground';
  }
};

const JsonNode: React.FC<{ label?: string; isIndex?: boolean; value: unknown; depth: number }> = ({ label, isIndex, value, depth }) => {
  const isObject = value !== null && typeof value === 'object';
  const [open, setOpen] = useState(depth < 2);

  if (!isObject) {
    let valueClass = 'text-emerald-700 dark:text-emerald-400';
    if (typeof value === 'number') valueClass = 'text-sky-700 dark:text-sky-400';
    else if (typeof value === 'boolean') valueClass = 'text-purple-700 dark:text-purple-400';
    else if (value === null) valueClass = 'text-muted-foreground';
    return (
      <div className="whitespace-pre-wrap break-all pl-4 font-mono text-xs leading-5">
        {label !== undefined && (
          <>
            <span className="text-amber-700 dark:text-amber-400">{isIndex ? label : `"${label}"`}</span>
            <span className="text-muted-foreground">: </span>
          </>
        )}
        <span className={valueClass}>
          {typeof value === 'string' ? `"${value}"` : String(value)}
        </span>
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries: Array<[string, unknown]> = isArray
    ? (value as unknown[]).map((item, index) => [String(index), item])
    : Object.entries(value as Record<string, unknown>);
  const openBracket = isArray ? '[' : '{';
  const closeBracket = isArray ? ']' : '}';

  return (
    <div className="min-w-0 font-mono text-xs leading-5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1 text-left hover:bg-muted/60"
      >
        <ChevronDown className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${open ? '' : '-rotate-90'}`} />
        {label !== undefined && (
          <>
            <span className="text-amber-700 dark:text-amber-400">{isIndex ? label : `"${label}"`}</span>
            <span className="text-muted-foreground">: </span>
          </>
        )}
        <span className="text-muted-foreground">
          {open ? openBracket : `${openBracket}… ${entries.length} ${closeBracket}`}
        </span>
      </button>
      {open && (
        <div className="ml-2 border-l pl-2">
          {entries.map(([key, item]) => (
            <JsonNode key={key} label={key} isIndex={isArray} value={item} depth={depth + 1} />
          ))}
          <div className="pl-4 text-muted-foreground">{closeBracket}</div>
        </div>
      )}
    </div>
  );
};

const JsonViewer: React.FC<{ title: string; data: unknown }> = ({ title, data }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-w-0 rounded-lg border">
      <div className="flex items-center justify-between gap-2 bg-muted/40 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2 text-sm font-semibold"
        >
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? '' : '-rotate-90'}`} />
          <Braces className="h-4 w-4 text-muted-foreground" />
          {title}
        </button>
        <Button type="button" variant="outline" size="sm" onClick={() => { void handleCopy(); }}>
          {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
          {copied ? 'Tersalin' : 'Salin JSON'}
        </Button>
      </div>
      {open && (
        <div className="max-h-96 min-w-0 overflow-auto bg-card p-3">
          <JsonNode value={data} depth={0} />
        </div>
      )}
    </div>
  );
};

const renderKv = (label: string, value?: string) => {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-xs">
      <span className="min-w-[110px] font-semibold text-muted-foreground">{label}</span>
      <span className="break-all">{value}</span>
    </div>
  );
};

const ResumeMedisCard: React.FC<{ step: BoardStep }> = ({ step }) => {
  const [open, setOpen] = useState(true);
  const [showJson, setShowJson] = useState(false);
  const resume = step.resume_medis;
  if (!resume) return null;

  const sections = resume.sections || [];
  const sentRecords = resume.sent_records || [];
  const includedCount = resume.included_count ?? 0;
  const sentCount = resume.sent_count ?? 0;

  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-blue-300 bg-card p-2.5 dark:border-blue-800">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <h5 className="text-sm font-semibold">
          <span className="mr-2 inline-block rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
            {step.code || '28'}
          </span>
          {step.label}
          <small className="ml-1 font-mono text-xs font-normal text-muted-foreground">
            {step.resource_label || 'Composition'}
          </small>
        </h5>
        <span className="flex items-center gap-2">
          {sentCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800 dark:bg-green-900/40 dark:text-green-300">
              <CheckCircle2 className="h-3 w-3" />
              {sentCount} terkirim
            </span>
          ) : (
            <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              Belum terkirim
            </span>
          )}
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? '' : '-rotate-90'}`} />
        </span>
      </button>

      {open && (
        <div className="mt-2 space-y-3">
          <p className="text-xs text-muted-foreground">
            Composition yang merangkum seluruh kunjungan. Kirim paling akhir, setelah semua data lain masuk.
          </p>

          <div>
            <label className="mb-1 block text-xs font-semibold">Kunjungan</label>
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs">{resume.visit_label || '-'}</div>
            <span className="mt-1 block text-[11px] text-muted-foreground">
              1 kunjungan pada alur ini · {resume.encounter_text || 'Encounter belum ada'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Judul Dokumen</label>
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs">{resume.title || '-'}</div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal Dokumen</label>
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs">{resume.document_date || '-'}</div>
            </div>
          </div>

          <div className="overflow-hidden rounded-md border">
            <div className="flex items-center gap-1.5 border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
              <BookOpen className="h-3.5 w-3.5 text-blue-600" />
              Isi resume ({includedCount} resource)
            </div>
            {includedCount === 0 || sections.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">
                Belum ada resource terkirim untuk kunjungan ini.
              </div>
            ) : (
              sections.map((sec, index) => (
                <div
                  key={sec.key || index}
                  className="flex items-center justify-between gap-3 border-b px-3 py-2 last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{sec.path}</div>
                    <div className="text-[11px] text-muted-foreground break-words">{sec.preview}</div>
                  </div>
                  <span className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-full bg-muted px-2 text-[11px] font-semibold text-muted-foreground">
                    {sec.count ?? 0}
                  </span>
                </div>
              ))
            )}
          </div>

          {(resume.omitted_count ?? 0) > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Tidak disertakan ({resume.omitted_count}): {resume.omitted_text} — belum punya bagian padanan pada struktur resume koleksi resmi.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowJson((prev) => !prev)}>
              <Code2 className="mr-1.5 h-3.5 w-3.5" />
              {showJson ? 'Sembunyikan JSON' : 'Lihat JSON'}
            </Button>
          </div>

          {showJson && (
            <pre className="block max-h-80 w-full max-w-full overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-200">
              {resume.preview_json || 'Pratinjau JSON belum tersedia.'}
            </pre>
          )}

          {sentCount > 0 && (
            <div className="overflow-hidden rounded-md border">
              <div className="flex items-center gap-1.5 border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                Sudah terkirim ({sentCount})
              </div>
              {sentRecords.map((s, index) => (
                <div
                  key={s.id || index}
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 last:border-b-0"
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="break-words">{s.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <code className="rounded bg-muted px-1.5 py-0.5" title={s.remote_id}>{s.short_id}</code>
                    {s.time_text && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {s.time_text}
                      </span>
                    )}
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const RmeSatuSehatModal: React.FC<RmeSatuSehatModalProps> = ({
  isOpen,
  onClose,
  noRawat,
  patientName
}) => {
  const [activeTab, setActiveTab] = useState('erm');
  const [ermLoading, setErmLoading] = useState(false);
  const [ermData, setErmData] = useState<ErmssData | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardData, setBoardData] = useState<BoardData | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const normalizedNoRawat = String(noRawat || '').trim();

  const fetchErm = useCallback(async () => {
    if (!normalizedNoRawat) return;
    setErmLoading(true);
    setErmData(null);
    try {
      const response = await fetch(API_URLS.SATU_SEHAT_PLAYBOOK_RALAN_ERMSS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ no_rawat: normalizedNoRawat })
      });
      const json = await response.json().catch(() => null);
      setErmData(json || { status: 'error', message: `Gagal memuat ERM SATUSEHAT (HTTP ${response.status}).` });
    } catch (error) {
      setErmData({ status: 'error', message: 'Gagal menghubungi server.' });
    } finally {
      setErmLoading(false);
    }
  }, [normalizedNoRawat]);

  const fetchBoard = useCallback(async () => {
    if (!normalizedNoRawat) return;
    setBoardLoading(true);
    setBoardError(null);
    try {
      const response = await fetch(API_URLS.SATU_SEHAT_PLAYBOOK_RALAN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ no_rawat: normalizedNoRawat })
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || json?.status !== 'success') {
        throw new Error(json?.message || `Gagal memuat Playbook Rawat Jalan (HTTP ${response.status}).`);
      }
      setBoardData(json.data || null);
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Gagal memuat data.');
    } finally {
      setBoardLoading(false);
    }
  }, [normalizedNoRawat]);

  useEffect(() => {
    if (!isOpen || !normalizedNoRawat) return;
    setActiveTab('erm');
    setErmData(null);
    setBoardData(null);
    setBoardError(null);
    void fetchErm();
    void fetchBoard();
  }, [isOpen, normalizedNoRawat, fetchErm, fetchBoard]);

  const toggleCluster = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderErm = () => {
    if (ermLoading) {
      return (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat data ERM dari SATUSEHAT berdasarkan Encounter...
        </div>
      );
    }
    if (!ermData) {
      return <p className="py-6 text-sm text-muted-foreground">Belum ada data.</p>;
    }
    if (ermData.status !== 'success') {
      return (
        <div className="space-y-3">
          <Alert variant="destructive"><AlertDescription>{ermData.message || 'Gagal memuat ERM SATUSEHAT.'}</AlertDescription></Alert>
          <JsonViewer title="JSON Respon Fetch by Encounter" data={ermData} />
        </div>
      );
    }

    const enc = ermData.encounter || {};
    const groups = ermData.groups || [];
    const total = groups.reduce((sum, group) => sum + (group.count || group.items?.length || 0), 0);

    return (
      <div className="min-w-0 space-y-3">
        <div className="rounded-lg border bg-muted/40 p-3">
          <div className="mb-2 text-sm font-bold">
            Encounter <code>{enc.id}</code>{' '}
            <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
              {enc.status || '-'}
            </span>
          </div>
          {renderKv('Kelas', enc.class)}
          {renderKv('Pasien', enc.subject)}
          {renderKv('Praktisi', enc.practitioner)}
          {renderKv('Periode', `${enc.period_start || ''}${enc.period_end ? ` — ${enc.period_end}` : ''}`)}
          {renderKv('Lokasi', enc.locations?.join('; '))}
          {renderKv('Faskes', enc.organization)}
          {renderKv('Diagnosis', enc.diagnoses?.join('; '))}
        </div>

        {groups.map((group) => {
          const count = group.count || group.items?.length || 0;
          return (
            <div key={group.type} className="rounded-lg border">
              <div className="flex items-center justify-between bg-muted/40 px-3 py-2 text-sm font-semibold">
                <span>
                  {group.label || group.type}{' '}
                  <small className="font-normal text-muted-foreground">{group.type}</small>
                </span>
                <span className="rounded bg-sky-100 px-2 py-0.5 text-xs text-sky-800 dark:bg-sky-900/40 dark:text-sky-300">
                  {count}
                </span>
              </div>
              <div className="px-3 py-1">
                {count === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">Tidak ada data.</p>
                ) : (
                  group.items.map((item, index) => (
                    <div key={`${group.type}-${item.id || index}`} className="border-b py-2 last:border-b-0">
                      <div className="text-sm font-semibold">{item.title || item.type}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {[
                          item.code ? `Kode: ${item.code}` : '',
                          item.status ? `Status: ${item.status}` : '',
                          item.date ? `Waktu: ${item.date}` : '',
                          item.id ? `ID: ${item.id}` : ''
                        ].filter(Boolean).join(' · ')}
                      </div>
                      {(item.details || []).map((detail, detailIndex) => (
                        <div key={detailIndex} className="mt-0.5 text-xs">{detail}</div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}

        {ermData.warnings && ermData.warnings.length > 0 && (
          <Alert>
            <AlertDescription>
              <strong>Sebagian data gagal dimuat:</strong>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {ermData.warnings.map((warn, index) => <li key={index}>{warn}</li>)}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {total === 0 && !(ermData.warnings && ermData.warnings.length) && (
          <Alert>
            <AlertDescription>Belum ada resource klinis yang terhubung ke Encounter ini di SATUSEHAT.</AlertDescription>
          </Alert>
        )}

        <JsonViewer title="JSON Respon Fetch by Encounter" data={ermData} />
      </div>
    );
  };

  const renderBoard = () => {
    if (boardLoading) {
      return (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat Playbook Rawat Jalan...
        </div>
      );
    }
    if (boardError) {
      return <Alert variant="destructive"><AlertDescription>{boardError}</AlertDescription></Alert>;
    }
    if (!boardData) {
      return <p className="py-6 text-sm text-muted-foreground">Belum ada data.</p>;
    }

    return (
      <div className="min-w-0 space-y-3">
        <div className="rounded-lg border bg-muted/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm">Kunjungan Rawat Jalan · {boardData.no_rawat}</strong>
            <span className="text-xs text-muted-foreground">{boardData.progress_text}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Pasien</div>
              <div className="text-sm font-semibold">{boardData.nm_pasien}</div>
              <small className="text-xs text-muted-foreground">No. RM {boardData.no_rkm_medis}</small>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Tanggal / Jam</div>
              <div className="text-sm font-semibold">{boardData.tgl_registrasi} {boardData.jam_reg}</div>
              <small className="text-xs text-muted-foreground">{boardData.nm_poli}</small>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Dokter / DPJP</div>
              <div className="text-sm font-semibold">{boardData.nm_dokter}</div>
              <small className="text-xs text-muted-foreground">
                Encounter: {boardData.encounter_id || 'belum ada'}
              </small>
            </div>
          </div>
          <div className="mt-3">
            <Progress value={boardData.progress_percent} className="mb-1 h-2" />
            <small className="text-xs text-muted-foreground">{boardData.progress_percent}%</small>
          </div>
        </div>

        {(boardData.clusters || []).map((cluster) => {
          const isCollapsed = Boolean(collapsed[cluster.key]);
          return (
            <div key={cluster.key} className="min-w-0 overflow-hidden rounded-lg border">
              <button
                type="button"
                onClick={() => toggleCluster(cluster.key)}
                className="flex w-full items-center justify-between gap-2 bg-muted/40 px-3 py-2 text-left text-sm font-semibold"
              >
                <span>
                  {cluster.label}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">({cluster.total} langkah)</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                />
              </button>
              {!isCollapsed && (
                <div className="space-y-2 p-2">
                  {cluster.steps.map((step) =>
                    step.id === 'penutupan.resume_medis' ? (
                      <ResumeMedisCard key={step.id} step={step} />
                    ) : (
                    <div key={step.id} className="min-w-0 overflow-hidden rounded-md border bg-card p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-sm font-semibold">
                          {step.code && (
                            <span className="mr-2 inline-block rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
                              {step.code}
                            </span>
                          )}
                          {step.label}
                          {step.resource_label && (
                            <small className="ml-1 font-mono text-xs font-normal text-muted-foreground">
                              {step.resource_label}
                            </small>
                          )}
                        </h5>
                        <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${badgeClass(step.badge_class)}`}>
                          {step.badge_text}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{step.desc}</div>
                      {!(step.counts_text === 'Tidak ada data pada kunjungan ini' && (
                        step.keluhan_utama?.keluhan || step.pemeriksaan_fisik?.items?.length || step.lab_permintaan?.items?.length || step.lab_spesimen?.items?.length || step.lab_hasil?.groups?.length || step.visit_detail || step.encounter_summary?.ok
                      )) && (
                        <div className="mt-1 text-xs text-muted-foreground">
                          {step.ref_id ? (
                            <>ID: <code>{step.ref_id}</code></>
                          ) : (
                            step.counts_text
                          )}
                        </div>
                      )}
                      {step.lock_reason && (
                        <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                          {step.lock_reason}
                        </div>
                      )}
                      {step.last_message && (
                        <div className="mt-1 text-xs text-muted-foreground">
                          {step.last_at} — {step.last_message}
                        </div>
                      )}
                      {step.id === 'pembukaan.kunjungan' && step.visit_detail && (
                        <div className="mt-2 rounded-md border bg-muted/30 p-2 text-xs">
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Data Kunjungan (reg_periksa)
                          </div>
                          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                            {renderKv('Tgl / Jam Reg', `${step.visit_detail.tgl_registrasi || ''} ${step.visit_detail.jam_reg || ''}`.trim())}
                            {renderKv('Pasien', step.visit_detail.nm_pasien)}
                            {renderKv('No. RM', step.visit_detail.no_rkm_medis)}
                            {renderKv('Poli', `${step.visit_detail.kd_poli || ''} ${step.visit_detail.nm_poli || ''}`.trim())}
                            {renderKv('Dokter / DPJP', `${step.visit_detail.kd_dokter || ''} ${step.visit_detail.nm_dokter || ''}`.trim())}
                            {renderKv('Status Lanjut', step.visit_detail.status_lanjut)}
                            {renderKv('Status Kunjungan', step.visit_detail.stts)}
                            {renderKv('Status Bayar', step.visit_detail.status_bayar)}
                          </div>
                          {renderKv('Encounter', step.encounter_id ? `Encounter/${step.encounter_id}` : 'belum ada')}
                        </div>
                      )}
                      {step.id === 'asesmen.kondisi' && step.keluhan_utama && (
                        <div className="mt-2 rounded-md border bg-muted/30 p-2 text-xs">
                          {step.keluhan_utama.tgl_perawatan && (
                            <div className="mb-1 text-[11px] text-muted-foreground">
                              {`${step.keluhan_utama.tgl_perawatan} ${step.keluhan_utama.jam_rawat || ''}`.trim()}
                            </div>
                          )}
                          {step.keluhan_utama.keluhan ? (
                            <div className="whitespace-pre-wrap text-sm">{step.keluhan_utama.keluhan}</div>
                          ) : (
                            <div className="text-muted-foreground">Belum ada data keluhan.</div>
                          )}
                        </div>
                      )}
                      {step.id === 'asesmen.observasi' && step.pemeriksaan_fisik && (
                        <div className="mt-2 space-y-2">
                          {step.pemeriksaan_fisik.items?.length ? (
                            step.pemeriksaan_fisik.items.map((item, idx) => (
                              <div key={idx} className="rounded-md border bg-muted/30 p-2 text-xs">
                                {(item.tgl_perawatan || item.jam_rawat) && (
                                  <div className="mb-1 text-[11px] text-muted-foreground">
                                    {`${item.tgl_perawatan || ''} ${item.jam_rawat || ''}`.trim()}
                                  </div>
                                )}
                                <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                                  {renderKv('Suhu Tubuh', item.values?.suhu_tubuh)}
                                  {renderKv('Tensi', item.values?.tensi)}
                                  {renderKv('Nadi', item.values?.nadi)}
                                  {renderKv('Respirasi', item.values?.respirasi)}
                                  {renderKv('SpO2', item.values?.spo2)}
                                  {renderKv('Tinggi', item.values?.tinggi)}
                                  {renderKv('Berat', item.values?.berat)}
                                  {renderKv('GCS', item.values?.gcs)}
                                </div>
                                {item.values?.pemeriksaan && (
                                  <div className="mt-1 whitespace-pre-wrap text-sm">{item.values.pemeriksaan}</div>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                              Belum ada data pemeriksaan fisik.
                            </div>
                          )}
                        </div>
                      )}
                      {step.id === 'penunjang.lab_permintaan' && step.lab_permintaan && (
                        <div className="mt-2 space-y-2">
                          {step.lab_permintaan.items?.length ? (
                            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                              {step.lab_permintaan.items.map((order, idx) => (
                                <div key={idx} className="rounded-md border bg-muted/30 p-2 text-xs">
                                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] text-muted-foreground">
                                      {`${order.tgl_permintaan || ''} ${order.jam_permintaan || ''}`.trim()}
                                    </span>
                                    <code className="rounded bg-muted px-1.5 py-0.5">{order.noorder}</code>
                                  </div>
                                  <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                                    {renderKv('Dokter Perujuk', order.dokter_perujuk)}
                                    {renderKv('Status', order.status)}
                                    {renderKv('Kategori', order.kategori)}
                                    {renderKv('Sampel', `${order.tgl_sampel || ''} ${order.jam_sampel || ''}`.trim())}
                                    {renderKv('Hasil', `${order.tgl_hasil || ''} ${order.jam_hasil || ''}`.trim())}
                                  </div>
                                  {order.items?.length ? (
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                      {order.items.map((it, i) => (
                                        <li key={i}>{it.nm_perawatan || it.kd_jenis_prw}</li>
                                      ))}
                                    </ul>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                              Belum ada data permintaan laboratorium.
                            </div>
                          )}
                        </div>
                      )}
                      {step.id === 'penunjang.lab_spesimen' && step.lab_spesimen && (
                        <div className="mt-2 space-y-2">
                          {step.lab_spesimen.items?.length ? (
                            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                              {step.lab_spesimen.items.map((sp, idx) => (
                                <div key={idx} className="rounded-md border bg-muted/30 p-2 text-xs">
                                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] text-muted-foreground">
                                      {`${sp.tgl_sampel || ''} ${sp.jam_sampel || ''}`.trim()}
                                    </span>
                                    <code className="rounded bg-muted px-1.5 py-0.5">{sp.noorder}</code>
                                  </div>
                                  {renderKv('Kategori', sp.kategori)}
                                  {sp.items?.length ? (
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                      {sp.items.map((it, i) => (
                                        <li key={i}>{it.nm_perawatan || it.kd_jenis_prw}</li>
                                      ))}
                                    </ul>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                              Belum ada data spesimen laboratorium.
                            </div>
                          )}
                        </div>
                      )}
                      {step.id === 'penunjang.lab_hasil' && step.lab_hasil && (
                        <div className="mt-2 space-y-2">
                          {step.lab_hasil.groups?.length ? (
                            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                              {step.lab_hasil.groups.map((g, idx) => (
                                <div key={idx} className="rounded-md border bg-muted/30 p-2 text-xs">
                                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-sm font-semibold">{g.nm_perawatan || g.kd_jenis_prw}</span>
                                    <span className="text-[11px] text-muted-foreground">
                                      {`${g.tgl_periksa || ''} ${g.jam || ''}`.trim()}
                                    </span>
                                  </div>
                                  {g.details?.length ? (
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left text-xs">
                                        <thead className="text-muted-foreground">
                                          <tr>
                                            <th className="py-0.5 pr-2 font-semibold">Pemeriksaan</th>
                                            <th className="py-0.5 pr-2 font-semibold">Hasil</th>
                                            <th className="py-0.5 pr-2 font-semibold">Rujukan</th>
                                            <th className="py-0.5 font-semibold">Keterangan</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {g.details.map((d, i) => (
                                            <tr key={i} className="border-t">
                                              <td className="py-0.5 pr-2">{d.nama || '-'}</td>
                                              <td className="py-0.5 pr-2 font-semibold">
                                                {d.nilai ? `${d.nilai}${d.satuan ? ` ${d.satuan}` : ''}` : '-'}
                                              </td>
                                              <td className="py-0.5 pr-2">{d.nilai_rujukan || '-'}</td>
                                              <td className="py-0.5">{d.keterangan || '-'}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="text-muted-foreground">Belum ada nilai hasil.</div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                              Belum ada data hasil laboratorium.
                            </div>
                          )}
                        </div>
                      )}
                      {step.id === 'pembukaan.ruang_pemeriksaan' && step.encounter_summary && (
                        step.encounter_summary.ok ? (
                          <div className="mt-2 rounded-lg border bg-card p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-sm font-semibold">
                                <HeartPulse className="h-4 w-4" />
                                Kunjungan berjalan
                              </span>
                              <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                                {step.encounter_summary.status || '-'}
                              </span>
                            </div>
                            {step.encounter_summary.location_display && (
                              <div className="mt-2 flex items-start gap-1.5 text-sm">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{step.encounter_summary.location_display}</span>
                              </div>
                            )}
                            {step.encounter_summary.period_start && (
                              <div className="mt-1 flex items-start gap-1.5 text-sm">
                                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>Mulai {step.encounter_summary.period_start}</span>
                              </div>
                            )}
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-muted-foreground">
                              <span>
                                {step.encounter_summary.history_count ?? 0} riwayat status{'  '}
                                {step.encounter_summary.location_count ?? 0} ruangan
                              </span>
                              <code className="rounded bg-muted px-1.5 py-0.5">{step.encounter_summary.id}</code>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                            {step.encounter_summary.error || 'Gagal mengambil data Encounter dari SATUSEHAT.'}
                          </div>
                        )
                      )}
                      {step.manual_count ? (
                        <div className="mt-1.5 text-xs">
                          <strong>Form manual:</strong>
                          {step.manual_items?.map((item) => (
                            <div key={item.id} className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass(item.badge_class)}`}>
                                {item.status_text}
                              </span>
                              <code>{item.resource_type}</code>
                              {item.resource_id && <small>ID: {item.resource_id}</small>}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Network className="h-5 w-5" />
            Monitoring RME Satu Sehat
            {patientName ? <small className="font-normal text-muted-foreground">· {patientName}</small> : null}
          </DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0">
          <TabsList className="mb-3">
            <TabsTrigger value="erm">
              <HeartPulse className="mr-2 h-4 w-4" />
              RME Satu Sehat
            </TabsTrigger>
            <TabsTrigger value="simrs">
              <Network className="mr-2 h-4 w-4" />
              RME SIMRS
            </TabsTrigger>
          </TabsList>

          <div className="max-h-[65vh] min-w-0 overflow-y-auto overflow-x-hidden pr-1">
            <TabsContent value="erm" className="mt-0 min-w-0">
              {renderErm()}
            </TabsContent>
            <TabsContent value="simrs" className="mt-0 min-w-0">
              {renderBoard()}
            </TabsContent>
          </div>
        </Tabs>

        <div className="flex justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => { void (activeTab === 'erm' ? fetchErm() : fetchBoard()); }}
            disabled={activeTab === 'erm' ? ermLoading : boardLoading}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Muat Ulang
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default RmeSatuSehatModal;

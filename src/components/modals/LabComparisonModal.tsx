import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Info, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { API_URLS } from '@/config/api';

interface LabComparisonValue {
  value: string;
  flag: '' | 'H' | 'L';
  reference: string;
}

interface LabComparisonItem {
  name: string;
  unit: string;
  reference: string;
  values: Record<string, LabComparisonValue>;
}

interface LabComparisonGroup {
  name: string;
  items: LabComparisonItem[];
}

interface LabComparisonDate {
  key: string;
  tgl_periksa: string;
  jam: string;
}

interface LabComparisonData {
  scope: 'visit' | 'patient';
  months: number;
  no_rawat: string;
  no_rkm_medis: string;
  patient_name: string;
  period_start: string;
  period_end: string;
  range: { start: string; end: string };
  dates: LabComparisonDate[];
  groups: LabComparisonGroup[];
  summary: { groupCount: number; itemCount: number; dateCount: number };
}

interface LabComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  noRawat: string;
  noRkmMedis: string;
}

const formatShortDate = (value: string) => {
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return raw;
  return `${match[3]}-${match[2]}-${match[1]}`;
};

export const LabComparisonModal: React.FC<LabComparisonModalProps> = ({
  isOpen,
  onClose,
  noRawat,
  noRkmMedis
}) => {
  const [data, setData] = useState<LabComparisonData | null>(null);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [allVisits, setAllVisits] = useState(true);

  const normalizedNoRawat = String(noRawat || '').trim();
  const normalizedNoRm = String(noRkmMedis || '').trim();

  const fetchComparison = useCallback(async (mode: 'initial' | 'manual', useAllVisits: boolean) => {
    if (!normalizedNoRawat && !normalizedNoRm) {
      setData(null);
      setError('Data kunjungan pasien tidak tersedia.');
      return;
    }

    if (mode === 'initial') setLoading(true);
    if (mode === 'manual') setIsRefreshing(true);

    try {
      const params = new URLSearchParams({ action: 'get_lab_comparison' });
      if (useAllVisits && normalizedNoRm) {
        params.set('all_visits', '1');
        params.set('no_rkm_medis', normalizedNoRm);
      } else {
        params.set('no_rawat', normalizedNoRawat);
      }

      const response = await fetch(`${API_URLS.LABORATORY_DATA}?${params.toString()}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data) {
        throw new Error(payload?.error || 'Gagal mengambil perbandingan hasil laboratorium');
      }

      setData(payload.data as LabComparisonData);
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Gagal mengambil perbandingan hasil laboratorium');
      setData(null);
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'manual') setIsRefreshing(false);
    }
  }, [normalizedNoRawat, normalizedNoRm]);

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setAllVisits(true);
    void fetchComparison('initial', true);
  }, [isOpen, fetchComparison]);

  const handleAllVisitsChange = (checked: boolean) => {
    setAllVisits(checked);
    void fetchComparison('initial', checked);
  };

  const dates = data?.dates || [];

  const filteredGroups = useMemo(() => {
    const groups = data?.groups || [];
    const keyword = search.trim().toLowerCase();
    if (!keyword) {
      return groups.map((group) => ({ name: group.name, items: group.items, count: group.items.length }));
    }

    return groups
      .map((group) => {
        const groupMatches = group.name.toLowerCase().includes(keyword);
        const matchedItems = group.items.filter((item) => item.name.toLowerCase().includes(keyword));
        const items = groupMatches ? group.items : matchedItems;
        return { name: group.name, items, count: items.length };
      })
      .filter((group) => group.items.length > 0);
  }, [data, search]);

  const totalItems = filteredGroups.reduce((total, group) => total + group.count, 0);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[98vw] max-w-7xl max-h-[95vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            Perbandingan Hasil Laboratorium
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 flex-1 min-h-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari grup atau nama pemeriksaan"
                className="pl-9"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
              <Checkbox
                checked={allVisits}
                onCheckedChange={(checked) => handleAllVisitsChange(checked === true)}
                disabled={!normalizedNoRm}
              />
              Semua Kunjungan{normalizedNoRm ? ` (No RM: ${normalizedNoRm})` : ''}
            </label>
            {data && (
              <span className="text-sm text-muted-foreground">
                {filteredGroups.length} grup &bull; {totalItems} pemeriksaan &bull; {dates.length} tanggal hasil
              </span>
            )}
          </div>

          {data && allVisits && data.period_start && data.period_end && (
            <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-2 text-xs text-primary">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Berdasarkan No RM menampilkan hasil maksimal {data.months} bulan terakhir (
                {formatShortDate(data.period_start)} s/d {formatShortDate(data.period_end)})
              </span>
            </div>
          )}

          {loading ? (
            <div className="flex h-[320px] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-auto rounded-md border">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted/60">
                    <th className="sticky left-0 top-0 z-20 min-w-[180px] border-b border-r bg-muted/60 p-2 text-left font-medium">
                      Nama Pemeriksaan
                    </th>
                    {dates.map((date) => (
                      <th
                        key={date.key}
                        className="sticky top-0 z-10 min-w-[110px] border-b border-l bg-muted/60 p-2 text-center align-top font-medium"
                      >
                        <div className="whitespace-nowrap tabular-nums">{formatShortDate(date.tgl_periksa)}</div>
                        <div className="whitespace-nowrap text-xs font-normal text-muted-foreground tabular-nums">
                          {date.jam}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredGroups.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(dates.length + 1, 1)}
                        className="p-8 text-center text-sm text-muted-foreground"
                      >
                        Tidak ada data hasil laboratorium untuk ditampilkan.
                      </td>
                    </tr>
                  ) : (
                    filteredGroups.map((group) => (
                      <React.Fragment key={group.name}>
                        <tr className="bg-primary/5">
                          <td
                            colSpan={Math.max(dates.length + 1, 1)}
                            className="sticky left-0 z-10 border-b border-t p-2 text-xs font-semibold uppercase tracking-wide text-primary"
                          >
                            {group.name} ({group.count})
                          </td>
                        </tr>
                        {group.items.map((item) => (
                          <tr key={`${group.name}-${item.name}`} className="border-b last:border-b-0">
                            <td className="sticky left-0 z-10 min-w-[180px] border-r bg-background p-2">
                              <div className="font-medium">{item.name}</div>
                              {item.unit && (
                                <div className="text-xs text-muted-foreground">{item.unit}</div>
                              )}
                            </td>
                            {dates.map((date) => {
                              const cell = item.values[date.key];
                              if (!cell || !cell.value) {
                                return <td key={date.key} className="border-l p-2 text-center" />;
                              }
                              return (
                                <td
                                  key={date.key}
                                  className={`border-l p-2 text-center tabular-nums ${
                                    cell.flag === 'H'
                                      ? 'text-red-600 font-semibold'
                                      : cell.flag === 'L'
                                        ? 'text-blue-600 font-semibold'
                                        : ''
                                  }`}
                                >
                                  {cell.value}
                                  {cell.flag ? ` (${cell.flag})` : ''}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void fetchComparison('manual', allVisits)}
              disabled={loading || isRefreshing}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Muat Ulang
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              <X className="mr-2 h-4 w-4" />
              Tutup
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

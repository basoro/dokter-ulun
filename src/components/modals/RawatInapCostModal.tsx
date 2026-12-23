import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Info, Loader2, RefreshCw, Wallet } from 'lucide-react';
import { API_URLS } from '@/config/api';

interface CostItem {
  name: string;
  qty: number;
  unit_price: number | null;
  total: number;
}

interface CostComponent {
  key: string;
  label: string;
  total: number;
  items: CostItem[];
}

interface RawatInapCostModalProps {
  isOpen: boolean;
  onClose: () => void;
  noRawat: string;
}

const REFRESH_INTERVAL_MS = 30000;

const formatRupiah = (value: number) => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const formatQty = (value: number) => {
  const numeric = Number(value || 0);
  return Number.isInteger(numeric) ? String(numeric) : numeric.toLocaleString('id-ID');
};

export const RawatInapCostModal: React.FC<RawatInapCostModalProps> = ({ isOpen, onClose, noRawat }) => {
  const [components, setComponents] = useState<CostComponent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [activeTab, setActiveTab] = useState('semua');
  const timerRef = useRef<number | null>(null);

  const fetchEstimate = useCallback(async (mode: 'initial' | 'auto' | 'manual') => {
    const normalizedNoRawat = String(noRawat || '').trim();
    if (!normalizedNoRawat) {
      setComponents([]);
      setTotal(0);
      return;
    }

    if (mode === 'initial') setLoading(true);
    if (mode === 'manual') setIsRefreshing(true);

    try {
      const response = await fetch(`${API_URLS.RAWAT_INAP_COST}?no_rawat=${encodeURIComponent(normalizedNoRawat)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data) {
        throw new Error(payload?.error || 'Gagal mengambil perkiraan biaya');
      }

      setComponents(Array.isArray(payload.data.components) ? payload.data.components : []);
      setTotal(Number(payload.data.total || 0));
      setLastUpdated(new Date());
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Gagal mengambil perkiraan biaya');
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'manual') setIsRefreshing(false);
    }
  }, [noRawat]);

  useEffect(() => {
    if (!isOpen) return;

    void fetchEstimate('initial');
    timerRef.current = window.setInterval(() => {
      void fetchEstimate('auto');
    }, REFRESH_INTERVAL_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOpen, fetchEstimate]);

  useEffect(() => {
    if (!isOpen) setActiveTab('semua');
  }, [isOpen]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[98vw] max-w-7xl max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-600" />
            Perkiraan Biaya Rawat Inap
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {lastUpdated
                ? `Terakhir diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}`
                : 'Memuat data biaya...'}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void fetchEstimate('manual')}
              disabled={loading || isRefreshing}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Perbarui
            </Button>
          </div>

          {loading ? (
            <div className="flex h-[320px] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : (
            <>
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
                  <TabsTrigger value="semua">Semua</TabsTrigger>
                  {components.map((component) => (
                    <TabsTrigger key={component.key} value={component.key}>
                      {component.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="semua" className="mt-4">
                  <div className="rounded-md border">
                    {components.map((component) => (
                      <div
                        key={component.key}
                        className="flex items-center justify-between gap-3 border-b p-3 text-sm last:border-b-0"
                      >
                        <span className="flex items-center gap-2">
                          <span className="font-medium">{component.label}</span>
                          {component.items.length > 0 && (
                            <Badge variant="secondary" className="text-[10px]">
                              {component.items.length} item
                            </Badge>
                          )}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatRupiah(component.total)}</span>
                      </div>
                    ))}

                    <div className="flex items-center justify-between bg-muted/50 p-3 text-sm font-semibold">
                      <span>Total Perkiraan</span>
                      <span className="tabular-nums text-primary">{formatRupiah(total)}</span>
                    </div>
                  </div>
                </TabsContent>

                {components.map((component) => (
                  <TabsContent key={component.key} value={component.key} className="mt-4">
                    {component.items.length === 0 ? (
                      <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                        Belum ada transaksi pada komponen {component.label}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-md border">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-muted/50">
                              <th className="p-3 text-left font-medium">Nama</th>
                              <th className="p-3 text-right font-medium">Qty</th>
                              <th className="p-3 text-right font-medium">Harga</th>
                              <th className="p-3 text-right font-medium">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {component.items.map((item, index) => (
                              <tr key={`${component.key}-${index}`} className="border-t">
                                <td className="p-3">{item.name}</td>
                                <td className="p-3 text-right tabular-nums">{formatQty(item.qty)}</td>
                                <td className="p-3 text-right tabular-nums">
                                  {item.unit_price === null ? '-' : formatRupiah(item.unit_price)}
                                </td>
                                <td className="p-3 text-right tabular-nums">{formatRupiah(item.total)}</td>
                              </tr>
                            ))}
                            <tr className="border-t bg-muted/50 font-semibold">
                              <td className="p-3" colSpan={3}>
                                Subtotal {component.label}
                              </td>
                              <td className="p-3 text-right tabular-nums text-primary">
                                {formatRupiah(component.total)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </TabsContent>
                ))}
              </Tabs>

              <div className="flex items-start gap-2 rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Angka ini adalah perkiraan realtime dari transaksi yang sudah tercatat. Pilih salah satu tab untuk
                  melihat rincian item tiap komponen.
                </span>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

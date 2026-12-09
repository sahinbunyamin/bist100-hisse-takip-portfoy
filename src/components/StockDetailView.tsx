
import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Upload, TrendingUp, Calendar, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import { ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { Transaction, SellTransaction, StockSplitEvent } from '../types';
import HistoricalDataModal from './HistoricalDataModal';

interface StockDetailViewProps {
  stockCode: string;
  transactions: Transaction[];
  sellHistory: SellTransaction[];
  onBack: () => void;
  onAddTransaction?: (transaction: Transaction) => void;
}

interface TimelineData {
  date: string;       // YYYY-MM-DD
  displayDate: string; // DD.MM.YYYY
  price: number;
  avgCost: number | null;
  quantity: number;
  value: number;
}

const StockDetailView: React.FC<StockDetailViewProps> = ({ stockCode, transactions, sellHistory, onBack, onAddTransaction }) => {
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [historicalPrices, setHistoricalPrices] = useState<{ date: string; price: number }[]>([]);
  const [isFetchingHistory, setIsFetchingHistory] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<string | null>(null);
  const [splits, setSplits] = useState<StockSplitEvent[]>([]);
  const [hoveredSplit, setHoveredSplit] = useState<{
    split: StockSplitEvent;
    isRecorded: boolean;
    heldBefore: number;
    heldAfter: number;
    prevPrice: number | null;
    newPrice: number | null;
    x: number;
    y: number;
  } | null>(null);
  const [dismissedSplits, setDismissedSplits] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`dismissed_splits_${stockCode}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [paidPrices, setPaidPrices] = useState<Record<string, string>>({});

  const firstBuyDate = useMemo(() => {
    const buys = transactions.filter(t => t.stockCode === stockCode).map(t => t.date).filter(Boolean).sort();
    return buys.length > 0 ? buys[0] : '2022-01-01';
  }, [transactions, stockCode]);

  // Load historical prices & splits from LocalStorage or disk
  useEffect(() => {
    const loadHist = async () => {
      const saved = localStorage.getItem(`history_prices_${stockCode}`);
      let loadedPrices = false;
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setHistoricalPrices(parsed);
            loadedPrices = true;
          }
        } catch (e) {
          console.error("Failed to load history from localStorage");
        }
      }
      if (!loadedPrices) {
        try {
          const res = await fetch(`/api/stock-history?symbol=${encodeURIComponent(stockCode)}`);
          if (res.ok) {
            const json = await res.json();
            if (json.ok && json.exists && Array.isArray(json.data) && json.data.length > 0) {
              setHistoricalPrices(json.data);
              localStorage.setItem(`history_prices_${stockCode}`, JSON.stringify(json.data));
            }
          }
        } catch { }
      }

      // Load splits from data/splits.json (or localStorage fallback)
      try {
        const spRes = await fetch(`/api/splits?symbol=${encodeURIComponent(stockCode)}`);
        if (spRes.ok) {
          const spJson = await spRes.json();
          if (spJson.ok && Array.isArray(spJson.splits)) {
            setSplits(spJson.splits);
            localStorage.setItem(`splits_${stockCode}`, JSON.stringify(spJson.splits));
            return;
          }
        }
      } catch { }
      const savedSplits = localStorage.getItem(`splits_${stockCode}`);
      if (savedSplits) {
        try {
          const parsedSp = JSON.parse(savedSplits);
          if (Array.isArray(parsedSp)) setSplits(parsedSp);
        } catch { }
      }
    };
    loadHist();
  }, [stockCode]);

  // Save historical prices when updated
  useEffect(() => {
    if (historicalPrices.length > 0) {
      localStorage.setItem(`history_prices_${stockCode}`, JSON.stringify(historicalPrices));
    }
  }, [historicalPrices, stockCode]);

  const handlePriceImport = (data: { date: string; price: number }[]) => {
    setHistoricalPrices(data);
    setIsImportModalOpen(false);
    fetch(`/api/stock-history?symbol=${encodeURIComponent(stockCode)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    }).catch(() => { });
  };

  const handleFetchHistoryFromYahoo = async () => {
    setIsFetchingHistory(true);
    setHistoryStatus(null);
    try {
      const res = await fetch(`/api/bist-history?symbol=${encodeURIComponent(stockCode)}&from=${encodeURIComponent(firstBuyDate)}`);
      const json = await res.json();
      if (!json.ok) {
        setHistoryStatus('Tarihçe alınamadı: ' + (json.error || 'Hata'));
        return;
      }
      if (Array.isArray(json.splits)) {
        setSplits(json.splits);
        localStorage.setItem(`splits_${stockCode}`, JSON.stringify(json.splits));
      }
      if (Array.isArray(json.data) && json.data.length > 0) {
        setHistoricalPrices(json.data);
        localStorage.setItem(`history_prices_${stockCode}`, JSON.stringify(json.data));
        const splitMsg = Array.isArray(json.splits) && json.splits.length > 0
          ? ` (${json.splits.length} bölünme olayı data/splits.json dosyasına eklendi)`
          : '';
        setHistoryStatus(`${firstBuyDate.slice(0, 7)} tarihinden itibaren ${json.data.length} aylık kapanış verisi Yahoo'dan indirildi ve data/history/${stockCode}.json dosyasına kaydedildi.${splitMsg}`);
      } else {
        setHistoryStatus('Yahoo Finance üzerinden bu tarih aralığı için veri dönmedi.');
      }
    } catch {
      setHistoryStatus('Tarihçe servisine bağlanılamadı (npm run dev / preview gerekli).');
    } finally {
      setIsFetchingHistory(false);
    }
  };

  // Main Calculation Logic
  const timelineData: TimelineData[] = useMemo(() => {
    const stockBuys = transactions.filter(t => t.stockCode === stockCode);
    const stockSells = sellHistory.filter(t => t.stockCode === stockCode);

    if (stockBuys.length === 0) return [];

    // Find first transaction date
    const allDates = [...stockBuys.map(t => t.date), ...stockSells.map(t => t.date)];
    allDates.sort();
    const startDateStr = allDates[0]; // First ever transaction

    if (!startDateStr) return [];

    const startDate = new Date(startDateStr);
    const now = new Date();

    // Normalize start date to the 1st of that month
    startDate.setDate(1);

    const sortedEvents = [
      ...stockBuys.map(t => ({ type: 'B' as const, date: t.date, qty: t.originalQuantity, price: t.price })),
      ...stockSells.map(t => ({ type: 'S' as const, date: t.date, qty: t.quantity, price: t.price }))
    ].sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'B' ? -1 : 1));

    const lots: { qty: number; price: number }[] = [];
    let eventIdx = 0;
    const result: TimelineData[] = [];

    // Loop month by month from Start Date until Now
    const currentIter = new Date(startDate);
    while (currentIter <= now) {
      const snapshotDateStr = currentIter.toISOString().split('T')[0]; // YYYY-MM-DD (1st of month)
      const snapshotDate = new Date(snapshotDateStr);

      // 1. Advance chronological FIFO queue up to snapshotDate (with bedelsiz / 0 TL split adjustment)
      while (eventIdx < sortedEvents.length) {
        const ev = sortedEvents[eventIdx];
        const evDate = new Date(ev.date);
        if (evDate > snapshotDate) break;

        if (ev.type === 'B') {
          if (ev.price === 0 && lots.length > 0) {
            const curQty = lots.reduce((sum, l) => sum + l.qty, 0);
            if (curQty > 0) {
              const factor = (curQty + ev.qty) / curQty;
              for (let i = 0; i < lots.length; i++) {
                lots[i] = { qty: lots[i].qty * factor, price: lots[i].price / factor };
              }
            }
          } else {
            lots.push({ qty: ev.qty, price: ev.price });
          }
        } else {
          let rem = ev.qty;
          while (rem > 0 && lots.length > 0) {
            if (lots[0].qty <= rem) {
              rem -= lots[0].qty;
              lots.shift();
            } else {
              lots[0] = { qty: lots[0].qty - rem, price: lots[0].price };
              rem = 0;
            }
          }
        }
        eventIdx++;
      }

      const rawQty = lots.reduce((sum, l) => sum + l.qty, 0);
      const qty = Math.max(0, Math.round(rawQty * 10000) / 10000);
      const remainingCost = lots.reduce((sum, l) => sum + l.qty * l.price, 0);
      const avgCost = qty > 0 ? Number((remainingCost / rawQty).toFixed(2)) : null;

      // 2. Find Price for this month
      // Look for a price in historicalPrices that matches Year-Month
      const monthKey = `${currentIter.getFullYear()}-${currentIter.getMonth()}`;
      const priceMatch = historicalPrices.find(hp => {
        const d = new Date(hp.date);
        return `${d.getFullYear()}-${d.getMonth()}` === monthKey;
      });

      // If no exact price found, take the last known price or 0 (Could be improved)
      let price = priceMatch ? priceMatch.price : 0;

      // Fallback: if no price history loaded, maybe use transaction price if a transaction happened that month?
      if (price === 0) {
        const transThatMonth = stockBuys.find(t => {
          const d = new Date(t.date);
          return `${d.getFullYear()}-${d.getMonth()}` === monthKey;
        });
        if (transThatMonth) price = transThatMonth.price;
      }

      // Add to result if we have quantity OR price data (don't show empty future months if no data)
      // Showing row even if quantity is 0, provided we have price history (to show price chart)
      result.push({
        date: snapshotDateStr,
        displayDate: snapshotDate.toLocaleDateString('tr-TR'),
        price: price,
        avgCost: avgCost,
        quantity: qty,
        value: qty * price
      });

      // Increment Month
      currentIter.setMonth(currentIter.getMonth() + 1);
    }

    return result;
  }, [transactions, sellHistory, historicalPrices, stockCode]);

  return (
    <div className="bg-white min-h-screen animate-fade-in relative">
      <HistoricalDataModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        stockCode={stockCode}
        onDataParsed={handlePriceImport}
      />

      {/* Header */}
      <div className="sticky top-0 bg-white z-10 border-b border-slate-200 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 hover:bg-slate-100 rounded-full text-slate-500 transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              {stockCode} <span className="text-lg font-normal text-slate-400">Detay Analiz</span>
            </h1>
            <p className="text-xs text-slate-500">
              İlk işlem tarihi: {timelineData.length > 0 ? timelineData[0].displayDate : '-'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleFetchHistoryFromYahoo}
            disabled={isFetchingHistory}
            title={`İlk alış tarihi (${firstBuyDate.slice(0, 7)}) itibarıyla aylık kapanışları Yahoo'dan çeker`}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isFetchingHistory ? 'animate-spin' : ''}`} />
            <span>{isFetchingHistory ? 'Çekiliyor...' : `Yahoo'dan Tarihçe (${firstBuyDate.slice(0, 7)}→)`}</span>
          </button>
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            <Upload className="w-4 h-4" />
            Geçmiş Veri Yükle
          </button>
        </div>
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {historyStatus && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
            <span>{historyStatus}</span>
            <button onClick={() => setHistoryStatus(null)} className="font-bold ml-4">✕</button>
          </div>
        )}

        {/* CHART SECTION */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <TrendingUp className="text-emerald-600 w-5 h-5" /> Fiyat ve Ortalama Maliyet Gelişimi
            </h3>
            {splits.length > 0 && (
              <span className="text-xs px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 font-medium">
                {splits.length} Bölünme (D) İşaretlendi
              </span>
            )}
          </div>

          <div className="h-[400px] w-full relative">
            {hoveredSplit && (
              <div
                className="pointer-events-none absolute z-30 w-64 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-purple-200 dark:border-purple-700/60 shadow-xl px-3.5 py-2.5 text-xs space-y-1.5"
                style={{
                  left: `clamp(12px, ${Math.round(hoveredSplit.x)}px, calc(100% - 270px))`,
                  top: `${Math.max(8, Math.round(hoveredSplit.y) + 6)}px`,
                }}
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-1">
                  <span className="font-bold text-purple-700 dark:text-purple-300">
                    Bölünme ({new Date(hoveredSplit.split.date).toLocaleDateString('tr-TR')})
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${hoveredSplit.isRecorded ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {hoveredSplit.isRecorded ? 'İşli' : 'Onay Bekliyor'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Oran:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {hoveredSplit.split.splitRatio} ({hoveredSplit.split.percent >= 0 ? `+${hoveredSplit.split.percent}%` : `${hoveredSplit.split.percent}%`})
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Ham → Teorik Fiyat:</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {hoveredSplit.prevPrice != null ? `₺${hoveredSplit.prevPrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                    {' → '}
                    {hoveredSplit.newPrice != null ? `₺${hoveredSplit.newPrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Önceki → Sonraki Adet:</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {hoveredSplit.heldBefore.toLocaleString('tr-TR')} → {hoveredSplit.heldAfter.toLocaleString('tr-TR')}
                  </span>
                </div>
              </div>
            )}
            {timelineData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={timelineData} margin={{ top: 34, right: 20, bottom: 20, left: 20 }}>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="displayDate"
                    tick={{ fontSize: 12 }}
                    angle={-45}
                    textAnchor="end"
                    height={60}
                  />

                  {/* Left Axis: Price */}
                  <YAxis
                    yAxisId="left"
                    orientation="left"
                    stroke="#2563eb"
                    tickFormatter={(val) => `₺${val}`}
                    label={{ value: 'Fiyat (TL)', angle: -90, position: 'insideLeft', fill: '#2563eb' }}
                  />

                  {/* Right Axis: Quantity */}
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#10b981"
                    label={{ value: 'Adet (Lot)', angle: 90, position: 'insideRight', fill: '#10b981' }}
                  />

                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      return (
                        <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 shadow-xl px-3.5 py-2.5 text-xs space-y-1.5">
                          <div className="font-bold text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-700 pb-1">
                            {label}
                          </div>
                          {payload.map((entry: any) => {
                            const isMoney = entry.name === 'Fiyat' || entry.name === 'Ort. Maliyet';
                            const formatted =
                              entry.value == null
                                ? '-'
                                : isMoney
                                ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(entry.value)
                                : Number(entry.value).toLocaleString('tr-TR');
                            return (
                              <div key={entry.dataKey} className="flex items-center justify-between gap-4">
                                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                                  {entry.name}:
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white">{formatted}</span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    }}
                  />
                  <Legend />

                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="quantity"
                    name="Adet"
                    stroke="#10b981"
                    strokeWidth={1.75}
                    strokeDasharray="2 4"
                    strokeOpacity={0.8}
                    dot={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="price"
                    name="Fiyat"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="avgCost"
                    name="Ort. Maliyet"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={false}
                    connectNulls={false}
                  />
                  {splits.map((sp) => {
                    const matchedIdx = timelineData.findIndex(row => row.date.slice(0, 7) === sp.date.slice(0, 7));
                    if (matchedIdx < 0) return null;
                    const matched = timelineData[matchedIdx];
                    const prevRow = matchedIdx > 0 ? timelineData[matchedIdx - 1] : null;
                    const spTime = new Date(sp.date).getTime();
                    const stockBuysForSp = transactions.filter(t => t.stockCode === stockCode);
                    const stockSellsForSp = sellHistory.filter(t => t.stockCode === stockCode);
                    const isRecorded = stockBuysForSp.some(t => {
                      const diffDays = Math.abs(new Date(t.date).getTime() - spTime) / (1000 * 60 * 60 * 24);
                      return diffDays <= 15 && (t.price === 0 || t.id.startsWith('SPLIT-'));
                    });
                    const heldBefore = Math.max(
                      0,
                      stockBuysForSp
                        .filter(t => new Date(t.date).getTime() < spTime && !(t.price === 0 && Math.abs(new Date(t.date).getTime() - spTime) <= 15 * 86400000))
                        .reduce((s, t) => s + t.originalQuantity, 0) -
                      stockSellsForSp
                        .filter(t => new Date(t.date).getTime() < spTime)
                        .reduce((s, t) => s + t.quantity, 0)
                    );
                    const bonusLots = Math.max(0, Math.round(heldBefore * (sp.ratio - 1) * 10000) / 10000);
                    const heldAfter = Math.round((heldBefore + bonusLots) * 10000) / 10000;
                    const laterSplitsFactor = splits
                      .filter(s => s.date > sp.date)
                      .reduce((acc, s) => acc * s.ratio, 1);
                    const adjMarketPrice = matched.price > 0 ? matched.price : (prevRow && prevRow.price > 0 ? prevRow.price : 0);
                    const newPrice = adjMarketPrice > 0 ? adjMarketPrice * laterSplitsFactor : null;
                    const prevPrice = newPrice != null ? newPrice * sp.ratio : null;
                    const badgeLabel = sp.splitRatio.length <= 7
                      ? sp.splitRatio
                      : `%${Math.round(sp.percent)}`;
                    const badgeWidth = Math.max(42, badgeLabel.length * 7 + 16);
                    return (
                      <ReferenceLine
                        key={`split-${sp.date}`}
                        yAxisId="left"
                        x={matched.displayDate}
                        stroke="#9333ea"
                        strokeDasharray="4 3"
                        strokeWidth={1.5}
                        label={(props: any) => {
                          const vb = props?.viewBox;
                          if (!vb) return <g />;
                          const cx = vb.x;
                          const topY = vb.y;
                          const bottomY = vb.y + vb.height;
                          return (
                            <g>
                              {/* Top Ratio Badge (Tooltip only on badge hover) */}
                              <g
                                style={{ cursor: 'pointer' }}
                                onMouseEnter={() =>
                                  setHoveredSplit({
                                    split: sp,
                                    isRecorded,
                                    heldBefore,
                                    heldAfter,
                                    prevPrice,
                                    newPrice,
                                    x: cx,
                                    y: topY,
                                  })
                                }
                                onMouseLeave={() => setHoveredSplit(null)}
                              >
                                <rect x={cx - badgeWidth / 2} y={topY - 24} width={badgeWidth} height={18} rx={9} fill="#7e22ce" />
                                <text x={cx} y={topY - 12} textAnchor="middle" fill="#ffffff" fontSize={10} fontWeight="bold">
                                  {badgeLabel}
                                </text>
                              </g>
                              {/* Bottom X-axis Circle with D */}
                              <g>
                                <circle cx={cx} cy={bottomY} r={9} fill="#7e22ce" stroke="#ffffff" strokeWidth={1.5} />
                                <text x={cx} y={bottomY + 3.5} textAnchor="middle" fill="#ffffff" fontSize={10} fontWeight="bold">
                                  D
                                </text>
                              </g>
                            </g>
                          );
                        }}
                      />
                    );
                  })}
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Calendar className="w-10 h-10 mb-2 opacity-50" />
                <p>Veri görüntülenemiyor. Lütfen sağ üstten geçmiş fiyat verisi yükleyin.</p>
              </div>
            )}
          </div>
        </div>

        {/* STAGE 3: MANUAL SPLIT APPROVAL SECTION */}
        {(() => {
          const stockBuysAll = transactions.filter(t => t.stockCode === stockCode);
          const stockSellsAll = sellHistory.filter(t => t.stockCode === stockCode);
          const stockName = stockBuysAll[0]?.stockName || stockCode;
          const pending = splits.filter(sp => {
            if (dismissedSplits.includes(sp.date)) return false;
            const spTime = new Date(sp.date).getTime();
            const alreadyRecorded = stockBuysAll.some(t => {
              const diffDays = Math.abs(new Date(t.date).getTime() - spTime) / (1000 * 60 * 60 * 24);
              return diffDays <= 15 && (t.price === 0 || t.id.startsWith('SPLIT-'));
            });
            return !alreadyRecorded;
          });
          if (pending.length === 0 || !onAddTransaction) return null;

          return (
            <div className="bg-purple-50 border border-purple-200 rounded-2xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-purple-900">
                  Yahoo Bölünme Tespit Edildi — Portföy Onayı ({pending.length})
                </h4>
                <span className="text-xs text-purple-700">Çift kayıt olmaması için her bölünme onayınızla işlenir</span>
              </div>
              {pending.map(sp => {
                const spTime = new Date(sp.date).getTime();
                const heldBefore = Math.max(
                  0,
                  stockBuysAll
                    .filter(t => new Date(t.date).getTime() < spTime)
                    .reduce((s, t) => s + t.originalQuantity, 0) -
                  stockSellsAll
                    .filter(t => new Date(t.date).getTime() < spTime)
                    .reduce((s, t) => s + t.quantity, 0)
                );
                const bonusLots = Math.max(0, Math.round(heldBefore * (sp.ratio - 1) * 10000) / 10000);
                const paidUnit = paidPrices[sp.date] ?? '1';
                return (
                  <div key={sp.date} className="bg-white rounded-xl p-4 border border-purple-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs text-slate-700 space-y-0.5">
                      <div className="font-bold text-slate-900 text-sm">
                        {new Date(sp.date).toLocaleDateString('tr-TR')} — Oran: {sp.splitRatio} ({sp.percent >= 0 ? `+${sp.percent}%` : `${sp.percent}%`})
                      </div>
                      <div>
                        Bölünme öncesi lot: <span className="font-semibold">{heldBefore.toLocaleString('tr-TR')}</span> | Eklenecek lot:{' '}
                        <span className="font-bold text-purple-700">+{bonusLots.toLocaleString('tr-TR')}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {bonusLots > 0 && (
                        <>
                          <button
                            onClick={() =>
                              onAddTransaction({
                                id: `SPLIT-${stockCode}-${sp.date}`,
                                stockCode,
                                stockName,
                                originalQuantity: bonusLots,
                                quantity: bonusLots,
                                price: 0,
                                date: sp.date,
                                totalValue: 0,
                                buyType: 'bedelsiz',
                              })
                            }
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Bedelsiz Ekle (0 TL)
                          </button>
                          <div className="flex items-center gap-1 bg-slate-100 rounded-lg px-2 py-1">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={paidUnit}
                              onChange={e => setPaidPrices(prev => ({ ...prev, [sp.date]: e.target.value }))}
                              className="w-14 text-xs bg-white border border-slate-300 rounded px-1.5 py-0.5 text-slate-800"
                              title="Bedelli birim fiyatı (TL)"
                            />
                            <button
                              onClick={() => {
                                const unitP = Math.max(0, parseFloat(paidUnit) || 0);
                                onAddTransaction({
                                  id: `SPLIT-${stockCode}-${sp.date}`,
                                  stockCode,
                                  stockName,
                                  originalQuantity: bonusLots,
                                  quantity: bonusLots,
                                  price: unitP,
                                  date: sp.date,
                                  totalValue: bonusLots * unitP,
                                  buyType: 'bedelli',
                                });
                              }}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-semibold"
                            >
                              Bedelli Ekle
                            </button>
                          </div>
                        </>
                      )}
                      <button
                        onClick={() => {
                          const next = [...dismissedSplits, sp.date];
                          setDismissedSplits(next);
                          localStorage.setItem(`dismissed_splits_${stockCode}`, JSON.stringify(next));
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-medium"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Yoksay
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* TABLE SECTION */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex justify-between items-center">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Calendar className="text-blue-600 w-5 h-5" /> Aylık Gelişim Tablosu
            </h3>
            <div className="text-sm text-slate-500">
              {timelineData.length} Kayıt
            </div>
          </div>

          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase text-xs sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-4">Tarih (Ayın 1'i)</th>
                  <th className="px-6 py-4 text-right">Hisse Fiyatı</th>
                  <th className="px-6 py-4 text-right">Ort. Maliyet</th>
                  <th className="px-6 py-4 text-right">Adet (Lot)</th>
                  <th className="px-6 py-4 text-right">Toplam Değer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timelineData.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">Kayıt bulunamadı.</td>
                  </tr>
                ) : (
                  timelineData.map((row, idx) => {
                    const monthSplit = splits.find(sp => sp.date.slice(0, 7) === row.date.slice(0, 7));
                    return (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 font-medium text-slate-700">
                        <div className="flex items-center gap-2">
                          <span>{row.displayDate}</span>
                          {monthSplit && (
                            <span
                              title={`Bölünme (${new Date(monthSplit.date).toLocaleDateString('tr-TR')}): ${monthSplit.splitRatio}`}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800"
                            >
                              D {monthSplit.splitRatio}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right text-slate-600">
                        {row.price > 0
                          ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(row.price)
                          : <span className="text-red-300 text-xs italic">Veri Yok</span>
                        }
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-amber-600">
                        {row.avgCost != null && row.avgCost > 0
                          ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(row.avgCost)
                          : <span className="text-slate-300 text-xs">-</span>
                        }
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-emerald-600">{row.quantity.toLocaleString('tr-TR')}</td>
                      <td className="px-6 py-4 text-right font-bold text-slate-800">
                        {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(row.value)}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
};

export default StockDetailView;

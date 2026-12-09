import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Plus, RefreshCw, Trash2, TrendingUp, ShoppingCart, LineChart as LineChartIcon, Target, X } from 'lucide-react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { Stock, Transaction, WatchlistItem } from '../types';

interface WatchlistPageProps {
  items: WatchlistItem[];
  allStocks: Stock[];
  transactions: Transaction[];
  marketPrices: Record<string, number>;
  onAdd: (item: WatchlistItem) => void;
  onUpdate: (code: string, patch: Partial<WatchlistItem>) => void;
  onRemove: (code: string) => void;
  onBulkPriceChange: (prices: Record<string, number>) => void;
  onBuyFromWatchlist: (stockCode: string, price?: number) => void;
}

type PeriodKey = '1A' | '3A' | '6A' | 'YTD' | '1Y' | '3Y' | '5Y';
type FreqKey = 'daily' | '4d' | 'weekly' | '10d' | 'monthly';

interface DailyPoint {
  date: string;
  price: number;
}

interface BenchmarkPoint {
  date: string;
  usdTry: number;
  gramGoldTry: number;
  bist100?: number;
}

const WatchlistPage: React.FC<WatchlistPageProps> = ({
  items,
  allStocks,
  transactions,
  marketPrices,
  onAdd,
  onUpdate,
  onRemove,
  onBulkPriceChange,
  onBuyFromWatchlist,
}) => {
  const [searchCode, setSearchCode] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  const [liveQuotes, setLiveQuotes] = useState<Record<string, { price: number; prevClose: number }>>({});
  const [isFetchingQuotes, setIsFetchingQuotes] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [rawSeries, setRawSeries] = useState<DailyPoint[]>([]);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [chartMeta, setChartMeta] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodKey>('3A');
  const [freq, setFreq] = useState<FreqKey>('daily');
  const [benchmarks, setBenchmarks] = useState<BenchmarkPoint[]>([]);
  const [showStock, setShowStock] = useState(true);
  const [compareUsd, setCompareUsd] = useState(false);
  const [compareGold, setCompareGold] = useState(false);
  const [compareBist, setCompareBist] = useState(false);
  const [compareInflation, setCompareInflation] = useState(false);
  const [annualInflation, setAnnualInflation] = useState<number>(() => {
    const saved = Number(localStorage.getItem('watchlist_annual_inflation'));
    return Number.isFinite(saved) && saved >= 0 ? saved : 35;
  });
  const [inflationRates, setInflationRates] = useState<Record<string, number>>({});
  const [showInflationEditor, setShowInflationEditor] = useState(false);
  const [infMonthInput, setInfMonthInput] = useState(() => new Date().toISOString().slice(0, 7));
  const [infRateInput, setInfRateInput] = useState('');

  const portfolioMap = useMemo(() => {
    const map: Record<string, { qty: number; avgCost: number }> = {};
    const grouped: Record<string, { qty: number; cost: number }> = {};
    transactions.forEach((t) => {
      if (t.quantity <= 0) return;
      if (!grouped[t.stockCode]) grouped[t.stockCode] = { qty: 0, cost: 0 };
      grouped[t.stockCode].qty += t.quantity;
      grouped[t.stockCode].cost += t.quantity * t.price;
    });
    Object.entries(grouped).forEach(([code, v]) => {
      map[code] = { qty: v.qty, avgCost: v.qty > 0 ? v.cost / v.qty : 0 };
    });
    return map;
  }, [transactions]);

  const suggestions = useMemo(() => {
    const q = searchCode.trim().toUpperCase();
    if (!q) return [];
    return allStocks
      .filter((s) => s.code.includes(q) || s.name.toUpperCase().includes(q))
      .slice(0, 8);
  }, [searchCode, allStocks]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = searchCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) return;
    if (items.some((i) => i.code === cleanCode)) {
      setStatusMsg(`${cleanCode} zaten takip listenizde bulunuyor.`);
      return;
    }
    const found = allStocks.find((s) => s.code === cleanCode);
    const parsedTarget = parseFloat(targetInput);
    onAdd({
      code: cleanCode,
      name: found?.name || cleanCode,
      targetPrice: Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : undefined,
      note: noteInput.trim() || undefined,
      addedAt: new Date().toISOString().slice(0, 10),
    });
    setSearchCode('');
    setTargetInput('');
    setNoteInput('');
    setStatusMsg(`${cleanCode} takip listesine eklendi.`);
  };

  const handleRefreshQuotes = async () => {
    if (items.length === 0) return;
    setIsFetchingQuotes(true);
    setStatusMsg(null);
    try {
      const symbols = items.map((i) => i.code).join(',');
      const res = await fetch(`/api/bist-prices?symbols=${encodeURIComponent(symbols)}`);
      const json = await res.json();
      if (!json.ok) {
        setStatusMsg('Fiyatlar çekilemedi: ' + (json.error || 'Hata'));
        return;
      }
      const nextQuotes: Record<string, { price: number; prevClose: number }> = { ...liveQuotes };
      const bulkPrices: Record<string, number> = {};
      let count = 0;
      Object.entries(json.prices || {}).forEach(([sym, info]: [string, any]) => {
        if (info && typeof info.price === 'number' && info.price > 0) {
          nextQuotes[sym] = { price: info.price, prevClose: info.prevClose || info.price };
          bulkPrices[sym] = info.price;
          count++;
        }
      });
      setLiveQuotes(nextQuotes);
      if (Object.keys(bulkPrices).length > 0) onBulkPriceChange(bulkPrices);
      setStatusMsg(`${count} takip hissesinin güncel fiyatı yenilendi.`);
    } catch {
      setStatusMsg('Canlı fiyat servisine bağlanılamadı.');
    } finally {
      setIsFetchingQuotes(false);
    }
  };

  const loadBenchmarks = async (forceRefresh = false) => {
    try {
      const res = await fetch(`/api/watchlist-benchmarks${forceRefresh ? '?refresh=1' : ''}`);
      if (res.ok) {
        const json = await res.json();
        if (json.ok && Array.isArray(json.data)) {
          setBenchmarks(json.data);
        }
      }
    } catch { }
  };

  useEffect(() => {
    if ((compareUsd || compareGold || compareBist) && benchmarks.length === 0) {
      loadBenchmarks(false);
    }
  }, [compareUsd, compareGold, compareBist, benchmarks.length]);

  useEffect(() => {
    localStorage.setItem('watchlist_annual_inflation', String(annualInflation));
  }, [annualInflation]);

  useEffect(() => {
    const loadInflation = async () => {
      try {
        const res = await fetch('/api/inflation');
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.rates && typeof json.rates === 'object') {
            setInflationRates(json.rates);
          }
        }
      } catch { }
    };
    loadInflation();
  }, []);

  const saveInflationRates = async (nextRates: Record<string, number>) => {
    setInflationRates(nextRates);
    try {
      await fetch('/api/inflation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rates: nextRates }),
      });
    } catch { }
  };

  const loadWatchlistChart = async (sym: string, forceRefresh = false) => {
    setSelectedSymbol(sym);
    setIsLoadingChart(true);
    setChartMeta(null);
    try {
      if (forceRefresh && (compareUsd || compareGold || compareBist)) {
        loadBenchmarks(true);
      }
      const url = `/api/watchlist-history?symbol=${encodeURIComponent(sym)}${forceRefresh ? '&refresh=1' : ''}`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.ok && Array.isArray(json.data)) {
        setRawSeries(json.data);
        if (json.cached) {
          setChartMeta(`Yerel önbellekten yüklendi (${json.data.length} işlem günü — sıfır internet maliyeti).`);
        } else if (json.incremental) {
          setChartMeta(`Artımlı güncelleme: +${json.added || 0} yeni gün eklendi (toplam ${json.data.length} gün).`);
        } else {
          setChartMeta(`Son 1 yıllık veri Yahoo'dan indirildi ve data/watchlist_history/${sym}.json içine kaydedildi (${json.data.length} gün).`);
        }
      } else {
        setRawSeries([]);
        setChartMeta(json.error || 'Tarihçe verisi alınamadı.');
      }
    } catch {
      setRawSeries([]);
      setChartMeta('Tarihçe servisine bağlanılamadı.');
    } finally {
      setIsLoadingChart(false);
    }
  };

  useEffect(() => {
    if (selectedSymbol && !items.some((i) => i.code === selectedSymbol)) {
      setSelectedSymbol(null);
      setRawSeries([]);
    }
  }, [items, selectedSymbol]);

  const chartData = useMemo(() => {
    if (rawSeries.length === 0) return [];
    const latestStr = rawSeries[rawSeries.length - 1].date;
    const latestDt = new Date(latestStr);
    let ranged: DailyPoint[];
    if (period === 'YTD') {
      const ytdStart = `${latestDt.getFullYear()}-01-01`;
      ranged = rawSeries.filter((pt) => pt.date >= ytdStart);
    } else {
      const daysMap: Record<Exclude<PeriodKey, 'YTD'>, number> = {
        '1A': 30,
        '3A': 90,
        '6A': 180,
        '1Y': 366,
        '3Y': 365 * 3 + 1,
        '5Y': 365 * 5 + 2,
      };
      const cutoff = new Date(latestDt.getTime() - daysMap[period] * 86400000);
      ranged = rawSeries.filter((pt) => new Date(pt.date) >= cutoff);
    }

    let sampled: DailyPoint[] = ranged;
    if (freq === '4d') {
      sampled = ranged.filter((_, idx) => idx % 4 === 0 || idx === ranged.length - 1);
    } else if (freq === 'weekly') {
      const byWeek = new Map<string, DailyPoint>();
      ranged.forEach((pt) => {
        const d = new Date(pt.date);
        const yearStart = new Date(d.getFullYear(), 0, 1);
        const weekNum = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + yearStart.getDay() + 1) / 7);
        byWeek.set(`${d.getFullYear()}-W${weekNum}`, pt);
      });
      sampled = Array.from(byWeek.values());
    } else if (freq === '10d') {
      sampled = ranged.filter((_, idx) => idx % 7 === 0 || idx === ranged.length - 1);
    } else if (freq === 'monthly') {
      const byMonth = new Map<string, DailyPoint>();
      ranged.forEach((pt) => byMonth.set(pt.date.slice(0, 7), pt));
      sampled = Array.from(byMonth.values());
    }

    const firstPrice = sampled[0]?.price || 0;

    const findBenchmarkAt = (dateStr: string): BenchmarkPoint | null => {
      if (benchmarks.length === 0) return null;
      let match: BenchmarkPoint | null = null;
      for (let i = 0; i < benchmarks.length; i++) {
        if (benchmarks[i].date <= dateStr) match = benchmarks[i];
        else break;
      }
      return match || benchmarks[0];
    };

    const firstBench = sampled[0] ? findBenchmarkAt(sampled[0].date) : null;
    const hasTuikData = Object.keys(inflationRates).length > 0;
    let cumInfFactor = 1;
    let cursorDt = sampled[0] ? new Date(sampled[0].date) : new Date();

    return sampled.map((pt, idx) => {
      const bench = findBenchmarkAt(pt.date);
      const stockPct = firstPrice > 0 ? Number((((pt.price - firstPrice) / firstPrice) * 100).toFixed(2)) : 0;
      const usdPct =
        firstBench && bench && firstBench.usdTry > 0
          ? Number((((bench.usdTry - firstBench.usdTry) / firstBench.usdTry) * 100).toFixed(2))
          : null;
      const goldPct =
        firstBench && bench && firstBench.gramGoldTry > 0
          ? Number((((bench.gramGoldTry - firstBench.gramGoldTry) / firstBench.gramGoldTry) * 100).toFixed(2))
          : null;
      const bistPct =
        firstBench && bench && firstBench.bist100 && bench.bist100 && firstBench.bist100 > 0
          ? Number((((bench.bist100 - firstBench.bist100) / firstBench.bist100) * 100).toFixed(2))
          : null;

      if (idx > 0) {
        const targetDt = new Date(pt.date);
        while (cursorDt < targetDt) {
          const ym = cursorDt.toISOString().slice(0, 7);
          const mRate = inflationRates[ym];
          if (hasTuikData && typeof mRate === 'number') {
            const daysInMonth = new Date(cursorDt.getFullYear(), cursorDt.getMonth() + 1, 0).getDate();
            cumInfFactor *= Math.pow(1 + mRate / 100, 1 / daysInMonth);
          } else {
            cumInfFactor *= Math.pow(1 + annualInflation / 100, 1 / 365);
          }
          cursorDt = new Date(cursorDt.getTime() + 86400000);
        }
      }
      const inflationPct = Number(((cumInfFactor - 1) * 100).toFixed(2));

      return {
        ...pt,
        displayDate: new Date(pt.date).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
        stockPct,
        usdPct,
        goldPct,
        bistPct,
        inflationPct,
      };
    });
  }, [rawSeries, period, freq, benchmarks, annualInflation, inflationRates]);

  const isCompareMode = compareUsd || compareGold || compareBist || compareInflation;

  const chartStats = useMemo(() => {
    if (chartData.length === 0) return null;
    const prices = chartData.map((d) => d.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const first = prices[0];
    const last = prices[prices.length - 1];
    const changePct = first > 0 ? ((last - first) / first) * 100 : 0;
    return { min, max, first, last, changePct };
  }, [chartData]);

  const selectedItem = items.find((i) => i.code === selectedSymbol) || null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Add Form */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Eye className="w-5 h-5 text-indigo-600" /> Hisse Takip Listem (Watchlist)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Portföy dışı takip ettiğiniz hisseler için anlık fiyat, hedef alım alarmı ve yerel önbellekli 1Y grafik analizi.
            </p>
          </div>
          <button
            onClick={handleRefreshQuotes}
            disabled={isFetchingQuotes || items.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isFetchingQuotes ? 'animate-spin' : ''}`} />
            <span>{isFetchingQuotes ? 'Yenileniyor...' : 'Fiyatları Yenile'}</span>
          </button>
        </div>

        <form onSubmit={handleAddSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-100">
          <div className="md:col-span-4 relative">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hisse Kodu / Ara</label>
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="Örn: KCHOL, FROTO, BIMAS..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none uppercase"
            />
            {suggestions.length > 0 && !allStocks.some((s) => s.code === searchCode.trim().toUpperCase()) && (
              <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {suggestions.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setSearchCode(s.code)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 flex justify-between"
                  >
                    <span className="font-bold text-slate-800">{s.code}</span>
                    <span className="text-slate-500 truncate ml-2">{s.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hedef Alım (₺)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="Opsiyonel"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Not</label>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Örn: Destek seviyesi, bilanço takibi..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" /> Takibe Ekle
            </button>
          </div>
        </form>

        {statusMsg && (
          <div className="px-3.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-medium flex items-center justify-between">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="font-bold ml-3">✕</button>
          </div>
        )}
      </div>

      {/* Watchlist Chart Panel (when a stock is selected) */}
      {selectedSymbol && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-600" />
                {selectedSymbol} — Takip Grafiği
              </h3>
              {chartMeta && <p className="text-xs text-slate-500 mt-0.5">{chartMeta}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => loadWatchlistChart(selectedSymbol, true)}
                disabled={isLoadingChart}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingChart ? 'animate-spin' : ''}`} />
                Eksik Günleri Güncelle
              </button>
              <button
                onClick={() => setSelectedSymbol(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                title="Grafiği Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Row 1: Period & Frequency (Always on one row) */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg flex-wrap">
                {[
                  { id: '1A', label: '1A' },
                  { id: '3A', label: '3A' },
                  { id: '6A', label: '6A' },
                  { id: 'YTD', label: 'Yılbaşı' },
                  { id: '1Y', label: '1Y' },
                  { id: '3Y', label: '3Y' },
                  { id: '5Y', label: '5Y' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      const nextP = p.id as PeriodKey;
                      setPeriod(nextP);
                      if ((nextP === '3Y' || nextP === '5Y') && selectedSymbol && rawSeries.length > 0 && rawSeries.length < 400) {
                        loadWatchlistChart(selectedSymbol, false);
                      }
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      period === p.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg flex-wrap">
                {[
                  { id: 'daily', label: 'Günlük' },
                  { id: '4d', label: '4 Günlük' },
                  { id: 'weekly', label: 'Haftalık' },
                  { id: '10d', label: '10 Günlük' },
                  { id: 'monthly', label: 'Aylık' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFreq(f.id as FreqKey)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                      freq === f.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Row 2: Left-aligned Comparison Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Kıyasla (%):</span>
              <button
                type="button"
                onClick={() => setShowStock((v) => !v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  showStock
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 text-slate-400 border-slate-200 line-through hover:bg-slate-100'
                }`}
                title="Hisse çizgisini göster/gizle"
              >
                {selectedSymbol}
              </button>
              <button
                type="button"
                onClick={() => setCompareUsd((v) => !v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  compareUsd
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                USD
              </button>
              <button
                type="button"
                onClick={() => setCompareGold((v) => !v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  compareGold
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Altın (AU)
              </button>
              <button
                type="button"
                onClick={() => setCompareBist((v) => !v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  compareBist
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                BIST100
              </button>
              <button
                type="button"
                onClick={() => setCompareInflation((v) => !v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  compareInflation
                    ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Enflasyon (ENF)
              </button>
              {compareInflation && (
                <button
                  type="button"
                  onClick={() => setShowInflationEditor((v) => !v)}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  TÜİK Aylık Veri ({Object.keys(inflationRates).length} ay)
                </button>
              )}
            </div>

            {compareInflation && showInflationEditor && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    TÜİK Aylık Enflasyon Verileri (<code className="text-[11px]">data/inflation.json</code>)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Eksik aylar için yıllık varsayılan %</span>
                    <input
                      type="number"
                      min="0"
                      max="300"
                      step="1"
                      value={annualInflation}
                      onChange={(e) => setAnnualInflation(Math.max(0, Number(e.target.value) || 0))}
                      className="w-14 font-bold bg-white border border-slate-300 rounded px-1.5 py-0.5 text-center text-slate-800"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="month"
                    value={infMonthInput}
                    onChange={(e) => setInfMonthInput(e.target.value)}
                    className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Aylık TÜFE % (örn: 2.85)"
                    value={infRateInput}
                    onChange={(e) => setInfRateInput(e.target.value)}
                    className="w-44 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = parseFloat(infRateInput);
                      if (!infMonthInput || !Number.isFinite(val)) return;
                      const next = { ...inflationRates, [infMonthInput]: val };
                      saveInflationRates(next);
                      setInfRateInput('');
                    }}
                    className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg"
                  >
                    Kaydet
                  </button>
                </div>
                {Object.keys(inflationRates).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(inflationRates)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([ym, rate]) => (
                        <span
                          key={ym}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-medium"
                        >
                          <span>{ym}: <strong>%{rate}</strong></span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...inflationRates };
                              delete next[ym];
                              saveInflationRates(next);
                            }}
                            className="text-red-500 hover:text-red-700 font-bold"
                            title="Sil"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {chartStats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <span className="text-slate-500 block">Dönem En Düşük</span>
                <span className="font-bold text-slate-800 text-sm">₺{chartStats.min.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <span className="text-slate-500 block">Dönem En Yüksek</span>
                <span className="font-bold text-slate-800 text-sm">₺{chartStats.max.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <span className="text-slate-500 block">Dönem Değişim</span>
                <span className={`font-bold text-sm ${chartStats.changePct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {chartStats.changePct >= 0 ? '+' : ''}{chartStats.changePct.toFixed(2)}%
                </span>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <span className="text-slate-500 block">Hedef Alım</span>
                <span className="font-bold text-indigo-600 text-sm">
                  {selectedItem?.targetPrice ? `₺${selectedItem.targetPrice.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}` : 'Belirlenmedi'}
                </span>
              </div>
            </div>
          )}

          <div className="h-[320px] w-full">
            {isLoadingChart ? (
              <div className="flex items-center justify-center h-full text-sm text-slate-400">Grafik verisi yükleniyor...</div>
            ) : !showStock && !isCompareMode ? (
              <div className="flex items-center justify-center h-full text-sm text-slate-400">
                Görüntülemek için yukarıdan en az bir seri ({selectedSymbol}, USD, Altın, BIST100 veya Enflasyon) seçin.
              </div>
            ) : chartData.length > 0 && isCompareMode ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tickFormatter={(v) => `${v > 0 ? '+' : ''}${Number(v).toFixed(0)}%`} tick={{ fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      return (
                        <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 shadow-xl px-3.5 py-2.5 text-xs space-y-1.5">
                          <div className="font-bold text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-700 pb-1">
                            {label} (Dönem Başı = %0)
                          </div>
                          {payload.map((entry: any) => (
                            <div key={entry.dataKey} className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                                {entry.name}:
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {entry.value != null ? `${Number(entry.value) >= 0 ? '+' : ''}${Number(entry.value).toFixed(2)}%` : '-'}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    }}
                  />
                  <Legend />
                  {showStock && (
                    <Line type="monotone" dataKey="stockPct" name={selectedSymbol} stroke="#6366f1" strokeWidth={2.5} dot={false} />
                  )}
                  {compareUsd && (
                    <Line type="monotone" dataKey="usdPct" name="USD/TL" stroke="#10b981" strokeWidth={2} strokeDasharray="4 3" dot={false} connectNulls />
                  )}
                  {compareGold && (
                    <Line type="monotone" dataKey="goldPct" name="Gram Altın (AU)" stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 3" dot={false} connectNulls />
                  )}
                  {compareBist && (
                    <Line type="monotone" dataKey="bistPct" name="BIST100 (XU100)" stroke="#0284c7" strokeWidth={2} strokeDasharray="5 3" dot={false} connectNulls />
                  )}
                  {compareInflation && (
                    <Line
                      type="monotone"
                      dataKey="inflationPct"
                      name={Object.keys(inflationRates).length > 0 ? 'Enflasyon (TÜİK)' : `Enflasyon (%${annualInflation})`}
                      stroke="#f43f5e"
                      strokeWidth={2}
                      strokeDasharray="2 3"
                      dot={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            ) : chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <defs>
                    <linearGradient id="watchPriceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis domain={['auto', 'auto']} tickFormatter={(v) => `₺${v}`} tick={{ fontSize: 11 }} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const val = Number(payload[0].value);
                      return (
                        <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 shadow-xl px-3.5 py-2 text-xs space-y-1">
                          <div className="font-bold text-slate-800 dark:text-slate-100">{label}</div>
                          <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                            Kapanış: ₺{val.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area type="monotone" dataKey="price" stroke="#6366f1" strokeWidth={2.5} fill="url(#watchPriceGrad)" dot={false} />
                  {selectedItem?.targetPrice && selectedItem.targetPrice > 0 && (
                    <ReferenceLine
                      y={selectedItem.targetPrice}
                      stroke="#10b981"
                      strokeDasharray="5 4"
                      strokeWidth={2}
                      label={{ value: `Hedef ₺${selectedItem.targetPrice}`, position: 'insideTopRight', fill: '#10b981', fontSize: 11 }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-sm text-slate-400">Grafik verisi bulunamadı.</div>
            )}
          </div>
        </div>
      )}

      {/* Watchlist Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
              <tr>
                <th className="px-5 py-3.5">Hisse</th>
                <th className="px-5 py-3.5 text-right">Güncel Fiyat</th>
                <th className="px-5 py-3.5 text-right">Hedef Alım</th>
                <th className="px-5 py-3.5">Not</th>
                <th className="px-5 py-3.5 text-center">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-400">
                    Takip listeniz henüz boş. Yukarıdan hisse kodu yazarak ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const quote = liveQuotes[item.code];
                  const curPrice = quote?.price || marketPrices[item.code] || 0;
                  const prevClose = quote?.prevClose || curPrice;
                  const dailyPct = prevClose > 0 ? ((curPrice - prevClose) / prevClose) * 100 : 0;
                  const inPortfolio = portfolioMap[item.code];
                  const hitTarget = curPrice > 0 && item.targetPrice && item.targetPrice > 0 && curPrice <= item.targetPrice;
                  const diffToTargetPct = curPrice > 0 && item.targetPrice && item.targetPrice > 0
                    ? ((curPrice - item.targetPrice) / item.targetPrice) * 100
                    : null;

                  return (
                    <tr key={item.code} className={`hover:bg-slate-50 transition-colors ${hitTarget ? 'bg-emerald-50/40' : ''}`}>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <div>
                            <div className="font-bold text-slate-800">{item.code}</div>
                            <div className="text-xs text-slate-500">{item.name}</div>
                          </div>
                          {inPortfolio && (
                            <span
                              title={`Portföyde ${inPortfolio.qty.toLocaleString('tr-TR')} lot (Ort. ₺${inPortfolio.avgCost.toFixed(2)})`}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold"
                            >
                              PORTFÖYDE (₺{inPortfolio.avgCost.toFixed(2)})
                            </span>
                          )}
                          {hitTarget && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900 font-bold flex items-center gap-1">
                              <Target className="w-3 h-3" /> ALIM BÖLGESİNDE
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        {curPrice > 0 ? (
                          <div>
                            <div className="font-bold text-slate-800">
                              ₺{curPrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            {quote && (
                              <div className={`text-xs font-semibold ${dailyPct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {dailyPct >= 0 ? '▲ +' : '▼ '}{dailyPct.toFixed(2)}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Fiyat Yenile</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.targetPrice ?? ''}
                            placeholder="Hedef ₺"
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              onUpdate(item.code, { targetPrice: Number.isFinite(val) && val > 0 ? val : undefined });
                            }}
                            className="w-24 text-right text-xs font-semibold px-2 py-1 border border-slate-200 rounded bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                          />
                          {diffToTargetPct !== null && !hitTarget && (
                            <span className="text-[10px] text-slate-400">Hedefin +{diffToTargetPct.toFixed(1)}% üstünde</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <input
                          type="text"
                          value={item.note ?? ''}
                          placeholder="Not ekle..."
                          onChange={(e) => onUpdate(item.code, { note: e.target.value })}
                          className="w-full min-w-[140px] text-xs px-2.5 py-1 border border-slate-200 rounded bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                        />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => loadWatchlistChart(item.code, false)}
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg transition-colors"
                            title="1Y Yerel Önbellekli Grafik"
                          >
                            <LineChartIcon className="w-3.5 h-3.5" /> Grafik
                          </button>
                          <button
                            onClick={() => onBuyFromWatchlist(item.code, curPrice > 0 ? curPrice : undefined)}
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors"
                            title="Bu hisseyi portföye eklemek için alış formuna git"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" /> Al
                          </button>
                          <button
                            onClick={() => onRemove(item.code)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Takipten Çıkar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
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
  );
};

export default WatchlistPage;

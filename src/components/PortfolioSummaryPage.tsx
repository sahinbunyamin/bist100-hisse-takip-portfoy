
import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, PieChart as PieIcon, FileSpreadsheet, BarChart3, Search, Activity, RefreshCw } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { Transaction, SellTransaction, FxRates } from '../types';
import PasteImportModal from './PasteImportModal';
import StockDetailView from './StockDetailView';

interface PortfolioSummaryPageProps {
  transactions: Transaction[];
  sellHistory: SellTransaction[]; 
  marketPrices: Record<string, number>;
  fxRates?: FxRates;
  onFxChange?: (fx: FxRates) => void;
  onPriceChange: (stockCode: string, price: number) => void;
  onBulkPriceChange: (prices: Record<string, number>) => void;
  onAddTransaction?: (transaction: Transaction) => void;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6', '#f43f5e'];

const PortfolioSummaryPage: React.FC<PortfolioSummaryPageProps> = ({ transactions, sellHistory, marketPrices, fxRates = { usdTry: 35.0, gramGoldTry: 3000.0 }, onFxChange, onPriceChange, onBulkPriceChange, onAddTransaction }) => {
  const [isPriceImportOpen, setIsPriceImportOpen] = useState(false);
  const [selectedStock, setSelectedStock] = useState<string | null>(null);

  // Portfolio Index vs Benchmarks (3rd Chart)
  const [stockHistories, setStockHistories] = useState<Record<string, { date: string; price: number }[]>>({});
  const [missingHistories, setMissingHistories] = useState<string[]>([]);
  const [isSyncingHistories, setIsSyncingHistories] = useState(false);
  const [benchmarks, setBenchmarks] = useState<{ date: string; usdTry: number; gramGoldTry: number; bist100?: number }[]>([]);
  const [inflationRates, setInflationRates] = useState<Record<string, number>>({});
  const [perfPeriod, setPerfPeriod] = useState<'3A' | '6A' | 'YTD' | '1Y' | '3Y' | '5Y'>('1Y');
  const [showPortLine, setShowPortLine] = useState(true);
  const [showBistLine, setShowBistLine] = useState(true);
  const [showUsdLine, setShowUsdLine] = useState(true);
  const [showGoldLine, setShowGoldLine] = useState(true);
  const [showInfLine, setShowInfLine] = useState(false);

  const allPortfolioSymbols = useMemo(
    () => Array.from(new Set(transactions.map(t => t.stockCode))).filter(Boolean),
    [transactions]
  );

  useEffect(() => {
    if (allPortfolioSymbols.length === 0) return;
    const loadAll = async () => {
      try {
        const [hRes, bRes, iRes] = await Promise.all([
          fetch(`/api/portfolio-histories?symbols=${encodeURIComponent(allPortfolioSymbols.join(','))}`),
          fetch('/api/watchlist-benchmarks'),
          fetch('/api/inflation'),
        ]);
        if (hRes.ok) {
          const hJson = await hRes.json();
          if (hJson.ok) {
            setStockHistories(hJson.histories || {});
            setMissingHistories(hJson.missing || []);
          }
        }
        if (bRes.ok) {
          const bJson = await bRes.json();
          if (bJson.ok && Array.isArray(bJson.data)) setBenchmarks(bJson.data);
        }
        if (iRes.ok) {
          const iJson = await iRes.json();
          if (iJson.ok && iJson.rates) setInflationRates(iJson.rates);
        }
      } catch { }
    };
    loadAll();
  }, [allPortfolioSymbols]);

  const handleFetchMissingHistories = async () => {
    if (missingHistories.length === 0) return;
    setIsSyncingHistories(true);
    const updated = { ...stockHistories };
    const stillMissing: string[] = [];
    for (const sym of missingHistories) {
      try {
        const res = await fetch(`/api/watchlist-history?symbol=${encodeURIComponent(sym)}`);
        const json = await res.json();
        if (json.ok && Array.isArray(json.data) && json.data.length > 0) {
          updated[sym] = json.data;
        } else {
          stillMissing.push(sym);
        }
      } catch {
        stillMissing.push(sym);
      }
    }
    setStockHistories(updated);
    setMissingHistories(stillMissing);
    setIsSyncingHistories(false);
  };

  const perfChartData = useMemo(() => {
    if (benchmarks.length === 0 || allPortfolioSymbols.length === 0) return [];
    const latestStr = benchmarks[benchmarks.length - 1].date;
    const latestDt = new Date(latestStr);

    let ranged = benchmarks;
    if (perfPeriod === 'YTD') {
      const ytdStart = `${latestDt.getFullYear()}-01-01`;
      ranged = benchmarks.filter(b => b.date >= ytdStart);
    } else {
      const daysMap: Record<'3A' | '6A' | '1Y' | '3Y' | '5Y', number> = {
        '3A': 90,
        '6A': 180,
        '1Y': 366,
        '3Y': 365 * 3 + 1,
        '5Y': 365 * 5 + 2,
      };
      const cutoff = new Date(latestDt.getTime() - daysMap[perfPeriod] * 86400000);
      ranged = benchmarks.filter(b => new Date(b.date) >= cutoff);
    }
    if (ranged.length < 2) return [];

    // Sample cleanly (~35-55 points max)
    const step = perfPeriod === '3A' ? 3 : perfPeriod === '6A' || perfPeriod === 'YTD' ? 5 : perfPeriod === '1Y' ? 7 : 21;
    const sampled = ranged.filter((_, idx) => idx % step === 0 || idx === ranged.length - 1);

    const getPriceAt = (sym: string, dateStr: string): number | null => {
      const arr = stockHistories[sym];
      if (!arr || arr.length === 0) return null;
      let match: number | null = null;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i].date <= dateStr) match = arr[i].price;
        else break;
      }
      return match;
    };

    const getQtyAt = (sym: string, dateStr: string): number => {
      const bought = transactions
        .filter(t => t.stockCode === sym && t.date <= dateStr)
        .reduce((s, t) => s + t.originalQuantity, 0);
      const sold = sellHistory
        .filter(s => s.stockCode === sym && s.date <= dateStr)
        .reduce((s, x) => s + x.quantity, 0);
      return Math.max(0, bought - sold);
    };

    const firstB = sampled[0];
    const hasTuik = Object.keys(inflationRates).length > 0;
    let twr = 1;
    let cumInf = 1;
    let cursorDt = new Date(firstB.date);

    return sampled.map((pt, idx) => {
      if (idx > 0) {
        const prevDate = sampled[idx - 1].date;
        let weightedReturnSum = 0;
        let totalWeight = 0;
        for (const sym of allPortfolioSymbols) {
          const qty = getQtyAt(sym, prevDate);
          if (qty <= 0) continue;
          const pPrev = getPriceAt(sym, prevDate);
          const pCurr = getPriceAt(sym, pt.date);
          if (pPrev && pCurr && pPrev > 0) {
            const w = qty * pPrev;
            weightedReturnSum += w * (pCurr / pPrev - 1);
            totalWeight += w;
          }
        }
        if (totalWeight > 0) {
          twr *= 1 + weightedReturnSum / totalWeight;
        }

        const targetDt = new Date(pt.date);
        while (cursorDt < targetDt) {
          const ym = cursorDt.toISOString().slice(0, 7);
          const mRate = inflationRates[ym];
          if (hasTuik && typeof mRate === 'number') {
            const daysInM = new Date(cursorDt.getFullYear(), cursorDt.getMonth() + 1, 0).getDate();
            cumInf *= Math.pow(1 + mRate / 100, 1 / daysInM);
          } else {
            cumInf *= Math.pow(1 + 35 / 100, 1 / 365);
          }
          cursorDt = new Date(cursorDt.getTime() + 86400000);
        }
      }

      const portfolioPct = Number(((twr - 1) * 100).toFixed(2));
      const usdPct = firstB.usdTry > 0 ? Number((((pt.usdTry - firstB.usdTry) / firstB.usdTry) * 100).toFixed(2)) : null;
      const goldPct = firstB.gramGoldTry > 0 ? Number((((pt.gramGoldTry - firstB.gramGoldTry) / firstB.gramGoldTry) * 100).toFixed(2)) : null;
      const bistPct = firstB.bist100 && pt.bist100 && firstB.bist100 > 0
        ? Number((((pt.bist100 - firstB.bist100) / firstB.bist100) * 100).toFixed(2))
        : null;
      const inflationPct = Number(((cumInf - 1) * 100).toFixed(2));

      return {
        date: pt.date,
        displayDate: new Date(pt.date).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
        portfolioPct,
        bistPct,
        usdPct,
        goldPct,
        inflationPct,
      };
    });
  }, [benchmarks, allPortfolioSymbols, stockHistories, transactions, sellHistory, inflationRates, perfPeriod]);

  // Aggregate data by stock
  // NOTE: This useMemo must run unconditionally to adhere to Rules of Hooks
  const summaryData = useMemo(() => {
    const grouped: Record<string, {
      code: string;
      name: string;
      totalQty: number;
      totalCost: number;
      goldGrams: number;
      usdAmount: number;
    }> = {};

    transactions.filter(t => t.quantity > 0).forEach(t => {
      if (!grouped[t.stockCode]) {
        grouped[t.stockCode] = {
          code: t.stockCode,
          name: t.stockName,
          totalQty: 0,
          totalCost: 0,
          goldGrams: 0,
          usdAmount: 0
        };
      }
      grouped[t.stockCode].totalQty += t.quantity;
      grouped[t.stockCode].totalCost += (t.quantity * t.price);
      const ratio = t.originalQuantity > 0 ? (t.quantity / t.originalQuantity) : 0;
      const remGold = t.remainingGoldGrams !== undefined ? t.remainingGoldGrams : ((t.goldGrams || 0) * ratio);
      const remUsd = t.remainingUsdAmount !== undefined ? t.remainingUsdAmount : ((t.usdAmount || 0) * ratio);
      grouped[t.stockCode].goldGrams += remGold;
      grouped[t.stockCode].usdAmount += remUsd;
    });

    const list = Object.values(grouped);

    const totalMarketValue = list.reduce((sum, item) => {
      const price = marketPrices[item.code] || 0;
      return sum + (item.totalQty * price);
    }, 0);

    return list.map(item => {
      const currentPrice = marketPrices[item.code] || 0;
      const marketValue = item.totalQty * currentPrice;
      const avgCost = item.totalCost / item.totalQty;
      const profitLossAmount = marketValue - item.totalCost;
      const profitLossPercent = item.totalCost > 0 ? (profitLossAmount / item.totalCost) * 100 : 0;
      const portfolioPercent = totalMarketValue > 0 ? (marketValue / totalMarketValue) * 100 : 0;
      const auEquivalentValue = item.goldGrams * fxRates.gramGoldTry;
      const usdEquivalentValue = item.usdAmount * fxRates.usdTry;
      const vsAuDiff = marketValue - auEquivalentValue;
      const vsUsdDiff = marketValue - usdEquivalentValue;

      return {
        ...item,
        currentPrice,
        marketValue,
        avgCost,
        profitLossAmount,
        profitLossPercent,
        portfolioPercent,
        auEquivalentValue,
        usdEquivalentValue,
        vsAuDiff,
        vsUsdDiff
      };
    }).sort((a, b) => b.portfolioPercent - a.portfolioPercent);

  }, [transactions, marketPrices, fxRates]);

  const totalProfitLoss = summaryData.reduce((sum, item) => sum + item.profitLossAmount, 0);
  const totalCost = summaryData.reduce((sum, item) => sum + item.totalCost, 0);
  const totalMarketValue = summaryData.reduce((sum, item) => sum + item.marketValue, 0);
  const totalGoldGrams = summaryData.reduce((sum, item) => sum + item.goldGrams, 0);
  const totalUsdAmount = summaryData.reduce((sum, item) => sum + item.usdAmount, 0);
  const totalAuValue = totalGoldGrams * fxRates.gramGoldTry;
  const totalUsdValue = totalUsdAmount * fxRates.usdTry;
  const totalVsAu = totalMarketValue - totalAuValue;
  const totalVsUsd = totalMarketValue - totalUsdValue;
  const totalPLPercent = totalCost > 0 ? (totalProfitLoss / totalCost) * 100 : 0;

  const CustomPieTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 border border-slate-200 shadow-lg rounded-lg">
          <p className="font-bold text-slate-800">{data.code}</p>
          <p className="text-sm text-slate-600">
            Değer: {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(data.marketValue)}
          </p>
          <p className="text-sm text-blue-600 font-medium">Oran: %{data.portfolioPercent.toFixed(2)}</p>
        </div>
      );
    }
    return null;
  };

  const CustomBarTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const val = payload[0].value;
      return (
        <div className="bg-white p-3 border border-slate-200 shadow-lg rounded-lg">
          <p className="font-bold text-slate-800">{label}</p>
          <p className={`text-sm font-bold ${val >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {val >= 0 ? 'Kar: ' : 'Zarar: '}
            {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(val)}
          </p>
        </div>
      );
    }
    return null;
  };

  // Conditional rendering happens AFTER all hooks are declared
  if (selectedStock) {
    return (
      <StockDetailView 
        stockCode={selectedStock}
        transactions={transactions}
        sellHistory={sellHistory}
        onBack={() => setSelectedStock(null)}
        onAddTransaction={onAddTransaction}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      
      <PasteImportModal 
        isOpen={isPriceImportOpen}
        onClose={() => setIsPriceImportOpen(false)}
        mode="price"
        onImportPrices={onBulkPriceChange}
      />

      {/* Top 4 Holdings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryData.slice(0, 4).map((item, idx) => {
          const themes = [
            {
              card: 'bg-gradient-to-br from-blue-500/10 to-indigo-600/15 border-blue-200 dark:border-blue-500/40',
              badge: 'bg-blue-600 text-white',
              pct: 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200',
            },
            {
              card: 'bg-gradient-to-br from-emerald-500/10 to-teal-600/15 border-emerald-200 dark:border-emerald-500/40',
              badge: 'bg-emerald-600 text-white',
              pct: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-200',
            },
            {
              card: 'bg-gradient-to-br from-amber-500/10 to-orange-600/15 border-amber-200 dark:border-amber-500/40',
              badge: 'bg-amber-600 text-white',
              pct: 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200',
            },
            {
              card: 'bg-gradient-to-br from-purple-500/10 to-fuchsia-600/15 border-purple-200 dark:border-purple-500/40',
              badge: 'bg-purple-600 text-white',
              pct: 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200',
            },
          ][idx];
          const isPos = item.profitLossAmount >= 0;

          return (
            <button
              key={item.code}
              type="button"
              onClick={() => setSelectedStock(item.code)}
              className={`text-left p-4 rounded-xl shadow-sm transition-all hover:scale-[1.01] hover:shadow-md flex flex-col justify-between gap-2.5 ${themes.card} ${
                !isPos ? 'border-2 !border-red-500 dark:!border-red-500 shadow-red-500/15' : 'border'
              }`}
              title={`${item.code} detay analizini aç`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${themes.badge}`}>#{idx + 1}</span>
                  <span className="text-lg font-extrabold text-slate-800 dark:text-white truncate">{item.code}</span>
                </div>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${themes.pct}`}>
                  %{item.portfolioPercent.toFixed(1)}
                </span>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Adet:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{item.totalQty.toLocaleString('tr-TR')} Lot</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Ort. Maliyet:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(item.avgCost)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-600 dark:text-slate-300">Kâr/Zarar:</span>
                  <div className={`text-right font-bold ${isPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    <span>
                      {isPos ? '+' : '-'}
                      {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Math.abs(item.profitLossAmount))}
                    </span>
                    <span className="ml-1 text-[11px]">
                      ({isPos ? '+' : ''}%{item.profitLossPercent.toFixed(1)})
                    </span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
        {summaryData.length === 0 && (
          <div className="sm:col-span-2 lg:col-span-4 bg-white p-6 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
            Portföyde henüz hisse bulunmuyor.
          </div>
        )}
      </div>

      {/* AU (Gold) & USD Benchmark Comparison */}
      {totalGoldGrams > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-xl border border-amber-200 shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Altın (AU) Karşılaştırması</span>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Gr Altın:</span>
                <input
                  type="number"
                  step="1"
                  value={fxRates.gramGoldTry}
                  onChange={(e) => onFxChange && onFxChange({ ...fxRates, gramGoldTry: parseFloat(e.target.value) || 0 })}
                  className="w-24 px-2 py-0.5 border border-slate-300 rounded text-right font-mono text-xs"
                />
                <span>TL</span>
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Kalan {totalGoldGrams.toFixed(2)} gr Altın Bugünkü Değeri</p>
                <p className="text-lg font-bold text-slate-800">
                  {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(totalAuValue)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Hisse vs Altın Farkı</p>
                <p className={`text-base font-bold ${totalVsAu >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {totalVsAu >= 0 ? '+' : '-'}{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Math.abs(totalVsAu))}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-emerald-200 shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Dolar (USD) Karşılaştırması</span>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>USD/TL:</span>
                <input
                  type="number"
                  step="0.1"
                  value={fxRates.usdTry}
                  onChange={(e) => onFxChange && onFxChange({ ...fxRates, usdTry: parseFloat(e.target.value) || 0 })}
                  className="w-20 px-2 py-0.5 border border-slate-300 rounded text-right font-mono text-xs"
                />
                <span>TL</span>
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Kalan ${totalUsdAmount.toFixed(2)} Bugünkü Değeri</p>
                <p className="text-lg font-bold text-slate-800">
                  {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(totalUsdValue)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Hisse vs Dolar Farkı</p>
                <p className={`text-base font-bold ${totalVsUsd >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {totalVsUsd >= 0 ? '+' : '-'}{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Math.abs(totalVsUsd))}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHARTS SECTION */}
      {summaryData.length > 0 && summaryData.some(item => item.currentPrice > 0) ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-3 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <h3 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">
              <PieIcon className="w-5 h-5 text-blue-600" /> Portföy Dağılımı (%)
            </h3>
            <div className="flex-1 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summaryData}
                    cx="42%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2}
                    dataKey="marketValue"
                    nameKey="code"
                  >
                    {summaryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomPieTooltip />} />
                  <Legend
                    layout="vertical"
                    align="right"
                    verticalAlign="middle"
                    content={() => (
                      <ul className="flex flex-col gap-[3px] text-[11px] leading-[15px] pl-1 pr-1">
                        {summaryData.slice(0, 14).map((entry, index) => (
                          <li key={entry.code} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: COLORS[index % COLORS.length] }}
                            />
                            <span className="font-semibold">{entry.code}</span>
                            <span className="text-[10px] text-slate-400">%{entry.portfolioPercent.toFixed(0)}</span>
                          </li>
                        ))}
                        {summaryData.length > 14 && (
                          <li className="text-[10px] text-slate-400 pl-3.5">+{summaryData.length - 14} diğer</li>
                        )}
                      </ul>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="xl:col-span-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <h3 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-600" /> Kar / Zarar Durumu (TL)
            </h3>
            <div className="flex-1 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summaryData} margin={{ top: 5, right: 10, bottom: 5, left: -10 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="code" tick={{fontSize: 11}} stroke="#64748b" />
                  <YAxis tick={{fontSize: 11}} stroke="#64748b" tickFormatter={(val) => `₺${val/1000}k`} />
                  <Tooltip content={<CustomBarTooltip />} cursor={{fill: '#f1f5f9'}} />
                  <ReferenceLine y={0} stroke="#94a3b8" />
                  <Bar dataKey="profitLossAmount" radius={[4, 4, 0, 0]}>
                    {summaryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.profitLossAmount >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 3rd Chart: Portfolio TWR Index vs BIST100 / USD / AU / ENF */}
          <div className="lg:col-span-2 xl:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-600" /> Portföy vs Piyasa (%)
              </h3>
              {missingHistories.length > 0 && (
                <button
                  type="button"
                  onClick={handleFetchMissingHistories}
                  disabled={isSyncingHistories}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg disabled:opacity-50"
                  title={`Tarihçesi eksik hisseler: ${missingHistories.join(', ')}`}
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingHistories ? 'animate-spin' : ''}`} />
                  {isSyncingHistories ? 'İndiriliyor...' : `Eksik ${missingHistories.length} Hisseyi Çek`}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                {[
                  { id: '3A', label: '3A' },
                  { id: '6A', label: '6A' },
                  { id: 'YTD', label: 'Yılbaşı' },
                  { id: '1Y', label: '1Y' },
                  { id: '3Y', label: '3Y' },
                  { id: '5Y', label: '5Y' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPerfPeriod(p.id as typeof perfPeriod)}
                    className={`px-2 py-0.5 text-[11px] font-bold rounded transition-colors ${
                      perfPeriod === p.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: 'Portföy', active: showPortLine, toggle: () => setShowPortLine(v => !v), cls: 'bg-indigo-600 text-white border-indigo-600' },
                  { label: 'BIST', active: showBistLine, toggle: () => setShowBistLine(v => !v), cls: 'bg-sky-600 text-white border-sky-600' },
                  { label: 'USD', active: showUsdLine, toggle: () => setShowUsdLine(v => !v), cls: 'bg-emerald-600 text-white border-emerald-600' },
                  { label: 'AU', active: showGoldLine, toggle: () => setShowGoldLine(v => !v), cls: 'bg-amber-500 text-white border-amber-500' },
                  { label: 'ENF', active: showInfLine, toggle: () => setShowInfLine(v => !v), cls: 'bg-rose-500 text-white border-rose-500' },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.toggle}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors ${
                      btn.active ? btn.cls : 'bg-slate-50 text-slate-500 border-slate-200'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-[260px]">
              {perfChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={perfChartData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 10 }} minTickGap={22} stroke="#64748b" />
                    <YAxis tickFormatter={(v) => `${v > 0 ? '+' : ''}${Number(v).toFixed(0)}%`} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        return (
                          <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 shadow-xl px-3 py-2 text-xs space-y-1">
                            <div className="font-bold text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-700 pb-1">
                              {label}
                            </div>
                            {payload.map((entry: any) => (
                              <div key={entry.dataKey} className="flex items-center justify-between gap-3">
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {showPortLine && (
                      <Line type="monotone" dataKey="portfolioPct" name="Portföyüm (TWR)" stroke="#6366f1" strokeWidth={2.5} dot={false} />
                    )}
                    {showBistLine && (
                      <Line type="monotone" dataKey="bistPct" name="BIST100" stroke="#0284c7" strokeWidth={1.8} strokeDasharray="4 3" dot={false} connectNulls />
                    )}
                    {showUsdLine && (
                      <Line type="monotone" dataKey="usdPct" name="USD" stroke="#10b981" strokeWidth={1.8} strokeDasharray="4 3" dot={false} connectNulls />
                    )}
                    {showGoldLine && (
                      <Line type="monotone" dataKey="goldPct" name="Altın (AU)" stroke="#f59e0b" strokeWidth={1.8} strokeDasharray="4 3" dot={false} connectNulls />
                    )}
                    {showInfLine && (
                      <Line type="monotone" dataKey="inflationPct" name="TÜİK ENF" stroke="#f43f5e" strokeWidth={1.8} strokeDasharray="2 3" dot={false} />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-xs text-slate-400 text-center p-4">
                  Performans endeksi için tarihçe/kıyaslama verisi yükleniyor...
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 text-center text-blue-800">
           <p className="font-semibold">Grafikleri görüntülemek için lütfen güncel hisse fiyatlarını giriniz.</p>
           <p className="text-sm mt-1 opacity-80">Manuel olarak aşağıdaki tablodan veya "Excel'den Fiyat Yükle" butonu ile fiyatları girebilirsiniz.</p>
        </div>
      )}

      {/* Table Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet className="text-slate-600 w-6 h-6" />
              Detaylı Liste
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Hisse bazlı maliyet, değer ve kar/zarar analizi.
            </p>
          </div>
          <button 
            onClick={() => setIsPriceImportOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel'den Fiyat Yükle
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
              <tr>
                <th className="px-6 py-4">Hisse</th>
                <th className="px-6 py-4 text-right">Adet</th>
                <th className="px-6 py-4 text-right">Ort. Maliyet</th>
                <th className="px-6 py-4 text-right bg-blue-50/50">Güncel Fiyat (TL)</th>
                <th className="px-6 py-4 text-right">Portföy %</th>
                <th className="px-6 py-4 text-right">Toplam Değer</th>
                <th className="px-6 py-4 text-right">Kar/Zarar (TL)</th>
                <th className="px-6 py-4 text-right">Kar/Zarar (%)</th>
                <th className="px-6 py-4 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaryData.map((item) => (
                <tr key={item.code} className="hover:bg-slate-50 transition-colors group">
                  <td 
                    className="px-6 py-4 font-bold text-slate-800 cursor-pointer group-hover:text-blue-600 transition-colors"
                    onClick={() => setSelectedStock(item.code)}
                    title={`${item.name} detaylarını görüntüle`}
                  >
                    {item.code}
                    <div className="text-xs font-normal text-slate-500 group-hover:text-blue-400">{item.name}</div>
                  </td>
                  <td className="px-6 py-4 text-right text-slate-700 font-medium">
                    {item.totalQty.toLocaleString('tr-TR')}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(item.avgCost)}
                  </td>
                  <td className="px-6 py-4 text-right bg-blue-50/30">
                    <input 
                      type="number" 
                      min="0"
                      step="0.01"
                      className="w-24 text-right p-1 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm font-semibold"
                      value={item.currentPrice > 0 ? item.currentPrice : ''}
                      onChange={(e) => onPriceChange(item.code, parseFloat(e.target.value))}
                      placeholder="Fiyat Gir"
                    />
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    %{item.portfolioPercent.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-slate-800">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(item.marketValue)}
                  </td>
                  <td className={`px-6 py-4 text-right font-bold ${item.profitLossAmount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(item.profitLossAmount)}
                  </td>
                  <td className={`px-6 py-4 text-right font-bold ${item.profitLossPercent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    %{item.profitLossPercent.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button 
                      onClick={() => setSelectedStock(item.code)}
                      className="px-3 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 transition-colors flex items-center gap-1 mx-auto"
                    >
                      <Search className="w-3 h-3" /> Detay
                    </button>
                  </td>
                </tr>
              ))}
              
              {summaryData.length === 0 && (
                 <tr>
                   <td colSpan={9} className="text-center py-8 text-slate-500">
                     Portföyünüzde aktif hisse bulunmamaktadır.
                   </td>
                 </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default PortfolioSummaryPage;

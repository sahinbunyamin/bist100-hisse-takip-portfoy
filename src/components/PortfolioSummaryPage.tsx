
import React, { useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, PieChart as PieIcon, FileSpreadsheet, BarChart3, Search } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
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

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
           <p className="text-sm font-medium text-slate-500 mb-1">Toplam Maliyet</p>
           <p className="text-2xl font-bold text-slate-800">
             {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(totalCost)}
           </p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
           <p className="text-sm font-medium text-slate-500 mb-1">Toplam Kar/Zarar</p>
           <div className={`text-2xl font-bold flex items-center gap-2 ${totalProfitLoss >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
             {totalProfitLoss >= 0 ? <TrendingUp className="w-6 h-6"/> : <TrendingDown className="w-6 h-6"/>}
             {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Math.abs(totalProfitLoss))}
             <span className="text-sm font-medium bg-slate-100 px-2 py-1 rounded text-slate-600">
               %{totalPLPercent.toFixed(2)}
             </span>
           </div>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
           <p className="text-sm font-medium text-slate-500 mb-1">En Büyük Varlık</p>
           <p className="text-2xl font-bold text-slate-800 truncate">
             {summaryData.length > 0 ? summaryData[0].code : '-'}
           </p>
           <p className="text-xs text-slate-400">Portföyün %{summaryData.length > 0 ? summaryData[0].portfolioPercent.toFixed(1) : '0'} kısmı</p>
        </div>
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <PieIcon className="w-5 h-5 text-blue-600" /> Portföy Dağılımı (%)
            </h3>
            <div className="flex-1 min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summaryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="marketValue"
                    nameKey="code"
                  >
                    {summaryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomPieTooltip />} />
                  <Legend iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-600" /> Kar / Zarar Durumu (TL)
            </h3>
            <div className="flex-1 min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summaryData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="code" tick={{fontSize: 12}} stroke="#64748b" />
                  <YAxis tick={{fontSize: 12}} stroke="#64748b" tickFormatter={(val) => `₺${val/1000}k`} />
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

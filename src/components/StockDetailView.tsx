
import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Upload, TrendingUp, Calendar, Download } from 'lucide-react';
import { ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Transaction, SellTransaction } from '../types';
import HistoricalDataModal from './HistoricalDataModal';

interface StockDetailViewProps {
  stockCode: string;
  transactions: Transaction[];
  sellHistory: SellTransaction[];
  onBack: () => void;
}

interface TimelineData {
  date: string;       // YYYY-MM-DD
  displayDate: string; // DD.MM.YYYY
  price: number;
  quantity: number;
  value: number;
}

const StockDetailView: React.FC<StockDetailViewProps> = ({ stockCode, transactions, sellHistory, onBack }) => {
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [historicalPrices, setHistoricalPrices] = useState<{ date: string; price: number }[]>([]);

  // Load historical prices from LocalStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(`history_prices_${stockCode}`);
    if (saved) {
      try {
        setHistoricalPrices(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load history");
      }
    }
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

    const result: TimelineData[] = [];
    
    // Loop month by month from Start Date until Now
    const currentIter = new Date(startDate);
    while (currentIter <= now) {
      const snapshotDateStr = currentIter.toISOString().split('T')[0]; // YYYY-MM-DD (1st of month)
      const snapshotDate = new Date(snapshotDateStr);

      // 1. Calculate Quantity at this date
      const bought = stockBuys
        .filter(t => new Date(t.date) < snapshotDate || (new Date(t.date).getTime() === snapshotDate.getTime())) // Include transactions on that day
        .reduce((sum, t) => sum + t.originalQuantity, 0);

      const sold = stockSells
        .filter(t => new Date(t.date) < snapshotDate || (new Date(t.date).getTime() === snapshotDate.getTime()))
        .reduce((sum, t) => sum + t.quantity, 0);

      const qty = Math.max(0, bought - sold);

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
        <button 
          onClick={() => setIsImportModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
        >
          <Upload className="w-4 h-4" />
          Geçmiş Veri Yükle
        </button>
      </div>

      <div className="max-w-7xl mx-auto p-6 space-y-8">
        
        {/* CHART SECTION */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
           <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
             <TrendingUp className="text-emerald-600 w-5 h-5" /> Fiyat ve Adet Gelişimi
           </h3>
           <div className="h-[400px] w-full">
             {timelineData.length > 0 ? (
               <ResponsiveContainer width="100%" height="100%">
                 <ComposedChart data={timelineData} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                   <CartesianGrid stroke="#f1f5f9" vertical={false} />
                   <XAxis 
                      dataKey="displayDate" 
                      tick={{fontSize: 12}} 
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
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: any, name: any) => {
                        if (name === 'Fiyat') return [new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value), name];
                        return [value, name];
                      }}
                   />
                   <Legend />
                   
                   <Area 
                      yAxisId="right"
                      type="monotone" 
                      dataKey="quantity" 
                      name="Adet" 
                      fill="#10b981" 
                      stroke="#10b981" 
                      fillOpacity={0.1} 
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
                   <th className="px-6 py-4 text-right">Adet (Lot)</th>
                   <th className="px-6 py-4 text-right">Toplam Değer</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-slate-100">
                 {timelineData.length === 0 ? (
                   <tr>
                     <td colSpan={4} className="p-8 text-center text-slate-400">Kayıt bulunamadı.</td>
                   </tr>
                 ) : (
                    timelineData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-700">{row.displayDate}</td>
                        <td className="px-6 py-4 text-right text-slate-600">
                           {row.price > 0 
                             ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(row.price)
                             : <span className="text-red-300 text-xs italic">Veri Yok</span>
                           }
                        </td>
                        <td className="px-6 py-4 text-right font-bold text-emerald-600">{row.quantity.toLocaleString('tr-TR')}</td>
                        <td className="px-6 py-4 text-right font-bold text-slate-800">
                           {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(row.value)}
                        </td>
                      </tr>
                    ))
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

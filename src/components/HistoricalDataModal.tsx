
import React, { useState } from 'react';
import { X, Clipboard, AlertCircle, CheckCircle } from 'lucide-react';

interface HistoricalDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  stockCode: string;
  onDataParsed: (data: { date: string; price: number }[]) => void;
}

const HistoricalDataModal: React.FC<HistoricalDataModalProps> = ({ isOpen, onClose, stockCode, onDataParsed }) => {
  const [pastedText, setPastedText] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const parseTurkishNumber = (val: string) => {
    if (!val) return 0;
    let clean = val.replace(/[₺$€TL]/gi, '').trim();
    if (clean.includes('.') && clean.includes(',')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else if (clean.includes(',')) {
      clean = clean.replace(',', '.');
    }
    return parseFloat(clean);
  };

  const handleProcess = () => {
    setError(null);
    const rows = pastedText.trim().split(/\r?\n/);
    const dailyPrices: { date: string; price: number }[] = [];

    rows.forEach((row) => {
      // Split by tab or semicolon or pipe
      const cols = row.split(/[\t;|]+/).map((c) => c.trim()).filter((c) => c !== "");
      if (cols.length < 2) return;

      // Expecting: Date | Price
      const dateStr = cols[0];
      const priceStr = cols[1];

      const price = parseTurkishNumber(priceStr);
      let isoDate = "";

      // Date parsing logic
      if (dateStr.includes('.')) {
        const parts = dateStr.split('.');
        if (parts.length === 3) isoDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      } else if (dateStr.includes('/')) {
        const parts = dateStr.split('/');
        if (parts.length === 3) isoDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      } else if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        isoDate = dateStr;
      }

      if (isoDate && !isNaN(price)) {
        dailyPrices.push({ date: isoDate, price });
      }
    });

    if (dailyPrices.length === 0) {
      setError("Veri okunamadı. Lütfen 'Tarih | Fiyat' formatında kopyaladığınızdan emin olun.");
      return;
    }

    // Sort by Date
    dailyPrices.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Filter: Keep only the first available data point for each month
    const monthlyPrices: { date: string; price: number }[] = [];
    let lastMonthKey = "";

    dailyPrices.forEach((dp) => {
      const d = new Date(dp.date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;

      if (key !== lastMonthKey) {
        monthlyPrices.push(dp);
        lastMonthKey = key;
      }
    });

    onDataParsed(monthlyPrices);
    onClose();
    setPastedText("");
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-2xl">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Clipboard className="text-blue-600" /> {stockCode} - Geçmiş Veri Yükle
            </h2>
            <p className="text-sm text-slate-500">Excel'den Tarih ve Fiyat sütunlarını kopyalayıp yapıştırın.</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full text-slate-500">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
           <div className="bg-blue-50 p-4 rounded-lg text-sm text-blue-800 border border-blue-100">
              <p className="font-bold mb-1">Nasıl Yapılır?</p>
              <p>Excel dosyanızda hissenin <strong>Günlük Kapanış Fiyatlarını</strong> (Tarih ve Fiyat sütunları) seçip kopyalayın. Sistem otomatik olarak <strong>her ayın 1. gününe</strong> denk gelen fiyatları süzecektir.</p>
           </div>

           <textarea
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Örnek Veri:&#10;01.01.2022  18,50&#10;02.01.2022  19,20&#10;..."
            className="w-full h-64 p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 font-mono text-sm resize-none"
           ></textarea>
           
           {error && (
             <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm flex items-center gap-2">
               <AlertCircle className="w-4 h-4" /> {error}
             </div>
           )}

           <div className="flex justify-end pt-2">
             <button 
               onClick={handleProcess}
               className="bg-blue-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-blue-700 shadow-md transition-colors"
             >
               Verileri İşle ve Kaydet
             </button>
           </div>
        </div>
      </div>
    </div>
  );
};

export default HistoricalDataModal;

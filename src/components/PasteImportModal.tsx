
import React, { useState } from 'react';
import { Clipboard, X, ArrowRight, AlertCircle, CheckCircle, Trash2 } from 'lucide-react';
import { Transaction, SellTransaction } from '../types';
import { BIST_STOCKS } from '../data/stocks';

interface PasteImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'transaction' | 'sell-transaction' | 'price'; 
  onImport?: (transactions: Transaction[]) => void;
  onImportSales?: (transactions: SellTransaction[]) => void;
  onImportPrices?: (prices: Record<string, number>) => void;
}

const PasteImportModal: React.FC<PasteImportModalProps> = ({ 
  isOpen, 
  onClose, 
  onImport, 
  onImportSales,
  onImportPrices, 
  mode = 'transaction' 
}) => {
  const [text, setText] = useState("");
  const [previewTransactions, setPreviewTransactions] = useState<Transaction[]>([]);
  const [previewSellTransactions, setPreviewSellTransactions] = useState<SellTransaction[]>([]);
  const [previewPrices, setPreviewPrices] = useState<{code: string, price: number}[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClearData = () => {
    setText("");
    setPreviewTransactions([]);
    setPreviewSellTransactions([]);
    setPreviewPrices([]);
    setError(null);
  };

  const getTitle = () => {
    switch (mode) {
      case 'price': return "Excel'den Fiyat Güncelle";
      case 'sell-transaction': return "Excel'den Satış İşlemi Yapıştır";
      case 'transaction': default: return "Excel'den Alış İşlemi Yapıştır";
    }
  };

  const parseTurkishNumber = (val: string) => {
    if (!val) return 0;
    let clean = val.replace(/[₺$€TL]/gi, '').trim();
    // Handle 1.234,56 format -> 1234.56
    if (clean.includes('.') && clean.includes(',')) {
        clean = clean.replace(/\./g, '').replace(',', '.');
    } 
    // Handle 12,34 format -> 12.34
    else if (clean.includes(',')) {
        clean = clean.replace(',', '.');
    }
    return parseFloat(clean);
  };

  const parseData = () => {
    setError(null);
    const rows = text.trim().split(/\r?\n/);
    
    if (mode === 'transaction') {
      parseTransactions(rows);
    } else if (mode === 'sell-transaction') {
      parseSellTransactions(rows);
    } else {
      parsePrices(rows);
    }
  };

  const parsePrices = (rows: string[]) => {
    const prices: {code: string, price: number}[] = [];
    let failCount = 0;

    rows.forEach(row => {
      const cols = row.split(/[\t|;]+/).map(c => c.trim()).filter(c => c !== "");
      
      if (cols.length < 2) {
        if (row.trim() !== "") failCount++;
        return;
      }

      const val1 = cols[0];
      const val2 = cols[1];

      const num1 = parseTurkishNumber(val1);
      const num2 = parseTurkishNumber(val2);
      const isNum1 = !isNaN(num1);
      const isNum2 = !isNaN(num2);

      let code = "";
      let price = 0;

      if (isNum1 && !isNum2) {
        price = num1;
        code = val2.toUpperCase();
      } else if (!isNum1 && isNum2) {
        code = val1.toUpperCase();
        price = num2;
      } else if (isNum1 && isNum2) {
        code = val1.toUpperCase();
        price = num2;
      } else {
        failCount++;
        return;
      }

      if (code && price > 0) {
        prices.push({ code, price });
      }
    });

    if (prices.length === 0) {
      setError("Fiyat verisi ayrıştırılamadı.");
    } else {
      setPreviewPrices(prices);
    }
  };

  const parseSellTransactions = (rows: string[]) => {
    const parsedSales: SellTransaction[] = [];
    let failCount = 0;

    rows.forEach((row, index) => {
      const cols = row.split('\t');
      if (cols.length < 3) {
        if (row.trim() !== "") failCount++;
        return;
      }

      try {
        // Expected Format: Date | Code | Qty | Price
        const rawDate = cols[0].trim();
        const rawCode = cols[1].trim().toUpperCase();
        const rawQty = cols[2].trim();
        const rawPrice = cols[3]?.trim() || "0";

        let formattedDate = new Date().toISOString().split('T')[0];
        if (rawDate.includes('.')) {
          const parts = rawDate.split('.');
          if (parts.length === 3) formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        } else if (rawDate.includes('/')) {
             const parts = rawDate.split('/');
             if (parts.length === 3) formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }

        const qty = parseTurkishNumber(rawQty);
        const price = parseTurkishNumber(rawPrice);

        if (qty > 0 && price >= 0) {
          parsedSales.push({
            id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${index}`,
            stockCode: rawCode,
            quantity: qty,
            price: price,
            date: formattedDate,
            totalValue: qty * price
          });
        } else {
          failCount++;
        }
      } catch (e) {
        failCount++;
      }
    });

    if (parsedSales.length === 0) {
      setError("Satış satırları ayrıştırılamadı. Formatı kontrol edin: Tarih | Kod | Adet | Fiyat");
    } else {
      setPreviewSellTransactions(parsedSales);
    }
  };

  const parseTransactions = (rows: string[]) => {
    const parsedTransactions: Transaction[] = [];
    let failCount = 0;

    rows.forEach((row, index) => {
      const cols = row.split('\t');
      if (cols.length < 3) {
        if (row.trim() !== "") failCount++;
        return;
      }

      try {
        const rawDate = cols[0].trim(); 
        const rawCode = cols[1].trim().toUpperCase(); 
        const rawQty = cols[2].trim();
        const rawPrice = cols[3]?.trim() || "0"; 

        let formattedDate = new Date().toISOString().split('T')[0];
        if (rawDate.includes('.')) {
          const parts = rawDate.split('.');
          if (parts.length === 3) formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        } else if (rawDate.includes('/')) {
             const parts = rawDate.split('/');
             if (parts.length === 3) formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }

        const qty = parseTurkishNumber(rawQty);
        const price = parseTurkishNumber(rawPrice);

        const stockInfo = BIST_STOCKS.find(s => s.code === rawCode);
        const stockName = stockInfo ? stockInfo.name : rawCode;

        if (qty > 0 && price >= 0) {
            parsedTransactions.push({
                id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${index}`,
                stockCode: rawCode,
                stockName: stockName,
                quantity: qty,
                originalQuantity: qty,
                price: price,
                date: formattedDate,
                totalValue: qty * price
            });
        } else {
            failCount++;
        }
      } catch (e) {
        failCount++;
      }
    });

    if (parsedTransactions.length === 0) {
        setError("Alış satırları ayrıştırılamadı. Formatı kontrol edin: Tarih | Kod | Adet | Fiyat");
    } else {
        setPreviewTransactions(parsedTransactions);
    }
  };

  const handleConfirm = () => {
    if (mode === 'transaction' && onImport) {
      onImport(previewTransactions);
    } else if (mode === 'sell-transaction' && onImportSales) {
      onImportSales(previewSellTransactions);
    } else if (mode === 'price' && onImportPrices) {
      const priceMap: Record<string, number> = {};
      previewPrices.forEach(p => {
        priceMap[p.code] = p.price;
      });
      onImportPrices(priceMap);
    }
    
    // Reset and close
    onClose();
    setText("");
    setPreviewTransactions([]);
    setPreviewSellTransactions([]);
    setPreviewPrices([]);
  };

  const renderHelpText = () => {
    if (mode === 'price') {
      return (
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 text-sm text-blue-800">
          <strong>Fiyat Güncelleme Formatı:</strong>
          <p className="mt-1 mb-2">Sistem aşağıdaki iki formatı da otomatik tanır:</p>
          <div className="flex flex-col gap-2">
            <div className="font-mono bg-white/50 p-2 rounded border border-blue-200 flex items-center gap-2">
               <span>Hisse Kodu</span> <ArrowRight className="w-3 h-3 text-blue-400" /> <span>Fiyat</span>
            </div>
            <div className="font-mono bg-white/50 p-2 rounded border border-blue-200 flex items-center gap-2">
               <span>Fiyat</span> <ArrowRight className="w-3 h-3 text-blue-400" /> <span>Hisse Kodu</span>
            </div>
          </div>
        </div>
      );
    }
    
    // For both Buy and Sell transactions
    const actionName = mode === 'sell-transaction' ? 'Satış' : 'Alış';
    return (
      <div className={`${mode === 'sell-transaction' ? 'bg-red-50 text-red-800 border-red-100' : 'bg-blue-50 text-blue-800 border-blue-100'} p-4 rounded-lg border text-sm`}>
        <strong>Beklenen Sütun Sırası ({actionName} Yükleme):</strong>
        <div className="flex items-center gap-4 mt-2 font-mono bg-white/50 p-2 rounded border border-slate-200">
           <span>Tarih</span> <ArrowRight className="w-3 h-3 text-slate-400" />
           <span>Hisse Kodu</span> <ArrowRight className="w-3 h-3 text-slate-400" />
           <span>Adet</span> <ArrowRight className="w-3 h-3 text-slate-400" />
           <span>Fiyat</span>
        </div>
        <div className="mt-2 text-xs opacity-75">Örnek: 11.05.2023 | THYAO | 100 | 150,50</div>
      </div>
    );
  };

  const getRowCount = () => {
    if (mode === 'price') return previewPrices.length;
    if (mode === 'sell-transaction') return previewSellTransactions.length;
    return previewTransactions.length;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Clipboard className="text-blue-600" /> 
              {getTitle()}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Excel tablonuzdaki verileri kopyalayıp aşağıya yapıştırın.
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {getRowCount() === 0 ? (
            <div className="space-y-4">
              {renderHelpText()}

              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Excel verilerini buraya yapıştırın (CTRL+V)..."
                className="w-full h-48 p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm resize-none"
              ></textarea>
              
              {error && (
                <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 p-3 rounded-lg">
                    <AlertCircle className="w-4 h-4" /> {error}
                </div>
              )}

              <div className="flex justify-between items-center gap-3">
                <button
                    type="button"
                    onClick={handleClearData}
                    disabled={!text.trim() && !error}
                    className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <Trash2 className="w-4 h-4" />
                    <span>Verileri Temizle</span>
                </button>
                <button 
                    onClick={parseData}
                    disabled={!text.trim()}
                    className="bg-blue-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                    Verileri Dönüştür
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-600 bg-emerald-50 p-3 rounded-lg border border-emerald-100 mb-4">
                    <CheckCircle className="w-5 h-5" />
                    <span className="font-semibold">
                      {getRowCount()} satır başarıyla okundu.
                    </span>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-xs sticky top-0">
                            <tr>
                              {mode === 'price' ? (
                                <>
                                  <th className="px-4 py-2">Hisse Kodu</th>
                                  <th className="px-4 py-2 text-right">Yeni Fiyat</th>
                                </>
                              ) : (
                                <>
                                  <th className="px-4 py-2">Tarih</th>
                                  <th className="px-4 py-2">Kod</th>
                                  <th className="px-4 py-2 text-right">Adet</th>
                                  <th className="px-4 py-2 text-right">Fiyat</th>
                                  <th className="px-4 py-2 text-right">Tutar</th>
                                </>
                              )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {mode === 'transaction' && previewTransactions.map((t) => (
                                <tr key={t.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-2 text-slate-600">{t.date}</td>
                                    <td className="px-4 py-2 font-bold text-slate-800">{t.stockCode}</td>
                                    <td className="px-4 py-2 text-right text-slate-600">{t.quantity}</td>
                                    <td className="px-4 py-2 text-right text-slate-600">{t.price}</td>
                                    <td className="px-4 py-2 text-right font-medium text-emerald-600">{t.totalValue.toFixed(2)}</td>
                                </tr>
                            ))}
                            
                            {mode === 'sell-transaction' && previewSellTransactions.map((t) => (
                                <tr key={t.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-2 text-slate-600">{t.date}</td>
                                    <td className="px-4 py-2 font-bold text-slate-800">{t.stockCode}</td>
                                    <td className="px-4 py-2 text-right text-red-600">-{t.quantity}</td>
                                    <td className="px-4 py-2 text-right text-slate-600">{t.price}</td>
                                    <td className="px-4 py-2 text-right font-medium text-slate-800">{t.totalValue.toFixed(2)}</td>
                                </tr>
                            ))}

                            {mode === 'price' && previewPrices.map((p, idx) => (
                                <tr key={idx} className="hover:bg-slate-50">
                                  <td className="px-4 py-2 font-bold text-slate-800">{p.code}</td>
                                  <td className="px-4 py-2 text-right text-emerald-600 font-medium">{p.price.toFixed(2)} TL</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="flex gap-3 justify-end pt-4">
                    <button 
                        type="button"
                        onClick={handleClearData}
                        className="flex items-center gap-1.5 px-4 py-2 text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg font-medium transition-colors"
                    >
                        <Trash2 className="w-4 h-4" />
                        <span>Verileri Temizle</span>
                    </button>
                    <button 
                        onClick={handleConfirm}
                        className="bg-emerald-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-emerald-700 shadow-md transition-colors"
                    >
                        {mode === 'price' ? 'Fiyatları Güncelle' : 'Hepsini İçe Aktar'}
                    </button>
                </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PasteImportModal;

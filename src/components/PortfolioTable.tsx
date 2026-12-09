
import React, { useState } from 'react';
import { Trash2, TrendingUp, Wallet, TrendingDown, History } from 'lucide-react';
import { Transaction, SellTransaction } from '../types';

interface PortfolioTableProps {
  transactions: Transaction[];
  sellTransactions: SellTransaction[];
  onRemove: (id: string) => void;
  onRemoveSell: (id: string) => void;
}

const PortfolioTable: React.FC<PortfolioTableProps> = ({ transactions, sellTransactions, onRemove, onRemoveSell }) => {
  const [activeTab, setActiveTab] = useState<'buy' | 'sell'>('buy');

  // If both lists are empty
  if (transactions.length === 0 && sellTransactions.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 flex flex-col items-center justify-center text-center h-full min-h-[400px]">
        <div className="bg-slate-100 p-4 rounded-full mb-4">
          <Wallet className="w-8 h-8 text-slate-400" />
        </div>
        <h3 className="text-lg font-semibold text-slate-800 mb-2">Henüz İşlem Yok</h3>
        <p className="text-slate-500 max-w-xs">
          Sol taraftaki menüden ilk hisse alım işleminizi girerek portföyünüzü oluşturmaya başlayın.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full">
      <div className="flex border-b border-slate-100">
        <button
          onClick={() => setActiveTab('buy')}
          className={`flex-1 py-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'buy' ? 'bg-white text-blue-600 border-b-2 border-blue-600' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
          }`}
        >
          <TrendingUp className="w-4 h-4" /> Portföy Hareketleri (Alışlar)
        </button>
        <button
          onClick={() => setActiveTab('sell')}
          className={`flex-1 py-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'sell' ? 'bg-white text-red-600 border-b-2 border-red-600' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" /> Satış Geçmişi
        </button>
      </div>
      
      {/* BUY / PORTFOLIO TABLE */}
      {activeTab === 'buy' && (
        <div className="overflow-x-auto flex-1 animate-fade-in">
           <div className="p-4 bg-blue-50/50 border-b border-blue-100 text-xs text-blue-800 flex justify-between items-center">
              <span>Bu listede elinizde bulunan veya geçmişte aldığınız varlıklar görünür. Satışlar bakiyeden düşer.</span>
              <span className="font-bold bg-blue-100 px-2 py-1 rounded">{transactions.length} Kayıt</span>
           </div>
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4">Hisse</th>
                <th className="px-6 py-4">Tarih</th>
                <th className="px-6 py-4 text-right">Alınan / Kalan</th>
                <th className="px-6 py-4 text-right">Maliyet</th>
                <th className="px-6 py-4 text-right">Mevcut Değer</th>
                <th className="px-6 py-4 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">Alış işlemi bulunmuyor.</td></tr>
              ) : transactions.map((t) => {
                const isFullySold = t.quantity === 0;
                const isPartiallySold = t.quantity < t.originalQuantity && t.quantity > 0;
                const isBedelsiz = t.buyType === 'bedelsiz' || (!t.buyType && t.price === 0);
                const isBedelli = t.buyType === 'bedelli' || (!t.buyType && ((t.id.startsWith('SPLIT-') && t.price > 0) || (t.price >= 0.99 && t.price <= 1.01)));
                const isHalkaArz = t.buyType === 'halka_arz';
                const isTemettu = t.buyType === 'temettu';

                let rowClass = "hover:bg-slate-50 transition-colors group";
                let qtyClass = "font-medium text-slate-700";

                if (isFullySold) {
                  rowClass = "bg-red-50 hover:bg-red-100 transition-colors group opacity-75";
                  qtyClass = "font-bold text-red-400";
                } else if (isPartiallySold) {
                  rowClass = "bg-yellow-50 hover:bg-yellow-100 transition-colors group";
                  qtyClass = "font-bold text-amber-600";
                }

                return (
                  <tr key={t.id} className={rowClass}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div>
                          <div className="font-bold text-slate-800">{t.stockCode}</div>
                          <div className="text-xs text-slate-500">{t.stockName}</div>
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {isBedelsiz && <span className="text-[10px] px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded font-medium">BEDELSİZ</span>}
                          {isBedelli && <span className="text-[10px] px-1.5 py-0.5 bg-indigo-100 text-indigo-800 rounded font-medium">BEDELLİ</span>}
                          {isHalkaArz && <span className="text-[10px] px-1.5 py-0.5 bg-sky-100 text-sky-800 rounded font-medium">HALKA ARZ</span>}
                          {isTemettu && <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded font-medium">TEMETTÜ</span>}
                          {isFullySold && <span className="text-[10px] px-1.5 py-0.5 bg-red-200 text-red-800 rounded">SATILDI</span>}
                          {isPartiallySold && <span className="text-[10px] px-1.5 py-0.5 bg-amber-200 text-amber-800 rounded">KISMEN</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {new Date(t.date).toLocaleDateString('tr-TR')}
                    </td>
                    <td className={`px-6 py-4 text-right ${qtyClass}`}>
                      {isFullySold ? (
                        "0"
                      ) : isPartiallySold ? (
                        <div>
                           {t.quantity.toLocaleString('tr-TR')}
                           <span className="text-xs text-slate-400 block line-through">
                             {t.originalQuantity.toLocaleString('tr-TR')}
                           </span>
                        </div>
                      ) : (
                        t.quantity.toLocaleString('tr-TR')
                      )}
                    </td>
                    <td className="px-6 py-4 text-right text-slate-600">
                      {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.price)}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-emerald-600">
                      {isFullySold 
                        ? <span className="text-slate-400">-</span> 
                        : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.totalValue)
                      }
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={() => onRemove(t.id)}
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-200 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                        title="İşlemi Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* SELL HISTORY TABLE */}
      {activeTab === 'sell' && (
        <div className="overflow-x-auto flex-1 animate-fade-in">
           <div className="p-4 bg-red-50/50 border-b border-red-100 text-xs text-red-800 flex justify-between items-center">
              <span>Bu listede gerçekleşen satış işlemleri yer alır.</span>
              <span className="font-bold bg-red-100 px-2 py-1 rounded">{sellTransactions.length} Kayıt</span>
           </div>
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4">Hisse Kodu</th>
                <th className="px-6 py-4 text-right">Satılan Adet</th>
                <th className="px-6 py-4 text-right">Satış Fiyatı</th>
                <th className="px-6 py-4">Satış Tarihi</th>
                <th className="px-6 py-4 text-right">Toplam Tutar</th>
                <th className="px-6 py-4 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sellTransactions.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">Henüz satış işlemi yok.</td></tr>
              ) : sellTransactions.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-6 py-4 font-bold text-slate-800">
                    {t.stockCode}
                  </td>
                  <td className="px-6 py-4 text-right font-medium text-red-600">
                    -{t.quantity.toLocaleString('tr-TR')}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.price)}
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600">
                    {new Date(t.date).toLocaleDateString('tr-TR')}
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-slate-800">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.totalValue)}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button 
                      onClick={() => onRemoveSell(t.id)}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-200 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                      title="Satış Kaydını Sil"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PortfolioTable;

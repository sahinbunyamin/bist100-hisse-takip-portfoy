
import React, { useState, useEffect } from 'react';
import { PlusCircle, Search, Calendar, Hash, MinusCircle, TrendingUp, TrendingDown, AlertCircle, X } from 'lucide-react';
import { Transaction, Stock, BuyType } from '../types';

interface AddTransactionProps {
  onAdd: (transaction: Transaction) => void;
  onSell: (stockCode: string, quantity: number, price: number, date: string) => void;
  currentTransactions: Transaction[];
  allStocks: Stock[];
  onDefineStock: (stock: Stock) => void;
  prefill?: { stockCode: string; price?: number } | null;
  onPrefillConsumed?: () => void;
  onClose?: () => void;
}

const AddTransaction: React.FC<AddTransactionProps> = ({ onAdd, onSell, currentTransactions, allStocks, onDefineStock, prefill, onPrefillConsumed, onClose }) => {
  const [mode, setMode] = useState<'buy' | 'sell'>('buy');
  const [buyType, setBuyType] = useState<BuyType>('normal');
  
  const [selectedStock, setSelectedStock] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [price, setPrice] = useState<string>("");
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState("");
  
  // States for defining new stock
  const [isDefiningNew, setIsDefiningNew] = useState(false);
  const [newStockName, setNewStockName] = useState("");
  const [newStockSector, setNewStockSector] = useState("");

  useEffect(() => {
    if (prefill && prefill.stockCode) {
      setMode('buy');
      setBuyType('normal');
      setSelectedStock(prefill.stockCode);
      setSearchTerm('');
      setIsDefiningNew(false);
      if (prefill.price && prefill.price > 0) {
        setPrice(String(prefill.price));
      }
      onPrefillConsumed?.();
    }
  }, [prefill, onPrefillConsumed]);

  // Filter logic
  const filteredStocks = allStocks.filter(stock => 
    stock.code.includes(searchTerm.toUpperCase()) || 
    stock.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSelectStock = (code: string) => {
    setSelectedStock(code);
    setSearchTerm("");
    setIsDefiningNew(false);
  };

  const initDefineStock = () => {
    setSelectedStock(searchTerm.toUpperCase());
    setIsDefiningNew(true);
    setNewStockName("");
    setNewStockSector("");
    setSearchTerm("");
  };

  // Calculate max sellable for selected stock
  const getMaxSellable = () => {
    if (!selectedStock) return 0;
    return currentTransactions
      .filter(t => t.stockCode === selectedStock)
      .reduce((sum, t) => sum + t.quantity, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedStock || !quantity || !price || !date) {
      alert("Lütfen tüm alanları doldurun.");
      return;
    }

    if (isDefiningNew && (!newStockName || !newStockSector)) {
      alert("Lütfen yeni hisse için Şirket Adı ve Sektör bilgilerini girin.");
      return;
    }

    const qty = parseFloat(quantity);
    const prc = parseFloat(price);
    
    // Find or Create Stock Info
    let stockInfo = allStocks.find(s => s.code === selectedStock);
    
    // If it's a new stock, register it first
    if (!stockInfo && isDefiningNew) {
      stockInfo = {
        code: selectedStock,
        name: newStockName,
        sector: newStockSector
      };
      onDefineStock(stockInfo);
    } else if (!stockInfo) {
      // Fallback
      stockInfo = { code: selectedStock, name: selectedStock, sector: 'Diğer' };
    }

    if (mode === 'buy') {
      const uniqueId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      const newTransaction: Transaction = {
        id: uniqueId,
        stockCode: stockInfo.code,
        stockName: stockInfo.name,
        originalQuantity: qty,
        quantity: qty,
        price: prc,
        date: date,
        totalValue: qty * prc,
        buyType
      };

      onAdd(newTransaction);
    } else {
      // Sell Mode
      const max = getMaxSellable();
      if (qty > max) {
        alert(`Yetersiz bakiye! Toplam sahip olunan: ${max} Lot`);
        return;
      }
      onSell(stockInfo.code, qty, prc, date);
    }
    
    // Reset form
    setQuantity("");
    setPrice("");
    setBuyType('normal');
    setSelectedStock("");
    setSearchTerm("");
    setIsDefiningNew(false);
    setNewStockName("");
    setNewStockSector("");
    onClose?.();
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Tabs */}
      <div className="flex items-center border-b border-slate-100">
        <button
          type="button"
          onClick={() => setMode('buy')}
          className={`flex-1 py-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
            mode === 'buy' ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600' : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          <TrendingUp className="w-4 h-4" /> Hisse Alış
        </button>
        <button
          type="button"
          onClick={() => setMode('sell')}
          className={`flex-1 py-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
            mode === 'sell' ? 'bg-red-50 text-red-600 border-b-2 border-red-600' : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          <TrendingDown className="w-4 h-4" /> Hisse Satış
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-4 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
            title="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-6">
        <div className="flex items-center gap-2 mb-6 pb-2 border-b border-slate-100">
          {mode === 'buy' ? (
            <PlusCircle className="text-blue-600 w-6 h-6" />
          ) : (
            <MinusCircle className="text-red-600 w-6 h-6" />
          )}
          <h2 className="text-xl font-bold text-slate-800">
            {mode === 'buy' ? 'Yeni Alım İşlemi' : 'Satış İşlemi (FIFO)'}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Stock Selection */}
          <div className="relative">
            <label className="block text-sm font-medium text-slate-700 mb-1">Hisse Senedi / Kod</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input 
                type="text"
                placeholder={selectedStock ? selectedStock : "Hisse ara veya yeni kod yaz..."}
                className={`w-full pl-10 pr-4 py-2 border rounded-lg outline-none transition-all uppercase ${
                   selectedStock ? 'bg-blue-50 border-blue-200 text-blue-800 font-bold' : 'border-slate-300 focus:ring-2 focus:ring-blue-500'
                }`}
                value={selectedStock ? selectedStock : searchTerm}
                onChange={(e) => {
                  if (selectedStock) {
                    setSelectedStock(""); // Clear selection to search again
                    setIsDefiningNew(false);
                    setSearchTerm("");
                  } else {
                    setSearchTerm(e.target.value);
                  }
                }}
                readOnly={!!selectedStock}
              />
              {selectedStock && (
                <button 
                  type="button"
                  onClick={() => { setSelectedStock(""); setIsDefiningNew(false); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-500 text-xs"
                >
                  Değiştir
                </button>
              )}
            </div>
            
            {/* Autocomplete / Add New Dropdown */}
            {searchTerm && !selectedStock && (
              <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                {filteredStocks.map(stock => (
                  <div 
                    key={stock.code}
                    className="px-4 py-2 hover:bg-blue-50 cursor-pointer flex justify-between items-center group"
                    onClick={() => handleSelectStock(stock.code)}
                  >
                    <div>
                      <span className="font-bold text-slate-800">{stock.code}</span>
                      <span className="ml-2 text-xs text-slate-500 group-hover:text-blue-600">{stock.name}</span>
                    </div>
                    <span className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-600">{stock.sector}</span>
                  </div>
                ))}
                
                {/* Always show "Add New" option if there is a search term */}
                <div 
                  className="px-4 py-3 bg-slate-50 hover:bg-blue-100 cursor-pointer border-t border-slate-100 flex items-center gap-2 text-blue-700 font-medium"
                  onClick={initDefineStock}
                >
                  <PlusCircle className="w-4 h-4" />
                  "{searchTerm.toUpperCase()}" Yeni Hisse Olarak Ekle
                </div>
              </div>
            )}
          </div>

          {/* New Stock Definition Inputs */}
          {isDefiningNew && (
            <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 space-y-4 animate-fade-in">
              <div className="flex items-start gap-2 text-blue-800 text-xs mb-2">
                <AlertCircle className="w-4 h-4 mt-0.5" />
                <span>Bu hisse kodu sistemde kayıtlı değil. Lütfen detayları girerek tanımlayın.</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                   <label className="block text-xs font-semibold text-slate-600 mb-1">Şirket Adı</label>
                   <input 
                     type="text" 
                     required
                     className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                     placeholder="Örn: Apple Inc."
                     value={newStockName}
                     onChange={e => setNewStockName(e.target.value)}
                   />
                </div>
                <div>
                   <label className="block text-xs font-semibold text-slate-600 mb-1">Sektör</label>
                   <input 
                     type="text" 
                     required
                     className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                     placeholder="Örn: Teknoloji"
                     value={newStockSector}
                     onChange={e => setNewStockSector(e.target.value)}
                   />
                </div>
              </div>
            </div>
          )}

          {mode === 'buy' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Alım Türü</label>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: 'normal', label: 'Normal' },
                  { id: 'bedelsiz', label: 'Bedelsiz' },
                  { id: 'bedelli', label: 'Bedelli' },
                  { id: 'halka_arz', label: 'Halka Arz' },
                  { id: 'temettu', label: 'Temettü' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const next = opt.id as BuyType;
                      setBuyType(next);
                      if (next === 'bedelsiz') setPrice('0');
                      else if (next === 'bedelli' && (!price || price === '0')) setPrice('1');
                      else if (price === '0') setPrice('');
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                      buyType === opt.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            {/* Quantity */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Adet (Lot)</label>
              <div className="relative">
                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input 
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0"
                  className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
            </div>

            {/* Price */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {mode === 'buy' ? 'Alış Fiyatı (TL)' : 'Satış Fiyatı (TL)'}
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-bold">₺</span>
                <input 
                  type="number"
                  min={mode === 'buy' && buyType === 'bedelsiz' ? '0' : '0.01'}
                  step="0.01"
                  placeholder="0.00"
                  readOnly={mode === 'buy' && buyType === 'bedelsiz'}
                  className={`w-full pl-8 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none ${
                    mode === 'buy' && buyType === 'bedelsiz' ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">İşlem Tarihi</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input 
                type="date"
                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-slate-600"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          {/* Total Preview */}
          <div className={`p-3 rounded-lg flex justify-between items-center text-sm ${mode === 'buy' ? 'bg-blue-50' : 'bg-red-50'}`}>
            <span className={mode === 'buy' ? 'text-blue-800' : 'text-red-800'}>
              {mode === 'buy' ? 'Ödenecek Tutar:' : 'Tahsil Edilecek:'}
            </span>
            <span className={`font-bold text-lg ${mode === 'buy' ? 'text-blue-900' : 'text-red-900'}`}>
              {quantity && price ? 
                new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(parseFloat(quantity) * parseFloat(price)) 
                : '₺0,00'}
            </span>
          </div>

          {mode === 'sell' && selectedStock && (
            <div className="text-xs text-right text-slate-500">
               Mevcut Satılabilir Bakiye: <strong>{getMaxSellable()}</strong>
            </div>
          )}

          <button 
            type="submit"
            className={`w-full font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all active:scale-[0.98] text-white ${
              mode === 'buy' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {mode === 'buy' ? 'Portföye Ekle' : 'Hisse Satış Yap'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddTransaction;

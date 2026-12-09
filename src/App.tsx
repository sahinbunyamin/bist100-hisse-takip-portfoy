
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { LayoutDashboard, Wallet, Info, Download, Upload, FileJson, ClipboardList, PieChart, List, MinusCircle, PlusCircle, RefreshCw, Database, Sun, Moon, Eye } from 'lucide-react';
import AddTransaction from './components/AddTransaction';
import PortfolioTable from './components/PortfolioTable';
import GeminiAnalysis from './components/GeminiAnalysis';
import PasteImportModal from './components/PasteImportModal';
import PortfolioSummaryPage from './components/PortfolioSummaryPage';
import WatchlistPage from './components/WatchlistPage';
import { Transaction, SellTransaction, Stock, FxRates, WatchlistItem } from './types';
import { BIST_STOCKS } from './data/stocks';

const readJsonStorage = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const App: React.FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const parsed = readJsonStorage<any[]>('portfolio_transactions', []);
    return Array.isArray(parsed)
      ? parsed.map((t: any) => ({
          ...t,
          originalQuantity: t.originalQuantity !== undefined ? t.originalQuantity : t.quantity,
        }))
      : [];
  });
  const [sellHistory, setSellHistory] = useState<SellTransaction[]>(() =>
    readJsonStorage<SellTransaction[]>('portfolio_sell_history', [])
  );

  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteModalMode, setPasteModalMode] = useState<'transaction' | 'sell-transaction'>('transaction');

  const [currentView, setCurrentView] = useState<'transactions' | 'summary' | 'watchlist'>('transactions');
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    readJsonStorage<WatchlistItem[]>('portfolio_watchlist', [])
  );
  const hasLoadedWatchlistRef = useRef(false);
  const [prefillBuy, setPrefillBuy] = useState<{ stockCode: string; price?: number } | null>(null);

  // Custom Stocks State
  const [customStocks, setCustomStocks] = useState<Stock[]>(() =>
    readJsonStorage<Stock[]>('portfolio_custom_stocks', [])
  );

  // Theme state ('dark' | 'light') - defaults to dark for eye comfort
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('bist_theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('bist_theme', theme);
  }, [theme]);

  // State for storing manually or automatically fetched market prices { "THYAO": 250.50 }
  const [marketPrices, setMarketPrices] = useState<Record<string, number>>(() =>
    readJsonStorage<Record<string, number>>('portfolio_market_prices', {})
  );
  const [fxRates, setFxRates] = useState<FxRates>(() =>
    readJsonStorage<FxRates>('portfolio_fx_rates', { usdTry: 35.0, gramGoldTry: 3000.0 })
  );
  const [isFetchingPrices, setIsFetchingPrices] = useState(false);
  const [priceFetchStatus, setPriceFetchStatus] = useState<string | null>(null);
  const hasLoadedDiskRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFetchLivePrices = async () => {
    const activeCodes = Array.from(
      new Set(transactions.filter(t => t.quantity > 0).map(t => t.stockCode))
    );
    const targetCodes = activeCodes.length > 0 ? activeCodes : ['EREGL', 'THYAO', 'SASA', 'TUPRS', 'SISE', 'AKBNK'];

    setIsFetchingPrices(true);
    setPriceFetchStatus(null);
    try {
      const res = await fetch(`/api/bist-prices?symbols=${encodeURIComponent(targetCodes.join(','))}`);
      const json = await res.json();
      if (!json.ok) {
        setPriceFetchStatus('Fiyatlar alınamadı: ' + (json.error || 'Bilinmeyen hata'));
        return;
      }
      const nextPrices: Record<string, number> = { ...marketPrices };
      let updatedCount = 0;
      Object.entries(json.prices || {}).forEach(([sym, info]: [string, any]) => {
        if (info && typeof info.price === 'number' && info.price > 0) {
          nextPrices[sym] = info.price;
          updatedCount++;
        }
      });
      setMarketPrices(nextPrices);
      localStorage.setItem('portfolio_market_prices', JSON.stringify(nextPrices));

      let fxMsg = '';
      if (json.fx && (json.fx.usdTry || json.fx.gramGoldTry)) {
        const nextFx: FxRates = {
          usdTry: json.fx.usdTry || fxRates.usdTry,
          gramGoldTry: json.fx.gramGoldTry || fxRates.gramGoldTry,
        };
        setFxRates(nextFx);
        localStorage.setItem('portfolio_fx_rates', JSON.stringify(nextFx));
        fxMsg = ` | USD: ${nextFx.usdTry.toFixed(2)} TL, Gram Altın: ${nextFx.gramGoldTry.toFixed(0)} TL`;
      }

      setPriceFetchStatus(`${updatedCount} hissenin güncel BIST fiyatı yenilendi.${fxMsg}`);
    } catch (e) {
      setPriceFetchStatus('Canlı fiyat servisine bağlanılamadı (npm run dev / preview gerekli).');
    } finally {
      setIsFetchingPrices(false);
    }
  };

  const handleLoadSamplePortfolio = async () => {
    try {
      const res = await fetch('/sample_portfolio.json');
      if (!res.ok) throw new Error('Örnek dosya bulunamadı');
      const parsedData = await res.json();
      if (parsedData.transactions) {
        setTransactions(parsedData.transactions);
        setSellHistory(parsedData.sellHistory || []);
        if (parsedData.customStocks) setCustomStocks(parsedData.customStocks);
        if (parsedData.marketPrices) setMarketPrices(parsedData.marketPrices);
        localStorage.setItem('portfolio_transactions', JSON.stringify(parsedData.transactions));
        localStorage.setItem('portfolio_sell_history', JSON.stringify(parsedData.sellHistory || []));
        localStorage.setItem('portfolio_custom_stocks', JSON.stringify(parsedData.customStocks || []));
        localStorage.setItem('portfolio_market_prices', JSON.stringify(parsedData.marketPrices || {}));
        if (parsedData.historicalData) {
          Object.entries(parsedData.historicalData).forEach(([stockCode, data]) => {
            localStorage.setItem(`history_prices_${stockCode}`, JSON.stringify(data));
          });
        }
        setPriceFetchStatus('Örnek BIST100 portföyü başarıyla yüklendi.');
      }
    } catch (e) {
      alert('Örnek portföy yüklenemedi.');
    }
  };
  
  // On startup, sync from local disk backup (data/portfolio.json) if localStorage is empty or outdated
  useEffect(() => {
    const hydrateFromDisk = async () => {
      try {
        const res = await fetch('/api/portfolio');
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.exists && json.data && Array.isArray(json.data.transactions)) {
            const d = json.data;
            const localIsEmpty = transactions.length === 0 && sellHistory.length === 0;
            const diskHasMore = d.transactions.length > transactions.length || (d.sellHistory || []).length > sellHistory.length;
            if (localIsEmpty || diskHasMore) {
              setTransactions(d.transactions);
              setSellHistory(d.sellHistory || []);
              if (d.customStocks) setCustomStocks(d.customStocks);
              if (d.marketPrices) setMarketPrices(d.marketPrices);
              if (d.fxRates) setFxRates(d.fxRates);
              if (d.historicalData) {
                Object.entries(d.historicalData).forEach(([sc, hData]) => {
                  localStorage.setItem(`history_prices_${sc}`, JSON.stringify(hData));
                });
              }
            }
          }
        }
      } catch {
        // Disk backup optional (e.g. static hosting)
      } finally {
        hasLoadedDiskRef.current = true;
      }

      // Refresh live USD/TRY & Gram Gold (TRY) from Yahoo Finance on startup
      try {
        const fxRes = await fetch('/api/bist-prices?fxOnly=1');
        if (fxRes.ok) {
          const fxJson = await fxRes.json();
          if (fxJson.ok && fxJson.fx && (fxJson.fx.usdTry || fxJson.fx.gramGoldTry)) {
            setFxRates(prev => {
              const nextUsd = fxJson.fx.usdTry || prev.usdTry;
              const nextGold = fxJson.fx.gramGoldTry || prev.gramGoldTry;
              if (nextUsd === prev.usdTry && nextGold === prev.gramGoldTry) return prev;
              return { usdTry: nextUsd, gramGoldTry: nextGold };
            });
          }
        }
      } catch {
        // Optional live FX fetch on startup
      }
    };
    hydrateFromDisk();
  }, []);

  // Load & sync Watchlist (data/watchlist.json)
  useEffect(() => {
    const loadWatchlist = async () => {
      try {
        const res = await fetch('/api/watchlist');
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.exists && Array.isArray(json.items)) {
            if (json.items.length > 0 || watchlist.length === 0) {
              setWatchlist(json.items);
            }
          }
        }
      } catch {
      } finally {
        hasLoadedWatchlistRef.current = true;
      }
    };
    loadWatchlist();
  }, []);

  useEffect(() => {
    localStorage.setItem('portfolio_watchlist', JSON.stringify(watchlist));
    if (!hasLoadedWatchlistRef.current) return;
    const timer = setTimeout(() => {
      fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: watchlist }),
      }).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [watchlist]);

  // Save to localStorage + local disk JSON (data/portfolio.json)
  useEffect(() => {
    localStorage.setItem('portfolio_transactions', JSON.stringify(transactions));
    localStorage.setItem('portfolio_sell_history', JSON.stringify(sellHistory));
    localStorage.setItem('portfolio_market_prices', JSON.stringify(marketPrices));
    localStorage.setItem('portfolio_fx_rates', JSON.stringify(fxRates));
    localStorage.setItem('portfolio_custom_stocks', JSON.stringify(customStocks));

    if (!hasLoadedDiskRef.current) return;

    const timer = setTimeout(() => {
      const historicalData: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('history_prices_')) {
          const stockCode = key.replace('history_prices_', '');
          try {
            historicalData[stockCode] = JSON.parse(localStorage.getItem(key) || '[]');
          } catch {}
        }
      }
      fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: '2.2-excel-sync',
          date: new Date().toISOString(),
          transactions,
          sellHistory,
          customStocks,
          marketPrices,
          fxRates,
          historicalData,
        }),
      }).catch(() => {});
    }, 350);

    return () => clearTimeout(timer);
  }, [transactions, sellHistory, marketPrices, fxRates, customStocks]);

  const handlePriceChange = (stockCode: string, price: number) => {
    setMarketPrices(prev => ({
      ...prev,
      [stockCode]: price
    }));
  };

  const handleBulkPriceChange = (newPrices: Record<string, number>) => {
    setMarketPrices(prev => ({
      ...prev,
      ...newPrices
    }));
    alert(`${Object.keys(newPrices).length} adet hissenin fiyatı güncellendi.`);
  };

  // Combine default BIST stocks with user custom stocks
  const allStocks = useMemo(() => {
    return [...BIST_STOCKS, ...customStocks].sort((a, b) => a.code.localeCompare(b.code));
  }, [customStocks]);

  const handleDefineStock = (newStock: Stock) => {
    // Check if exists
    if (!allStocks.find(s => s.code === newStock.code)) {
      setCustomStocks(prev => [...prev, newStock]);
    }
  };

  // Sorting Logic for Buys
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      if (dateB !== dateA) return dateB - dateA;
      return b.id.localeCompare(a.id);
    });
  }, [transactions]);

  // Sorting Logic for Sales
  const sortedSellHistory = useMemo(() => {
    return [...sellHistory].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return dateB - dateA;
    });
  }, [sellHistory]);

  const handleAddTransaction = (transaction: Transaction) => {
    const newTrans = { ...transaction, originalQuantity: transaction.quantity };
    setTransactions(prev => [newTrans, ...prev]);
  };

  const handleSellTransaction = (stockCode: string, sellQuantity: number, sellPrice: number, sellDate: string) => {
    let remainingToSell = sellQuantity;
    const updatedTransactions = transactions.map(t => ({...t}));
    
    const candidates = updatedTransactions
      .filter(t => t.stockCode === stockCode && t.quantity > 0)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    if (candidates.length === 0) {
      alert("Satılacak hisse bulunamadı veya bakiyeniz 0.");
      return;
    }

    const totalAvailable = candidates.reduce((sum, t) => sum + t.quantity, 0);
    if (remainingToSell > totalAvailable) {
      alert(`Yetersiz bakiye. Mevcut: ${totalAvailable}, Satılmak istenen: ${remainingToSell}`);
      return;
    }

    // Record the sale
    const newSale: SellTransaction = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      stockCode,
      quantity: sellQuantity,
      price: sellPrice,
      date: sellDate,
      totalValue: sellQuantity * sellPrice
    };
    setSellHistory(prev => [newSale, ...prev]);

    // Deduct from portfolio (FIFO)
    for (const candidate of candidates) {
      if (remainingToSell <= 0) break;
      const deduction = Math.min(candidate.quantity, remainingToSell);
      const targetIndex = updatedTransactions.findIndex(t => t.id === candidate.id);
      
      if (targetIndex !== -1) {
        updatedTransactions[targetIndex].quantity -= deduction;
        updatedTransactions[targetIndex].totalValue = updatedTransactions[targetIndex].quantity * updatedTransactions[targetIndex].price;
        remainingToSell -= deduction;
      }
    }
    setTransactions(updatedTransactions);
    alert("Satış işlemi gerçekleşti ve Satış Geçmişine kaydedildi.");
  };

  const handleRemoveTransaction = (id: string) => {
    if (window.confirm("Bu alım işlemini silmek istediğinize emin misiniz?")) {
      setTransactions(prev => prev.filter(t => t.id !== id));
    }
  };

  const handleRemoveSellTransaction = (id: string) => {
    if (window.confirm("Bu satış kaydını silmek istediğinize emin misiniz? (Not: Bu işlem portföy bakiyesini geri yüklemez, sadece geçmiş kaydını siler.)")) {
      setSellHistory(prev => prev.filter(t => t.id !== id));
    }
  };

  const handleBulkImport = (newTransactions: Transaction[]) => {
    const withOriginalQty = newTransactions.map(t => ({ ...t, originalQuantity: t.quantity }));
    setTransactions(prev => [...withOriginalQty, ...prev]);
    alert(`${newTransactions.length} adet alış işlemi başarıyla eklendi.`);
  };

  const handleBulkSellImport = (importedSales: SellTransaction[]) => {
    let currentPortfolio = [...transactions];
    const newSalesHistory = [...sellHistory];
    let processedCount = 0;

    importedSales.forEach(sale => {
      // Add to history list immediately
      newSalesHistory.push(sale);
      processedCount++;

      // Try to deduct from portfolio FIFO style
      let remainingToSell = sale.quantity;
      
      const candidates = currentPortfolio
        .filter(t => t.stockCode === sale.stockCode && t.quantity > 0)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      for (const candidate of candidates) {
        if (remainingToSell <= 0) break;
        
        const deduction = Math.min(candidate.quantity, remainingToSell);
        const targetIndex = currentPortfolio.findIndex(p => p.id === candidate.id);
        
        if (targetIndex !== -1) {
          currentPortfolio[targetIndex].quantity -= deduction;
          currentPortfolio[targetIndex].totalValue = currentPortfolio[targetIndex].quantity * currentPortfolio[targetIndex].price;
          remainingToSell -= deduction;
        }
      }
    });

    setTransactions(currentPortfolio);
    setSellHistory(newSalesHistory);
    alert(`${processedCount} adet satış işlemi aktarıldı ve portföyden düşüldü.`);
  };

  const exportData = async () => {
    const localHistorical: Record<string, any> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('history_prices_')) {
        const stockCode = key.replace('history_prices_', '');
        try {
          localHistorical[stockCode] = JSON.parse(localStorage.getItem(key) || '[]');
        } catch { }
      }
    }

    let exportObj: any = {
      version: '3.0-full',
      date: new Date().toISOString(),
      transactions,
      sellHistory,
      customStocks,
      marketPrices,
      fxRates,
      watchlist,
      historicalData: localHistorical,
    };

    try {
      const res = await fetch('/api/full-backup');
      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.backup) {
          exportObj = {
            ...json.backup,
            transactions,
            sellHistory,
            customStocks,
            marketPrices,
            fxRates,
            watchlist,
            historicalData: { ...(json.backup.historicalData || {}), ...localHistorical },
          };
        }
      }
    } catch { }

    const dataStr = JSON.stringify(exportObj, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    link.download = `BIST_Tam_Yedek_${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const triggerImport = () => fileInputRef.current?.click();

  const importData = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsedData = JSON.parse(content);

        if (!window.confirm("Mevcut veriler silinip yedek dosyasındaki veriler yüklenecek. Onaylıyor musunuz?")) {
          return;
        }

        // 1. Eski Dizi Formatı (Legacy Portfolio Array)
        if (Array.isArray(parsedData)) {
          if (parsedData.length > 0 && parsedData[0].stockCode) {
            const migrated = parsedData.map((t: any) => ({
              ...t,
              originalQuantity: t.originalQuantity !== undefined ? t.originalQuantity : t.quantity,
            }));
            setTransactions(migrated);
            setSellHistory([]);
            localStorage.setItem('portfolio_transactions', JSON.stringify(migrated));
            localStorage.setItem('portfolio_sell_history', JSON.stringify([]));
            setPriceFetchStatus(`Eski format yedekten ${migrated.length} işlem başarıyla geri yüklendi.`);
          } else {
            alert("Seçilen JSON dosyası portföy işlemleri içermiyor (tek hisse tarihçe dosyasıysa Hisse Detay ekranından yükleyin).");
          }
          return;
        }

        // 2. Tam Yedek Formatı (v2.0 & v3.0-full)
        if (parsedData && Array.isArray(parsedData.transactions)) {
          const nextTx = parsedData.transactions.map((t: any) => ({
            ...t,
            originalQuantity: t.originalQuantity !== undefined ? t.originalQuantity : t.quantity,
          }));
          const nextSales = parsedData.sellHistory || [];
          const nextCustom = parsedData.customStocks || [];
          const nextPrices = parsedData.marketPrices || {};
          const nextFx = parsedData.fxRates || fxRates;
          const nextWatchlist = Array.isArray(parsedData.watchlist) ? parsedData.watchlist : watchlist;

          setTransactions(nextTx);
          setSellHistory(nextSales);
          setCustomStocks(nextCustom);
          setMarketPrices(nextPrices);
          setFxRates(nextFx);
          if (Array.isArray(parsedData.watchlist)) {
            setWatchlist(nextWatchlist);
            localStorage.setItem('portfolio_watchlist', JSON.stringify(nextWatchlist));
          }

          localStorage.setItem('portfolio_transactions', JSON.stringify(nextTx));
          localStorage.setItem('portfolio_sell_history', JSON.stringify(nextSales));
          localStorage.setItem('portfolio_custom_stocks', JSON.stringify(nextCustom));
          localStorage.setItem('portfolio_market_prices', JSON.stringify(nextPrices));
          localStorage.setItem('portfolio_fx_rates', JSON.stringify(nextFx));

          if (parsedData.historicalData) {
            Object.entries(parsedData.historicalData).forEach(([stockCode, data]) => {
              localStorage.setItem(`history_prices_${stockCode}`, JSON.stringify(data));
            });
          }

          if (parsedData.splits && typeof parsedData.splits === 'object') {
            Object.entries(parsedData.splits).forEach(([sc, sp]) => {
              localStorage.setItem(`splits_${sc}`, JSON.stringify(sp));
            });
          }

          try {
            await fetch('/api/full-backup', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...parsedData,
                transactions: nextTx,
                sellHistory: nextSales,
                customStocks: nextCustom,
                marketPrices: nextPrices,
                fxRates: nextFx,
                watchlist: nextWatchlist,
              }),
            });
          } catch { }

          setPriceFetchStatus(
            `Tam yedek başarıyla geri yüklendi: ${nextTx.length} alış, ${nextSales.length} satış` +
            (Array.isArray(parsedData.watchlist) ? `, ${nextWatchlist.length} takip hissesi.` : '.')
          );
        } else {
          alert("Yedek dosyası tanınan bir portföy formatında değil.");
        }
      } catch (error) {
        console.error(error);
        alert("Dosya okunamadı veya format hatalı.");
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  // Stats Calculations
  const uniqueActiveStocksCount = new Set(
    transactions.filter(t => t.quantity > 0).map(t => t.stockCode)
  ).size;

  const buyCount = transactions.length;
  const sellCount = sellHistory.length;
  const totalLots = transactions.reduce((sum, t) => sum + t.quantity, 0);
  const totalPortfolioValue = transactions.reduce((sum, t) => {
    if (t.quantity === 0) return sum;
    const marketPrice = marketPrices[t.stockCode];
    return sum + (marketPrice ? (t.quantity * marketPrice) : t.totalValue);
  }, 0);


  return (
    <div className="min-h-screen pb-12 bg-slate-50">
      <PasteImportModal 
        isOpen={isPasteModalOpen} 
        onClose={() => setIsPasteModalOpen(false)} 
        onImport={handleBulkImport}
        onImportSales={handleBulkSellImport}
        mode={pasteModalMode}
      />

      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="bg-blue-600 p-2 rounded-lg shadow-blue-200 shadow-md">
                <LayoutDashboard className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-800 tracking-tight">BIST Takip</h1>
                <p className="text-[10px] text-slate-500 font-bold tracking-wider">PORTFÖY YÖNETİMİ</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="hidden lg:flex items-center gap-2 mr-4">
                
                {/* Buy Import Button */}
                <button
                  onClick={() => {
                    setPasteModalMode('transaction');
                    setIsPasteModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>Excel'den Alış İşlemi Yapıştır</span>
                </button>

                {/* Sell Import Button */}
                <button
                  onClick={() => {
                    setPasteModalMode('sell-transaction');
                    setIsPasteModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors"
                >
                  <MinusCircle className="w-3 h-3" />
                  <span>Excel'den Satış İşlemi Yapıştır</span>
                </button>

                <div className="h-6 w-px bg-slate-200 mx-2"></div>

                <button
                  onClick={handleFetchLivePrices}
                  disabled={isFetchingPrices}
                  title="Yahoo Finance üzerinden portföydeki hisselerin güncel BIST fiyatlarını çeker"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isFetchingPrices ? 'animate-spin' : ''}`} />
                  <span>{isFetchingPrices ? 'Güncelleniyor...' : 'Canlı Fiyatlar'}</span>
                </button>

                {transactions.length === 0 && (
                  <button
                    onClick={handleLoadSamplePortfolio}
                    title="Hazır BIST100 örnek portföyünü yükler"
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Örnek Portföy</span>
                  </button>
                )}

                <button 
                  onClick={exportData}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  <Download className="w-3 h-3" />
                  <span>Yedekle</span>
                </button>
                <button 
                  onClick={triggerImport}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Yükle</span>
                </button>
                <input type="file" ref={fileInputRef} onChange={importData} accept=".json" className="hidden" />
              </div>

              <button
                onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
                title={theme === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Açık</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-700" />
                    <span>Koyu</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {priceFetchStatus && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium flex items-center justify-between">
            <span>{priceFetchStatus}</span>
            <button onClick={() => setPriceFetchStatus(null)} className="text-blue-600 hover:text-blue-900 font-bold ml-4">✕</button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Sidebar */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Menu Navigation */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
               <button 
                 onClick={() => setCurrentView('transactions')}
                 className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${
                   currentView === 'transactions' ? 'bg-blue-50 text-blue-600 border-l-4 border-blue-600' : 'text-slate-600 hover:bg-slate-50'
                 }`}
               >
                 <List className="w-4 h-4" /> İşlem Listesi
               </button>
               <button 
                 onClick={() => setCurrentView('summary')}
                 className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${
                   currentView === 'summary' ? 'bg-blue-50 text-blue-600 border-l-4 border-blue-600' : 'text-slate-600 hover:bg-slate-50'
                 }`}
               >
                 <PieChart className="w-4 h-4" /> Özet Tablo
               </button>
               <button 
                 onClick={() => setCurrentView('watchlist')}
                 className={`w-full flex items-center justify-between px-4 py-3 text-sm font-semibold transition-colors ${
                   currentView === 'watchlist' ? 'bg-blue-50 text-blue-600 border-l-4 border-blue-600' : 'text-slate-600 hover:bg-slate-50'
                 }`}
               >
                 <span className="flex items-center gap-3"><Eye className="w-4 h-4" /> Takip Listem</span>
                 {watchlist.length > 0 && (
                   <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold">
                     {watchlist.length}
                   </span>
                 )}
               </button>
            </div>

            {/* Portfolio Card */}
            <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-2xl p-6 text-white shadow-xl shadow-indigo-200">
              <h3 className="font-semibold text-indigo-100 mb-6 flex items-center gap-2">
                <Wallet className="w-5 h-5" /> Portföy Özeti
              </h3>
              <div className="space-y-4">
                
                {/* 1. Portföydeki hisse adedi */}
                <div className="flex justify-between items-center border-b border-indigo-500/50 pb-3">
                  <span className="text-indigo-200 text-xs font-medium">Portföydeki hisse adedi</span>
                  <span className="font-bold text-lg">{uniqueActiveStocksCount}</span>
                </div>

                {/* 2. İşlem adedi - alış/satış */}
                <div className="flex justify-between items-center border-b border-indigo-500/50 pb-3">
                  <span className="text-indigo-200 text-xs font-medium">İşlem (Alış / Satış)</span>
                  <span className="font-bold text-lg">{buyCount} <span className="text-indigo-400">/</span> {sellCount}</span>
                </div>

                {/* 3. Toplam lot adedi */}
                <div className="flex justify-between items-center border-b border-indigo-500/50 pb-3">
                  <span className="text-indigo-200 text-xs font-medium">Toplam lot adedi</span>
                  <span className="font-bold text-lg">{totalLots.toLocaleString('tr-TR')}</span>
                </div>

                {/* 4. Portföy değeri */}
                <div>
                  <span className="text-indigo-200 text-xs block mb-1 font-medium">Portföy değeri</span>
                  <span className="font-bold text-2xl tracking-tight text-white block">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 }).format(totalPortfolioValue)}
                  </span>
                  <div className="mt-2.5 pt-2.5 border-t border-indigo-500/40 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center text-indigo-100">
                      <span className="text-indigo-200">
                        USD <span className="opacity-70 text-[10px]">({fxRates.usdTry.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺)</span>
                      </span>
                      <span className="font-semibold">
                        ${(fxRates.usdTry > 0 ? totalPortfolioValue / fxRates.usdTry : 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-indigo-100">
                      <span className="text-indigo-200">
                        Altın (AU) <span className="opacity-70 text-[10px]">({fxRates.gramGoldTry.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺/gr)</span>
                      </span>
                      <span className="font-semibold text-amber-200">
                        {(fxRates.gramGoldTry > 0 ? totalPortfolioValue / fxRates.gramGoldTry : 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} gr
                      </span>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex gap-3 shadow-sm">
              <FileJson className="w-5 h-5 flex-shrink-0 text-blue-600 mt-0.5" />
              <div className="text-xs text-blue-800">
                <p className="font-semibold mb-1">Veri Güvenliği</p>
                <p className="opacity-90 leading-relaxed">
                  Veriler tarayıcıdadır. Fiyatları özet sayfasında güncelleyerek anlık değerleri görebilirsiniz.
                </p>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-9 space-y-8">
            
            {currentView === 'transactions' ? (
              <>
                 <AddTransaction 
                  onAdd={handleAddTransaction} 
                  onSell={handleSellTransaction}
                  currentTransactions={transactions}
                  allStocks={allStocks}
                  onDefineStock={handleDefineStock}
                  prefill={prefillBuy}
                  onPrefillConsumed={() => setPrefillBuy(null)}
                />
                <PortfolioTable 
                  transactions={sortedTransactions} 
                  sellTransactions={sortedSellHistory}
                  onRemove={handleRemoveTransaction} 
                  onRemoveSell={handleRemoveSellTransaction}
                />
                <GeminiAnalysis transactions={sortedTransactions} />
              </>
            ) : currentView === 'watchlist' ? (
              <WatchlistPage
                items={watchlist}
                allStocks={allStocks}
                transactions={transactions}
                marketPrices={marketPrices}
                onAdd={(item) => setWatchlist(prev => [item, ...prev])}
                onUpdate={(code, patch) =>
                  setWatchlist(prev => prev.map(w => (w.code === code ? { ...w, ...patch } : w)))
                }
                onRemove={(code) => setWatchlist(prev => prev.filter(w => w.code !== code))}
                onBulkPriceChange={handleBulkPriceChange}
                onBuyFromWatchlist={(stockCode, price) => {
                  setPrefillBuy({ stockCode, price });
                  setCurrentView('transactions');
                }}
              />
            ) : (
              <PortfolioSummaryPage 
                transactions={transactions} 
                sellHistory={sellHistory}
                marketPrices={marketPrices}
                fxRates={fxRates}
                onFxChange={setFxRates}
                onPriceChange={handlePriceChange}
                onBulkPriceChange={handleBulkPriceChange}
                onAddTransaction={handleAddTransaction}
              />
            )}

          </div>

        </div>
      </main>
    </div>
  );
};

export default App;

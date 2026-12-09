
import React, { useMemo, useState } from 'react';
import { Trash2, TrendingUp, Wallet, History, Eye, Pencil, X, PlusCircle, Search, RotateCcw, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { Transaction, SellTransaction, BuyType } from '../types';
import { BIST_STOCKS } from '../data/stocks';

const STOCK_NAME_MAP: Record<string, string> = BIST_STOCKS.reduce((acc, s) => {
  acc[s.code] = s.name;
  return acc;
}, {} as Record<string, string>);

const resolveCompanyName = (t: Transaction): string | null => {
  const raw = (t.stockName || '').trim();
  if (raw && raw.toUpperCase() !== t.stockCode.trim().toUpperCase()) return raw;
  return STOCK_NAME_MAP[t.stockCode] || null;
};

interface PortfolioTableProps {
  transactions: Transaction[];
  sellTransactions: SellTransaction[];
  onRemove: (id: string) => void;
  onRemoveSell: (id: string) => void;
  onUpdate?: (updated: Transaction) => void;
  onUpdateSell?: (updated: SellTransaction) => void;
  onOpenNewTransaction?: () => void;
}

type ModalState =
  | { kind: 'buy'; mode: 'detail' | 'edit' | 'delete'; item: Transaction }
  | { kind: 'sell'; mode: 'detail' | 'edit' | 'delete'; item: SellTransaction }
  | null;

const BUY_TYPE_LABELS: Record<BuyType, string> = {
  normal: 'Normal Alım',
  bedelsiz: 'Bedelsiz',
  bedelli: 'Bedelli',
  halka_arz: 'Halka Arz',
  temettu: 'Temettü',
};

const computeSellMetrics = (t: SellTransaction) => {
  const hasPL = typeof t.profitLoss === 'number' && Number.isFinite(t.profitLoss);
  const pl = hasPL ? t.profitLoss : 0;
  const buyCostTotal = hasPL ? Math.max(0, t.totalValue - pl) : null;
  const buyUnitPrice = buyCostTotal !== null && t.quantity > 0 ? buyCostTotal / t.quantity : null;
  const plPct = buyCostTotal !== null && buyCostTotal > 0.005 ? (pl / buyCostTotal) * 100 : null;
  const isBedelsizSale = buyCostTotal !== null && buyCostTotal <= 0.005 && t.totalValue > 0;
  return { hasPL, pl, buyUnitPrice, plPct, isBedelsizSale };
};

const resolveBuyType = (t: Transaction): BuyType => {
  if (t.buyType) return t.buyType;
  if (t.price === 0) return 'bedelsiz';
  if ((t.id.startsWith('SPLIT-') && t.price > 0) || (t.price >= 0.99 && t.price <= 1.01)) return 'bedelli';
  return 'normal';
};

const renderTransactionBadges = (t: Transaction, size: 'sm' | 'md' = 'sm') => {
  const bType = resolveBuyType(t);
  const isFullySold = t.quantity === 0;
  const isPartiallySold = t.quantity < t.originalQuantity && t.quantity > 0;
  const cls = size === 'md' ? 'text-xs px-2 py-0.5' : 'text-[10px] px-1.5 py-0.5';

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {bType === 'bedelsiz' && <span className={`${cls} bg-purple-100 text-purple-800 rounded font-medium`}>BEDELSİZ</span>}
      {bType === 'bedelli' && <span className={`${cls} bg-indigo-100 text-indigo-800 rounded font-medium`}>BEDELLİ</span>}
      {bType === 'halka_arz' && <span className={`${cls} bg-sky-100 text-sky-800 rounded font-medium`}>HALKA ARZ</span>}
      {bType === 'temettu' && <span className={`${cls} bg-emerald-100 text-emerald-800 rounded font-medium`}>TEMETTÜ</span>}
      {isFullySold && <span className={`${cls} bg-red-200 text-red-800 rounded font-semibold`}>SATILDI</span>}
      {isPartiallySold && <span className={`${cls} bg-amber-200 text-amber-800 rounded font-semibold`}>KISMEN</span>}
    </div>
  );
};

const PortfolioTable: React.FC<PortfolioTableProps> = ({
  transactions,
  sellTransactions,
  onRemove,
  onRemoveSell,
  onUpdate,
  onUpdateSell,
  onOpenNewTransaction,
}) => {
  const [activeTab, setActiveTab] = useState<'buy' | 'sell'>('buy');
  const [modal, setModal] = useState<ModalState>(null);

  // Interactive Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [buyFilter, setBuyFilter] = useState<'all' | 'active' | 'partial' | 'sold' | 'split'>('all');
  const [sellFilter, setSellFilter] = useState<'all' | 'profit' | 'loss' | 'bedelsiz'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortField, setSortField] = useState<'date' | 'stockCode' | 'quantity' | 'price' | 'totalValue' | 'buyPrice' | 'profitLoss'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'stockCode' ? 'asc' : 'desc');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setBuyFilter('all');
    setSellFilter('all');
    setDateFrom('');
    setDateTo('');
    setSortField('date');
    setSortDir('desc');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    (activeTab === 'buy' ? buyFilter !== 'all' : sellFilter !== 'all') ||
    dateFrom !== '' ||
    dateTo !== '';

  const filteredBuys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = transactions.filter((t) => {
      if (q) {
        const company = (resolveCompanyName(t) || '').toLowerCase();
        const matches =
          t.stockCode.toLowerCase().includes(q) ||
          company.includes(q) ||
          t.id.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      if (buyFilter === 'active' && t.quantity <= 0) return false;
      if (buyFilter === 'partial' && !(t.quantity > 0 && t.quantity < t.originalQuantity)) return false;
      if (buyFilter === 'sold' && t.quantity !== 0) return false;
      if (buyFilter === 'split') {
        const bt = resolveBuyType(t);
        if (bt !== 'bedelsiz' && bt !== 'bedelli') return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortField === 'stockCode') return a.stockCode.localeCompare(b.stockCode) * dir;
      if (sortField === 'quantity') return (a.quantity - b.quantity) * dir;
      if (sortField === 'price') return (a.price - b.price) * dir;
      if (sortField === 'totalValue') return (a.totalValue - b.totalValue) * dir;
      return a.date.localeCompare(b.date) * dir;
    });
  }, [transactions, searchQuery, buyFilter, dateFrom, dateTo, sortField, sortDir]);

  const filteredSells = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sellTransactions.filter((t) => {
      if (q) {
        const company = (STOCK_NAME_MAP[t.stockCode] || '').toLowerCase();
        const matches =
          t.stockCode.toLowerCase().includes(q) ||
          company.includes(q) ||
          t.id.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      const m = computeSellMetrics(t);
      if (sellFilter === 'profit' && !(m.hasPL && m.pl > 0)) return false;
      if (sellFilter === 'loss' && !(m.hasPL && m.pl < 0)) return false;
      if (sellFilter === 'bedelsiz' && !m.isBedelsizSale) return false;
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortField === 'stockCode') return a.stockCode.localeCompare(b.stockCode) * dir;
      if (sortField === 'quantity') return (a.quantity - b.quantity) * dir;
      if (sortField === 'price') return (a.price - b.price) * dir;
      if (sortField === 'totalValue') return (a.totalValue - b.totalValue) * dir;
      if (sortField === 'buyPrice') {
        const bpA = computeSellMetrics(a).buyUnitPrice ?? 0;
        const bpB = computeSellMetrics(b).buyUnitPrice ?? 0;
        return (bpA - bpB) * dir;
      }
      if (sortField === 'profitLoss') {
        return ((a.profitLoss || 0) - (b.profitLoss || 0)) * dir;
      }
      return a.date.localeCompare(b.date) * dir;
    });
  }, [sellTransactions, searchQuery, sellFilter, dateFrom, dateTo, sortField, sortDir]);

  const renderSortIcon = (field: typeof sortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-40 inline ml-1" />;
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-blue-600 inline ml-1" />
      : <ArrowDown className="w-3 h-3 text-blue-600 inline ml-1" />;
  };

  // Edit form fields inside modal
  const [editDate, setEditDate] = useState('');
  const [editOrigQty, setEditOrigQty] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editBuyType, setEditBuyType] = useState<BuyType>('normal');

  const openBuyModal = (mode: 'detail' | 'edit' | 'delete', item: Transaction) => {
    setEditDate(item.date);
    setEditOrigQty(String(item.originalQuantity));
    setEditQty(String(item.quantity));
    setEditPrice(String(item.price));
    setEditBuyType(resolveBuyType(item));
    setModal({ kind: 'buy', mode, item });
  };

  const openSellModal = (mode: 'detail' | 'edit' | 'delete', item: SellTransaction) => {
    setEditDate(item.date);
    setEditQty(String(item.quantity));
    setEditPrice(String(item.price));
    setModal({ kind: 'sell', mode, item });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || modal.mode !== 'edit') return;
    const qty = Math.max(0, parseFloat(editQty) || 0);
    const prc = Math.max(0, parseFloat(editPrice) || 0);
    if (modal.kind === 'buy') {
      const orig = Math.max(qty, parseFloat(editOrigQty) || 0);
      onUpdate?.({
        ...modal.item,
        date: editDate || modal.item.date,
        originalQuantity: orig,
        quantity: qty,
        price: prc,
        totalValue: qty * prc,
        buyType: editBuyType,
      });
    } else {
      onUpdateSell?.({
        ...modal.item,
        date: editDate || modal.item.date,
        quantity: qty,
        price: prc,
        totalValue: qty * prc,
      });
    }
    setModal(null);
  };

  // If both lists are empty
  if (transactions.length === 0 && sellTransactions.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 flex flex-col items-center justify-center text-center h-full min-h-[400px]">
        <div className="bg-slate-100 p-4 rounded-full mb-4">
          <Wallet className="w-8 h-8 text-slate-400" />
        </div>
        <h3 className="text-lg font-semibold text-slate-800 mb-2">Henüz İşlem Yok</h3>
        <p className="text-slate-500 max-w-xs mb-5">
          İlk hisse alım veya satış işleminizi girerek portföyünüzü oluşturmaya başlayın.
        </p>
        {onOpenNewTransaction && (
          <button
            type="button"
            onClick={onOpenNewTransaction}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4" /> Yeni İşlem Ekle
          </button>
        )}
      </div>
    );
  }

  const buyTotalQty = filteredBuys.reduce((s, t) => s + t.quantity, 0);
  const buyTotalVal = filteredBuys.reduce((s, t) => s + t.totalValue, 0);
  const sellTotalQty = filteredSells.reduce((s, t) => s + t.quantity, 0);
  const sellTotalVal = filteredSells.reduce((s, t) => s + t.totalValue, 0);
  const sellTotalPL = filteredSells.reduce((s, t) => s + (t.profitLoss || 0), 0);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full">
      {/* Top Tabs + New Transaction CTA */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/70">
        <div className="flex flex-1 min-w-[260px]">
          <button
            onClick={() => setActiveTab('buy')}
            className={`flex-1 py-4 px-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'buy'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
            }`}
          >
            <TrendingUp className="w-4 h-4" /> Portföy Hareketleri (Alışlar)
          </button>
          <button
            onClick={() => setActiveTab('sell')}
            className={`flex-1 py-4 px-4 font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'sell'
                ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 border-b-2 border-red-600 dark:border-red-400'
                : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
            }`}
          >
            <History className="w-4 h-4" /> Satış Geçmişi
          </button>
        </div>
        {onOpenNewTransaction && (
          <div className="px-4 py-2">
            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
            >
              <PlusCircle className="w-4 h-4" /> Yeni İşlem
            </button>
          </div>
        )}
      </div>

      {/* Interactive Filter & Search Toolbar */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/40 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Hisse kodu, şirket adı veya ID ara..."
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Date Range */}
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Başlangıç tarihi"
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
            />
            <span className="text-slate-400">—</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Bitiş tarihi"
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-100 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 border border-slate-300 dark:border-slate-600 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Sıfırla
            </button>
          )}
        </div>

        {/* Status Pills + Filtered Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeTab === 'buy'
              ? [
                  { id: 'all', label: 'Tümü' },
                  { id: 'active', label: 'Eldekiler' },
                  { id: 'partial', label: 'Kısmen' },
                  { id: 'sold', label: 'Satılanlar' },
                  { id: 'split', label: 'Bedelsiz / Bedelli' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBuyFilter(opt.id as typeof buyFilter)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                      buyFilter === opt.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))
              : [
                  { id: 'all', label: 'Tümü' },
                  { id: 'profit', label: 'Kârlı' },
                  { id: 'loss', label: 'Zararlı' },
                  { id: 'bedelsiz', label: 'Bedelsiz' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSellFilter(opt.id as typeof sellFilter)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                      sellFilter === opt.id
                        ? 'bg-red-600 text-white border-red-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            {activeTab === 'buy' ? (
              <>
                <span>
                  <strong className="text-slate-900 dark:text-white">{filteredBuys.length}</strong> / {transactions.length} Kayıt
                </span>
                <span>
                  Kalan Lot: <strong className="text-slate-900 dark:text-white">{buyTotalQty.toLocaleString('tr-TR')}</strong>
                </span>
                <span>
                  Toplam: <strong className="text-emerald-600 dark:text-emerald-400">{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(buyTotalVal)}</strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  <strong className="text-slate-900 dark:text-white">{filteredSells.length}</strong> / {sellTransactions.length} Kayıt
                </span>
                <span>
                  Satılan Lot: <strong className="text-slate-900 dark:text-white">{sellTotalQty.toLocaleString('tr-TR')}</strong>
                </span>
                <span>
                  Tutar: <strong className="text-slate-900 dark:text-white">{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(sellTotalVal)}</strong>
                </span>
                <span>
                  Net K/Z:{' '}
                  <strong className={sellTotalPL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {sellTotalPL >= 0 ? '+' : ''}{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(sellTotalPL)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      
      {/* BUY / PORTFOLIO TABLE */}
      {activeTab === 'buy' && (
        <div className="overflow-x-auto flex-1 animate-fade-in">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold sticky top-0 z-10">
              <tr>
                <th onClick={() => handleSort('stockCode')} className="px-6 py-4 cursor-pointer select-none hover:text-slate-800">
                  Hisse {renderSortIcon('stockCode')}
                </th>
                <th onClick={() => handleSort('date')} className="px-6 py-4 cursor-pointer select-none hover:text-slate-800">
                  Tarih {renderSortIcon('date')}
                </th>
                <th onClick={() => handleSort('quantity')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Alınan / Kalan {renderSortIcon('quantity')}
                </th>
                <th onClick={() => handleSort('price')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Maliyet {renderSortIcon('price')}
                </th>
                <th onClick={() => handleSort('totalValue')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Mevcut Değer {renderSortIcon('totalValue')}
                </th>
                <th className="px-6 py-4 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBuys.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">Filtreye uygun alış işlemi bulunamadı.</td></tr>
              ) : filteredBuys.map((t, idx) => {
                const isFullySold = t.quantity === 0;
                const isPartiallySold = t.quantity < t.originalQuantity && t.quantity > 0;

                let rowClass = "hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group";
                let qtyClass = "font-medium text-slate-700 dark:text-slate-200";

                if (isFullySold) {
                  rowClass = "bg-red-50/80 dark:bg-red-950/30 hover:bg-red-100/80 dark:hover:bg-red-950/50 transition-colors group opacity-85";
                  qtyClass = "font-bold text-red-500 dark:text-red-400";
                } else if (isPartiallySold) {
                  rowClass = "bg-amber-50/90 dark:bg-amber-950/35 hover:bg-amber-100/80 dark:hover:bg-amber-950/55 transition-colors group";
                  qtyClass = "font-bold text-amber-600 dark:text-amber-400";
                }

                return (
                  <tr key={`${t.id}-${t.date}-${idx}`} className={rowClass}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-100">{t.stockCode}</div>
                          {(() => {
                            const company = resolveCompanyName(t);
                            return company ? <div className="text-xs text-slate-500 dark:text-slate-400">{company}</div> : null;
                          })()}
                        </div>
                        {renderTransactionBadges(t, 'sm')}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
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
                    <td className="px-6 py-4 text-right text-slate-600 dark:text-slate-300">
                      {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.price)}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-emerald-600">
                      {isFullySold 
                        ? <span className="text-slate-400">-</span> 
                        : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(t.totalValue)
                      }
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openBuyModal('detail', t)}
                          className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                          title="İşlem Detayı"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openBuyModal('edit', t)}
                          className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors"
                          title="İşlemi Düzenle"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openBuyModal('delete', t)}
                          className="p-1.5 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                          title="İşlemi Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold sticky top-0 z-10">
              <tr>
                <th onClick={() => handleSort('stockCode')} className="px-6 py-4 cursor-pointer select-none hover:text-slate-800">
                  Hisse Kodu {renderSortIcon('stockCode')}
                </th>
                <th onClick={() => handleSort('quantity')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Satılan Adet {renderSortIcon('quantity')}
                </th>
                <th onClick={() => handleSort('buyPrice')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Alış Fiyatı {renderSortIcon('buyPrice')}
                </th>
                <th onClick={() => handleSort('price')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Satış Fiyatı {renderSortIcon('price')}
                </th>
                <th onClick={() => handleSort('date')} className="px-6 py-4 cursor-pointer select-none hover:text-slate-800">
                  Satış Tarihi {renderSortIcon('date')}
                </th>
                <th onClick={() => handleSort('totalValue')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Toplam Tutar {renderSortIcon('totalValue')}
                </th>
                <th onClick={() => handleSort('profitLoss')} className="px-6 py-4 text-right cursor-pointer select-none hover:text-slate-800">
                  Kâr / Zarar {renderSortIcon('profitLoss')}
                </th>
                <th className="px-6 py-4 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSells.length === 0 ? (
                <tr><td colSpan={8} className="p-8 text-center text-slate-400">Filtreye uygun satış işlemi bulunamadı.</td></tr>
              ) : filteredSells.map((t, idx) => {
                const m = computeSellMetrics(t);
                return (
                <tr key={`${t.id}-${t.date}-${idx}`} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-6 py-4 font-bold text-slate-800">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{t.stockCode}</span>
                        {m.isBedelsizSale && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded font-medium">BEDELSİZ</span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono font-normal text-slate-400 mt-0.5">{t.id}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right font-medium text-red-600">
                    -{t.quantity.toLocaleString('tr-TR')}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-500">
                    {m.buyUnitPrice !== null
                      ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(m.buyUnitPrice)
                      : '-'}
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
                  <td className="px-6 py-4 text-right">
                    {m.hasPL ? (
                      <div>
                        <div className={`font-bold ${m.pl >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {m.pl >= 0 ? '+' : ''}{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(m.pl)}
                        </div>
                        <div className={`text-[11px] font-semibold ${m.pl >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                          {m.isBedelsizSale
                            ? 'Bedelsiz (%∞)'
                            : m.plPct !== null
                            ? `${m.plPct >= 0 ? '+' : ''}%${m.plPct.toFixed(2)}`
                            : ''}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openSellModal('detail', t)}
                        className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                        title="Satış Detayı"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openSellModal('edit', t)}
                        className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors"
                        title="Satışı Düzenle"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openSellModal('delete', t)}
                        className="p-1.5 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                        title="Satış Kaydını Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ACTION MODAL (Detail / Edit / Delete) */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-fade-in">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="font-bold text-slate-800 text-lg">
                  {modal.item.stockCode} —{' '}
                  {modal.mode === 'detail' ? 'İşlem Detayı' : modal.mode === 'edit' ? 'İşlemi Düzenle' : 'İşlemi Sil'}
                </h3>
                {modal.kind === 'buy' && renderTransactionBadges(modal.item, 'md')}
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modal.mode === 'detail' && (
              <div className="p-6 space-y-3 text-sm">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">İşlem ID</span>
                  <span className="font-mono font-semibold text-slate-700">{modal.item.id}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Tür</span>
                  <span className="font-semibold text-slate-800">
                    {modal.kind === 'buy' ? `Alış (${BUY_TYPE_LABELS[resolveBuyType(modal.item)]})` : 'Satış'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Tarih</span>
                  <span className="font-semibold text-slate-800">{new Date(modal.item.date).toLocaleDateString('tr-TR')}</span>
                </div>
                {modal.kind === 'buy' ? (
                  <>
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Alınan / Kalan Lot</span>
                      <span className="font-semibold text-slate-800">
                        {modal.item.originalQuantity.toLocaleString('tr-TR')} / {modal.item.quantity.toLocaleString('tr-TR')}
                      </span>
                    </div>
                    {modal.item.goldGrams !== undefined && (
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Alım Tarihindeki AU / USD</span>
                        <span className="font-semibold text-slate-800">
                          {modal.item.goldGrams.toFixed(2)} gr / ${(modal.item.usdAmount || 0).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (() => {
                  const m = computeSellMetrics(modal.item);
                  return (
                    <>
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Satılan Lot</span>
                        <span className="font-semibold text-red-600">{modal.item.quantity.toLocaleString('tr-TR')}</span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Alış Birim Fiyatı</span>
                        <span className="font-semibold text-slate-800">
                          {m.buyUnitPrice !== null
                            ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(m.buyUnitPrice)
                            : '-'}
                        </span>
                      </div>
                      {m.hasPL && (
                        <div className="flex justify-between py-1.5 border-b border-slate-100">
                          <span className="text-slate-500">Kâr / Zarar</span>
                          <span className={`font-bold ${m.pl >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {m.pl >= 0 ? '+' : ''}{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(m.pl)}
                            {m.isBedelsizSale ? ' (Bedelsiz)' : m.plPct !== null ? ` (${m.plPct >= 0 ? '+' : ''}%${m.plPct.toFixed(2)})` : ''}
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Birim Fiyat</span>
                  <span className="font-semibold text-slate-800">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(modal.item.price)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500">Toplam Değer</span>
                  <span className="font-bold text-emerald-600">
                    {new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(modal.item.totalValue)}
                  </span>
                </div>
                <div className="pt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      modal.kind === 'buy' ? openBuyModal('edit', modal.item) : openSellModal('edit', modal.item)
                    }
                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-semibold"
                  >
                    Düzenle
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Kapat
                  </button>
                </div>
              </div>
            )}

            {modal.mode === 'edit' && (
              <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-sm">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Tarih</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {modal.kind === 'buy' && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Alım Türü</label>
                      <select
                        value={editBuyType}
                        onChange={(e) => setEditBuyType(e.target.value as BuyType)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                      >
                        <option value="normal">Normal Alım</option>
                        <option value="bedelsiz">Bedelsiz</option>
                        <option value="bedelli">Bedelli</option>
                        <option value="halka_arz">Halka Arz</option>
                        <option value="temettu">Temettü</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">İlk Alınan Lot</label>
                        <input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={editOrigQty}
                          onChange={(e) => setEditOrigQty(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Kalan Lot</label>
                        <input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </>
                )}
                {modal.kind === 'sell' && (
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Satılan Lot</label>
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={editQty}
                      onChange={(e) => setEditQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Birim Fiyat (TL)</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    İptal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                  >
                    Kaydet
                  </button>
                </div>
              </form>
            )}

            {modal.mode === 'delete' && (
              <div className="p-6 space-y-4 text-sm">
                <p className="text-slate-600 leading-relaxed">
                  <strong>{modal.item.stockCode}</strong> hissesine ait{' '}
                  <strong>{new Date(modal.item.date).toLocaleDateString('tr-TR')}</strong> tarihli{' '}
                  <strong>{modal.item.quantity.toLocaleString('tr-TR')}</strong> lotluk{' '}
                  {modal.kind === 'buy' ? 'alış' : 'satış'} kaydını silmek istediğinize emin misiniz?
                </p>
                {modal.kind === 'sell' && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    Not: Satış kaydının silinmesi portföy bakiyesini otomatik geri yüklemez, yalnızca satış geçmişinden kaldırır.
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (modal.kind === 'buy') onRemove(modal.item.id);
                      else onRemoveSell(modal.item.id);
                      setModal(null);
                    }}
                    className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold"
                  >
                    Evet, Sil
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PortfolioTable;

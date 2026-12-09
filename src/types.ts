
export interface Stock {
  code: string;
  name: string;
  sector: string;
}

export type BuyType = 'normal' | 'bedelsiz' | 'bedelli' | 'halka_arz' | 'temettu';

export interface Transaction {
  id: string;
  stockCode: string;
  stockName: string;
  originalQuantity: number; // The amount originally bought
  quantity: number; // The current remaining amount
  price: number;
  date: string;
  totalValue: number; // Calculated based on current quantity * price
  buyType?: BuyType;
  goldPrice?: number; // Alım tarihindeki gram altın TL fiyatı
  goldGrams?: number; // İlk alım tutarının gram altın karşılığı
  remainingGoldGrams?: number; // Kalan lota orantılı gram altın karşılığı
  usdPrice?: number; // Alım tarihindeki USD/TL kuru
  usdAmount?: number; // İlk alım tutarının USD karşılığı
  remainingUsdAmount?: number; // Kalan lota orantılı USD karşılığı
}

export interface FxRates {
  usdTry: number;
  gramGoldTry: number;
}

export interface StockSplitEvent {
  date: string;
  numerator: number;
  denominator: number;
  ratio: number;
  splitRatio: string;
  percent: number;
}

export interface WatchlistItem {
  code: string;
  name: string;
  targetPrice?: number;
  note?: string;
  addedAt: string;
}

export interface SellTransaction {
  id: string;
  stockCode: string;
  quantity: number;
  price: number;
  date: string;
  totalValue: number;
  profitLoss?: number;
}

export interface PortfolioSummary {
  totalValue: number;
  totalCost: number;
  stockCount: number;
}

export interface RawRow {
  [key: string]: any;
}

export interface AIAnalysisResult {
  summary: string;
  riskAssessment: string;
  sectorAllocation?: string;
  recommendations?: string[];
  opportunities?: string[];
  warnings?: string[];
}

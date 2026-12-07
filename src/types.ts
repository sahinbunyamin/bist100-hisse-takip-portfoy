
export interface Stock {
  code: string;
  name: string;
  sector: string;
}

export interface Transaction {
  id: string;
  stockCode: string;
  stockName: string;
  originalQuantity: number; // The amount originally bought
  quantity: number; // The current remaining amount
  price: number;
  date: string;
  totalValue: number; // Calculated based on current quantity * price (current value held) or original cost? Usually current value held.
}

export interface SellTransaction {
  id: string;
  stockCode: string;
  quantity: number;
  price: number;
  date: string;
  totalValue: number;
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

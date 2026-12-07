import React, { useState } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { Sparkles, Brain, AlertTriangle, Lightbulb } from 'lucide-react';
import { Transaction, AIAnalysisResult } from '../types';

interface GeminiAnalysisProps {
  transactions: Transaction[];
}

const GeminiAnalysis: React.FC<GeminiAnalysisProps> = ({ transactions }) => {
  const [analysis, setAnalysis] = useState<AIAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (transactions.length === 0) {
      alert("Analiz için önce portföyünüze hisse ekleyin.");
      return;
    }

    setLoading(true);
    setError(null);

    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      setError("API Key eksik. Lütfen yapılandırmayı kontrol edin.");
      setLoading(false);
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      
      // Prepare prompt data
      const portfolioSummary = transactions.map(t => ({
        stock: t.stockCode,
        quantity: t.quantity,
        cost: t.price,
        total: t.totalValue
      }));

      const prompt = `
        Aşağıdaki BIST100 hisse senedi portföyünü bir finansal analist gibi değerlendir.
        Dil: Türkçe.
        
        Portföy Verisi:
        ${JSON.stringify(portfolioSummary)}

        Lütfen şu JSON formatında bir çıktı üret:
        {
          "summary": "Portföyün genel durumu hakkında kısa bir özet.",
          "sectorAllocation": "Sektörel dağılım hakkında yorum (Örn: Bankacılık ağırlıklı, Sanayi eksik vb.)",
          "riskAssessment": "Risk seviyesi (Düşük/Orta/Yüksek) ve nedenleri.",
          "recommendations": ["Tavsiye 1", "Tavsiye 2", "Tavsiye 3"]
        }
      `;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              sectorAllocation: { type: Type.STRING },
              riskAssessment: { type: Type.STRING },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
          }
        }
      });

      if (response.text) {
        setAnalysis(JSON.parse(response.text));
      }

    } catch (err) {
      console.error(err);
      setError("Analiz sırasında bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-indigo-900 to-slate-900 rounded-2xl shadow-xl text-white p-6 mt-8">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <Sparkles className="text-yellow-400 w-6 h-6" />
          Yapay Zeka Portföy Analizi
        </h3>
        {!analysis && !loading && (
          <button 
            onClick={handleAnalyze}
            className="bg-white text-indigo-900 px-6 py-2 rounded-lg font-bold hover:bg-indigo-50 transition-colors shadow-lg active:transform active:scale-95"
          >
            Analizi Başlat
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-500/20 border border-red-500/50 text-red-100 p-4 rounded-lg mb-4">
          {error}
        </div>
      )}

      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-4 bg-indigo-700/50 rounded w-3/4"></div>
          <div className="h-4 bg-indigo-700/50 rounded w-1/2"></div>
          <div className="h-20 bg-indigo-700/50 rounded w-full"></div>
        </div>
      )}

      {analysis && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
          <div className="space-y-4">
            <div className="bg-white/10 p-4 rounded-xl backdrop-blur-sm">
              <h4 className="text-indigo-200 text-sm font-bold uppercase mb-2">Genel Bakış</h4>
              <p className="text-sm leading-relaxed">{analysis.summary}</p>
            </div>
            <div className="bg-white/10 p-4 rounded-xl backdrop-blur-sm">
              <h4 className="text-indigo-200 text-sm font-bold uppercase mb-2">Sektörel Dağılım</h4>
              <p className="text-sm leading-relaxed">{analysis.sectorAllocation}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-amber-500/20 border border-amber-500/30 p-4 rounded-xl">
              <h4 className="text-amber-300 text-sm font-bold uppercase mb-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Risk Değerlendirmesi
              </h4>
              <p className="text-sm">{analysis.riskAssessment}</p>
            </div>

            <div className="bg-emerald-500/20 border border-emerald-500/30 p-4 rounded-xl">
              <h4 className="text-emerald-300 text-sm font-bold uppercase mb-2 flex items-center gap-2">
                <Lightbulb className="w-4 h-4" /> Öneriler
              </h4>
              <ul className="list-disc list-inside text-sm space-y-1">
                {analysis.recommendations?.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>
          
          <div className="md:col-span-2 text-center mt-4">
            <button 
              onClick={handleAnalyze} 
              className="text-indigo-300 text-sm hover:text-white underline"
            >
              Analizi Yenile
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GeminiAnalysis;
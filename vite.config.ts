import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Local JSON file persistence (/api/portfolio) + Live BIST100 Yahoo Finance proxy (/api/bist-prices).
 * Keeps user data safe in `data/portfolio.json` without any database setup.
 */
function bistLocalApiPlugin(): Plugin {
  const dataDir = path.resolve(__dirname, 'data');
  const histDir = path.join(dataDir, 'history');
  const buysFile = path.join(dataDir, 'buys.json');
  const sellsFile = path.join(dataDir, 'sells.json');
  const marketFile = path.join(dataDir, 'market_state.json');
  const splitsFile = path.join(dataDir, 'splits.json');
  const watchlistFile = path.join(dataDir, 'watchlist.json');
  const watchHistDir = path.join(dataDir, 'watchlist_history');
  const inflationFile = path.join(dataDir, 'inflation.json');

  const readJsonSafe = (fp: string, fallback: any) => {
    try {
      if (!fs.existsSync(fp)) return fallback;
      return JSON.parse(fs.readFileSync(fp, 'utf-8'));
    } catch {
      return fallback;
    }
  };

  const readBodyJson = async (req: any) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
  };

  const attachMiddleware = (middlewares: any) => {
    // 1. Ayrık JSON Portföy Kalıcılığı (GET / POST -> buys.json, sells.json, market_state.json)
    middlewares.use('/api/portfolio', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        if (req.method === 'GET') {
          const exists = fs.existsSync(buysFile) || fs.existsSync(sellsFile);
          if (!exists) {
            res.end(JSON.stringify({ ok: true, exists: false, data: null }));
            return;
          }
          const transactions = readJsonSafe(buysFile, []);
          const sellHistory = readJsonSafe(sellsFile, []);
          const mState = readJsonSafe(marketFile, {});
          res.end(
            JSON.stringify({
              ok: true,
              exists: true,
              data: {
                version: mState.version || '2.3-modular',
                date: mState.date || new Date().toISOString(),
                transactions,
                sellHistory,
                customStocks: mState.customStocks || [],
                marketPrices: mState.marketPrices || {},
                fxRates: mState.fxRates || { usdTry: 35.0, gramGoldTry: 3000.0 },
              },
            })
          );
          return;
        }

        if (req.method === 'POST') {
          const parsed = await readBodyJson(req);
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          fs.writeFileSync(buysFile, JSON.stringify(parsed.transactions || [], null, 2), 'utf-8');
          fs.writeFileSync(sellsFile, JSON.stringify(parsed.sellHistory || [], null, 2), 'utf-8');
          fs.writeFileSync(
            marketFile,
            JSON.stringify(
              {
                version: parsed.version || '2.3-modular',
                date: parsed.date || new Date().toISOString(),
                customStocks: parsed.customStocks || [],
                marketPrices: parsed.marketPrices || {},
                fxRates: parsed.fxRates || { usdTry: 35.0, gramGoldTry: 3000.0 },
              },
              null,
              2
            ),
            'utf-8'
          );
          res.end(JSON.stringify({ ok: true, savedAt: new Date().toISOString() }));
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Dosya hatası' }));
      }
    });

    // 2. Hisse Tarihçe Okuma/Kaydetme (data/history/<SYMBOL>.json)
    middlewares.use('/api/stock-history', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const sym = (url.searchParams.get('symbol') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!sym) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Hisse kodu eksik' }));
          return;
        }
        const hFile = path.join(histDir, `${sym}.json`);
        if (req.method === 'GET') {
          const data = readJsonSafe(hFile, []);
          res.end(JSON.stringify({ ok: true, exists: fs.existsSync(hFile), data }));
          return;
        }
        if (req.method === 'POST') {
          const parsed = await readBodyJson(req);
          if (!fs.existsSync(histDir)) fs.mkdirSync(histDir, { recursive: true });
          fs.writeFileSync(hFile, JSON.stringify(parsed.data || [], null, 2), 'utf-8');
          res.end(JSON.stringify({ ok: true, count: (parsed.data || []).length }));
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Tarihçe dosya hatası' }));
      }
    });

    // 2.5 Bölünme (Bedelli / Bedelsiz) Verileri (Tek dosya: data/splits.json)
    middlewares.use('/api/splits', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const sym = (url.searchParams.get('symbol') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const allSplits = readJsonSafe(splitsFile, {});
        if (sym) {
          res.end(JSON.stringify({ ok: true, symbol: sym, splits: allSplits[sym] || [] }));
        } else {
          res.end(JSON.stringify({ ok: true, splits: allSplits }));
        }
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Bölünme dosya hatası' }));
      }
    });

    // 2.6 Takip Listesi (Watchlist) Kalıcılığı (data/watchlist.json)
    middlewares.use('/api/watchlist', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        if (req.method === 'GET') {
          const exists = fs.existsSync(watchlistFile);
          const items = readJsonSafe(watchlistFile, []);
          res.end(JSON.stringify({ ok: true, exists, items }));
          return;
        }
        if (req.method === 'POST') {
          const parsed = await readBodyJson(req);
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          fs.writeFileSync(watchlistFile, JSON.stringify(parsed.items || [], null, 2), 'utf-8');
          res.end(JSON.stringify({ ok: true, count: (parsed.items || []).length }));
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Watchlist dosya hatası' }));
      }
    });

    // 2.7 Takip Listesi Günlük Tarihçe (Önbellekli 5Y + Artımlı Güncelleme -> data/watchlist_history/<SYM>.json)
    middlewares.use('/api/watchlist-history', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const sym = (url.searchParams.get('symbol') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const reqRange = url.searchParams.get('range') || '5y';
        if (!sym) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Hisse kodu eksik' }));
          return;
        }
        const hFile = path.join(watchHistDir, `${sym}.json`);
        const existing: { date: string; price: number }[] = readJsonSafe(hFile, []);
        const needs5yUpgrade = reqRange === '5y' && existing.length > 0 && existing.length < 400;

        if (existing.length > 0 && !forceRefresh && !needs5yUpgrade) {
          res.end(JSON.stringify({ ok: true, symbol: sym, cached: true, count: existing.length, data: existing }));
          return;
        }

        let yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.IS?range=${encodeURIComponent(reqRange)}&interval=1d`;
        if (existing.length > 0 && forceRefresh && !needs5yUpgrade) {
          const lastDateStr = existing[existing.length - 1].date;
          const lastDt = new Date(lastDateStr);
          if (!Number.isNaN(lastDt.getTime())) {
            const period1 = Math.floor(lastDt.getTime() / 1000);
            const period2 = Math.floor(Date.now() / 1000);
            yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.IS?period1=${period1}&period2=${period2}&interval=1d`;
          }
        }

        const resp = await fetch(yfUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!resp.ok) {
          if (existing.length > 0) {
            res.end(JSON.stringify({ ok: true, symbol: sym, cached: true, count: existing.length, data: existing }));
            return;
          }
          res.statusCode = 502;
          res.end(JSON.stringify({ ok: false, error: `Yahoo Finance HTTP ${resp.status}` }));
          return;
        }
        const json: any = await resp.json();
        const result = json?.chart?.result?.[0];
        const timestamps: number[] = result?.timestamp || [];
        const closes: any[] = result?.indicators?.quote?.[0]?.close || [];

        const fetchedMap = new Map<string, number>();
        existing.forEach((pt) => fetchedMap.set(pt.date, pt.price));
        let added = 0;
        for (let i = 0; i < timestamps.length; i++) {
          const c = Number(closes[i]);
          if (!Number.isFinite(c) || c <= 0) continue;
          const dateStr = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
          if (!fetchedMap.has(dateStr)) added++;
          fetchedMap.set(dateStr, Number(c.toFixed(2)));
        }

        const merged = Array.from(fetchedMap.entries())
          .map(([date, price]) => ({ date, price }))
          .sort((a, b) => a.date.localeCompare(b.date));

        if (merged.length > 0) {
          if (!fs.existsSync(watchHistDir)) fs.mkdirSync(watchHistDir, { recursive: true });
          fs.writeFileSync(hFile, JSON.stringify(merged, null, 2), 'utf-8');
        }

        res.end(JSON.stringify({ ok: true, symbol: sym, cached: false, incremental: existing.length > 0, added, count: merged.length, data: merged }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Watchlist tarihçe hatası' }));
      }
    });

    // 2.8 Takip Listesi Kıyaslama Verileri (5Y Günlük USD/TRY, Gram Altın, BIST100 -> data/watchlist_history/_BENCHMARKS.json)
    middlewares.use('/api/watchlist-benchmarks', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const benchFile = path.join(watchHistDir, '_BENCHMARKS.json');
        const existing: { date: string; usdTry: number; gramGoldTry: number; bist100?: number }[] = readJsonSafe(benchFile, []);
        const needsUpgrade = existing.length > 0 && (existing.length < 400 || existing[0].bist100 === undefined);

        if (existing.length > 0 && !forceRefresh && !needsUpgrade) {
          res.end(JSON.stringify({ ok: true, cached: true, count: existing.length, data: existing }));
          return;
        }

        const fetchSeries = async (ticker: string) => {
          const resp = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5y&interval=1d`,
            { headers: { 'User-Agent': 'Mozilla/5.0' } }
          );
          if (!resp.ok) return new Map<string, number>();
          const json: any = await resp.json();
          const result = json?.chart?.result?.[0];
          const ts: number[] = result?.timestamp || [];
          const closes: any[] = result?.indicators?.quote?.[0]?.close || [];
          const map = new Map<string, number>();
          for (let i = 0; i < ts.length; i++) {
            const c = Number(closes[i]);
            if (!Number.isFinite(c) || c <= 0) continue;
            const dStr = new Date(ts[i] * 1000).toISOString().slice(0, 10);
            map.set(dStr, c);
          }
          return map;
        };

        const [usdMap, goldOzMap, bistMap] = await Promise.all([
          fetchSeries('TRY=X'),
          fetchSeries('GC=F'),
          fetchSeries('XU100.IS'),
        ]);
        const allDates = Array.from(new Set([...usdMap.keys(), ...goldOzMap.keys(), ...bistMap.keys()])).sort();
        const merged: { date: string; usdTry: number; gramGoldTry: number; bist100: number }[] = [];
        let lastUsd = 0;
        let lastOz = 0;
        let lastBist = 0;

        for (const d of allDates) {
          if (usdMap.has(d)) lastUsd = usdMap.get(d)!;
          if (goldOzMap.has(d)) lastOz = goldOzMap.get(d)!;
          if (bistMap.has(d)) lastBist = bistMap.get(d)!;
          if (lastUsd > 0 && lastOz > 0) {
            merged.push({
              date: d,
              usdTry: Number(lastUsd.toFixed(4)),
              gramGoldTry: Number(((lastOz * lastUsd) / 31.1034768).toFixed(2)),
              bist100: Number(lastBist.toFixed(2)),
            });
          }
        }

        if (merged.length > 0) {
          if (!fs.existsSync(watchHistDir)) fs.mkdirSync(watchHistDir, { recursive: true });
          fs.writeFileSync(benchFile, JSON.stringify(merged, null, 2), 'utf-8');
          res.end(JSON.stringify({ ok: true, cached: false, count: merged.length, data: merged }));
          return;
        }

        res.end(JSON.stringify({ ok: true, cached: true, count: existing.length, data: existing }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Kıyaslama veri hatası' }));
      }
    });

    // 2.9 TÜİK Aylık Enflasyon Verileri (data/inflation.json)
    middlewares.use('/api/inflation', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        if (req.method === 'GET') {
          const exists = fs.existsSync(inflationFile);
          const rates = readJsonSafe(inflationFile, {});
          res.end(JSON.stringify({ ok: true, exists, rates }));
          return;
        }
        if (req.method === 'POST') {
          const parsed = await readBodyJson(req);
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          fs.writeFileSync(inflationFile, JSON.stringify(parsed.rates || {}, null, 2), 'utf-8');
          res.end(JSON.stringify({ ok: true, count: Object.keys(parsed.rates || {}).length }));
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Enflasyon dosya hatası' }));
      }
    });

    // 2.95 Portföy Performans Endeksi İçin Önbellekli Hisse Tarihçelerini Toplu Okuma (Anlık, sıfır ağ isteği)
    middlewares.use('/api/portfolio-histories', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const symbols = (url.searchParams.get('symbols') || '')
          .split(',')
          .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
          .filter(Boolean);

        const histories: Record<string, { date: string; price: number }[]> = {};
        const missing: string[] = [];

        for (const sym of symbols) {
          const watchFile = path.join(watchHistDir, `${sym}.json`);
          const monthlyFile = path.join(histDir, `${sym}.json`);
          const wData = readJsonSafe(watchFile, []);
          const mData = readJsonSafe(monthlyFile, []);
          if (Array.isArray(wData) && wData.length > 0) {
            histories[sym] = wData;
          } else if (Array.isArray(mData) && mData.length > 0) {
            histories[sym] = mData;
          } else {
            missing.push(sym);
          }
        }

        res.end(JSON.stringify({ ok: true, histories, missing }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Tarihçe okuma hatası' }));
      }
    });

    // 2.10 Tam Sistem Yedeği (/api/full-backup -> Tüm data/*.json + history/* + watchlist_history/*)
    middlewares.use('/api/full-backup', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const readDirJsonMap = (dirPath: string) => {
        const map: Record<string, any> = {};
        if (!fs.existsSync(dirPath)) return map;
        for (const fname of fs.readdirSync(dirPath)) {
          if (!fname.endsWith('.json')) continue;
          const key = fname.replace(/\.json$/i, '');
          map[key] = readJsonSafe(path.join(dirPath, fname), []);
        }
        return map;
      };

      try {
        if (req.method === 'GET') {
          const mState = readJsonSafe(marketFile, {});
          const backup = {
            version: '3.0-full',
            date: new Date().toISOString(),
            transactions: readJsonSafe(buysFile, []),
            sellHistory: readJsonSafe(sellsFile, []),
            customStocks: mState.customStocks || [],
            marketPrices: mState.marketPrices || {},
            fxRates: mState.fxRates || { usdTry: 35.0, gramGoldTry: 3000.0 },
            watchlist: readJsonSafe(watchlistFile, []),
            splits: readJsonSafe(splitsFile, {}),
            inflation: readJsonSafe(inflationFile, {}),
            historicalData: readDirJsonMap(histDir),
            watchlistHistory: readDirJsonMap(watchHistDir),
          };
          res.end(JSON.stringify({ ok: true, backup }));
          return;
        }

        if (req.method === 'POST') {
          const b = await readBodyJson(req);
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          if (Array.isArray(b.transactions)) {
            fs.writeFileSync(buysFile, JSON.stringify(b.transactions, null, 2), 'utf-8');
          }
          if (Array.isArray(b.sellHistory)) {
            fs.writeFileSync(sellsFile, JSON.stringify(b.sellHistory, null, 2), 'utf-8');
          }
          fs.writeFileSync(
            marketFile,
            JSON.stringify(
              {
                version: b.version || '3.0-full',
                date: b.date || new Date().toISOString(),
                customStocks: b.customStocks || [],
                marketPrices: b.marketPrices || {},
                fxRates: b.fxRates || { usdTry: 35.0, gramGoldTry: 3000.0 },
              },
              null,
              2
            ),
            'utf-8'
          );
          if (Array.isArray(b.watchlist)) {
            fs.writeFileSync(watchlistFile, JSON.stringify(b.watchlist, null, 2), 'utf-8');
          }
          if (b.splits && typeof b.splits === 'object') {
            fs.writeFileSync(splitsFile, JSON.stringify(b.splits, null, 2), 'utf-8');
          }
          if (b.inflation && typeof b.inflation === 'object') {
            fs.writeFileSync(inflationFile, JSON.stringify(b.inflation, null, 2), 'utf-8');
          }
          if (b.historicalData && typeof b.historicalData === 'object') {
            if (!fs.existsSync(histDir)) fs.mkdirSync(histDir, { recursive: true });
            for (const [sym, arr] of Object.entries(b.historicalData)) {
              const safeSym = sym.replace(/[^A-Z0-9_-]/gi, '');
              if (safeSym) fs.writeFileSync(path.join(histDir, `${safeSym}.json`), JSON.stringify(arr, null, 2), 'utf-8');
            }
          }
          if (b.watchlistHistory && typeof b.watchlistHistory === 'object') {
            if (!fs.existsSync(watchHistDir)) fs.mkdirSync(watchHistDir, { recursive: true });
            for (const [sym, arr] of Object.entries(b.watchlistHistory)) {
              const safeSym = sym.replace(/[^A-Z0-9_-]/gi, '');
              if (safeSym) fs.writeFileSync(path.join(watchHistDir, `${safeSym}.json`), JSON.stringify(arr, null, 2), 'utf-8');
            }
          }
          res.end(JSON.stringify({ ok: true, restoredAt: new Date().toISOString() }));
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Tam yedek hatası' }));
      }
    });

    // 3. Tek Hisse İçin İlk Alış Tarihinden İtibaren Yahoo Finance Aylık Kapanış + Bölünme Çekimi (Rate-limit dostu)
    middlewares.use('/api/bist-history', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const sym = (url.searchParams.get('symbol') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const fromStr = (url.searchParams.get('from') || '2022-01-01').trim();
        if (!sym) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Hisse kodu eksik' }));
          return;
        }
        const fromDate = new Date(fromStr);
        const startSec = Number.isNaN(fromDate.getTime())
          ? Math.floor(new Date('2022-01-01').getTime() / 1000)
          : Math.floor(new Date(fromDate.getFullYear(), fromDate.getMonth(), 1).getTime() / 1000);
        const endSec = Math.floor(Date.now() / 1000);

        const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.IS?period1=${startSec}&period2=${endSec}&interval=1mo&events=div%2Csplits`;
        const resp = await fetch(yfUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!resp.ok) {
          res.statusCode = 502;
          res.end(JSON.stringify({ ok: false, error: `Yahoo Finance HTTP ${resp.status}` }));
          return;
        }
        const json: any = await resp.json();
        const result = json?.chart?.result?.[0];
        const timestamps: number[] = result?.timestamp || [];
        const closes: any[] = result?.indicators?.quote?.[0]?.close || [];

        const series: { date: string; price: number }[] = [];
        for (let i = 0; i < timestamps.length; i++) {
          const c = Number(closes[i]);
          if (!Number.isFinite(c) || c <= 0) continue;
          const dt = new Date(timestamps[i] * 1000);
          const dateStr = dt.toISOString().slice(0, 10);
          series.push({ date: dateStr, price: Number(c.toFixed(2)) });
        }

        // Parse splits from Yahoo Finance events
        const rawSplits = result?.events?.splits || {};
        const stockSplits = Object.values(rawSplits)
          .map((sp: any) => {
            const num = Number(sp.numerator);
            const den = Number(sp.denominator);
            const ratio = den > 0 ? num / den : 0;
            const dt = new Date(Number(sp.date) * 1000);
            return {
              date: !Number.isNaN(dt.getTime()) ? dt.toISOString().slice(0, 10) : '',
              numerator: num,
              denominator: den,
              ratio: Number(ratio.toFixed(4)),
              splitRatio: sp.splitRatio || `${num}:${den}`,
              percent: Number(((ratio - 1) * 100).toFixed(2)),
            };
          })
          .filter((sp: any) => sp.date && sp.ratio > 0)
          .sort((a: any, b: any) => a.date.localeCompare(b.date));

        if (series.length > 0) {
          if (!fs.existsSync(histDir)) fs.mkdirSync(histDir, { recursive: true });
          fs.writeFileSync(path.join(histDir, `${sym}.json`), JSON.stringify(series, null, 2), 'utf-8');
        }

        if (stockSplits.length > 0) {
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          const allSplits = readJsonSafe(splitsFile, {});
          allSplits[sym] = stockSplits;
          fs.writeFileSync(splitsFile, JSON.stringify(allSplits, null, 2), 'utf-8');
        }

        res.end(JSON.stringify({ ok: true, symbol: sym, from: fromStr, count: series.length, data: series, splits: stockSplits }));
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Yahoo tarihçe hatası' }));
      }
    });

    // 4. Canlı BIST100 Fiyat Servisi (Yahoo Finance .IS)
    middlewares.use('/api/bist-prices', async (req: any, res: any) => {
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const fxOnly = url.searchParams.get('fxOnly') === '1';
        const symbolsParam = url.searchParams.get('symbols') || '';
        const symbols = fxOnly
          ? []
          : symbolsParam
              .split(',')
              .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
              .filter(Boolean)
              .slice(0, 60);

        if (!fxOnly && symbols.length === 0) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Hisse kodu belirtilmedi' }));
          return;
        }

        const prices: Record<string, { price: number; prevClose: number; currency: string }> = {};
        const failed: string[] = [];
        const fx: { usdTry?: number; gramGoldTry?: number } = {};

        const fetchYahooPrice = async (ticker: string): Promise<{ price: number; prevClose: number; currency: string } | null> => {
          try {
            const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d`;
            const resp = await fetch(yfUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (!resp.ok) return null;
            const json: any = await resp.json();
            const meta = json?.chart?.result?.[0]?.meta;
            const price = Number(meta?.regularMarketPrice);
            const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose || price);
            if (Number.isFinite(price) && price > 0) {
              return { price, prevClose, currency: meta?.currency || 'TRY' };
            }
            return null;
          } catch {
            return null;
          }
        };

        await Promise.all([
          ...symbols.map(async (sym) => {
            const info = await fetchYahooPrice(`${sym}.IS`);
            if (info) {
              prices[sym] = {
                price: Number(info.price.toFixed(2)),
                prevClose: Number(info.prevClose.toFixed(2)),
                currency: info.currency,
              };
            } else {
              failed.push(sym);
            }
          }),
          (async () => {
            const [usdInfo, goldOzInfo] = await Promise.all([
              fetchYahooPrice('TRY=X'),
              fetchYahooPrice('GC=F'),
            ]);
            if (usdInfo) {
              fx.usdTry = Number(usdInfo.price.toFixed(4));
              if (goldOzInfo) {
                fx.gramGoldTry = Number(((goldOzInfo.price * usdInfo.price) / 31.1034768).toFixed(2));
              }
            }
          })(),
        ]);

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: true,
            updatedAt: new Date().toISOString(),
            prices,
            fx,
            failed,
          })
        );
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Sunucu hatası' }));
      }
    });
  };

  return {
    name: 'bist-local-api-middleware',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      watch: {
        ignored: ['**/data/**', '**/github/**', '**/_archive/**'],
      },
    },
    plugins: [react(), tailwindcss(), bistLocalApiPlugin()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
  };
});

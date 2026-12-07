import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Local middleware that fetches live/latest BIST100 prices from Yahoo Finance (.IS suffix)
 * without exposing browser CORS errors. Works in both `vite dev` and `vite preview`.
 */
function bistLivePricesPlugin(): Plugin {
  const attachMiddleware = (middlewares: any) => {
    middlewares.use('/api/bist-prices', async (req: any, res: any) => {
      try {
        const url = new URL(req.url || '', 'http://localhost');
        const symbolsParam = url.searchParams.get('symbols') || '';
        const symbols = symbolsParam
          .split(',')
          .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
          .filter(Boolean)
          .slice(0, 60);

        if (symbols.length === 0) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Hisse kodu belirtilmedi' }));
          return;
        }

        const prices: Record<string, { price: number; prevClose: number; currency: string }> = {};
        const failed: string[] = [];

        await Promise.all(
          symbols.map(async (sym) => {
            try {
              const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.IS?range=5d&interval=1d`;
              const resp = await fetch(yfUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
              });
              if (!resp.ok) {
                failed.push(sym);
                return;
              }
              const json: any = await resp.json();
              const meta = json?.chart?.result?.[0]?.meta;
              const price = Number(meta?.regularMarketPrice);
              const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose || price);
              if (Number.isFinite(price) && price > 0) {
                prices[sym] = {
                  price: Number(price.toFixed(2)),
                  prevClose: Number(prevClose.toFixed(2)),
                  currency: meta?.currency || 'TRY',
                };
              } else {
                failed.push(sym);
              }
            } catch {
              failed.push(sym);
            }
          })
        );

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: true,
            updatedAt: new Date().toISOString(),
            prices,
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
    name: 'bist-live-prices-middleware',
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
    },
    plugins: [react(), tailwindcss(), bistLivePricesPlugin()],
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

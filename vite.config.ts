import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import type { Plugin } from "vite";

function yahooApiPlugin(): Plugin {
  return {
    name: "yahoo-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/yahoo/chart")) return next();

        const url = new URL(req.url, "http://localhost");
        const ticker = url.searchParams.get("ticker");
        const interval = url.searchParams.get("interval") || "1d";
        const fromSec = url.searchParams.get("from");
        const toSec = url.searchParams.get("to");

        if (!ticker) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: "Missing ticker param" }));
          return;
        }

        try {
          const { default: YahooFinance } = await import("yahoo-finance2");
          const yf = new YahooFinance();
          const result = await yf.chart(ticker, {
            interval: interval as "1d",
            period1: fromSec ? new Date(Number(fromSec) * 1000) : new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
            period2: toSec ? new Date(Number(toSec) * 1000) : new Date(),
          });

          const candles = (result.quotes || [])
            .filter((q: any) => q.open != null && q.high != null && q.low != null && q.close != null)
            .map((q: any) => ({
              time: new Date(q.date).getTime(),
              open: q.open,
              high: q.high,
              low: q.low,
              close: q.close,
              volume: q.volume ?? 0,
            }));

          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(candles));
        } catch (e: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), yahooApiPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});

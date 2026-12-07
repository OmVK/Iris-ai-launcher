import { useState, useEffect, useRef } from 'react'
import { STOCK_DB } from '../data/stockData'
import { fetchNativeJson, isNative } from '../components/LauncherPlugin'

const DEFAULT_TICKER = { name: 'Unknown', price: 0, change: 0, pe: 0, cap: '0', volume: '0', history: [], candles: [] }
const STOCK_CACHE_KEY = 'iris_stock_cache_v1'
const STOCK_CACHE_TTL_MS = 5 * 60 * 1000

function readCachedTicker(ticker) {
  try {
    const raw = localStorage.getItem(STOCK_CACHE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw)
    const entry = map?.[ticker]
    if (entry && entry.ts && Date.now() - entry.ts < STOCK_CACHE_TTL_MS && entry.data) {
      return entry.data
    }
  } catch {}
  return null
}

function writeCachedTicker(ticker, data) {
  try {
    const raw = localStorage.getItem(STOCK_CACHE_KEY)
    const map = raw ? JSON.parse(raw) : {}
    map[ticker] = { ts: Date.now(), data }
    const keys = Object.keys(map)
    if (keys.length > 20) {
      delete map[keys[0]]
    }
    localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify(map))
  } catch {}
}

export default function useStockData({ ticker1, ticker2 }) {
  const [liveData1, setLiveData1] = useState(() => readCachedTicker(ticker1) || STOCK_DB[ticker1] || STOCK_DB['BTC'] || DEFAULT_TICKER)
  const [liveData2, setLiveData2] = useState(() => readCachedTicker(ticker2) || STOCK_DB[ticker2] || STOCK_DB['SOL'] || DEFAULT_TICKER)
  const [isLoading, setIsLoading] = useState(false)
  const mountedRef = useRef(true)
  const abortRef = useRef(null)

  useEffect(() => {
    return () => {
      mountedRef.current = false
      if (abortRef.current) abortRef.current.abort()
    }
  }, [])

  const fetchLiveTicker = async (ticker, isPrimary, signal) => {
    const cached = readCachedTicker(ticker)
    if (cached) {
      if (mountedRef.current) {
        if (isPrimary) setLiveData1(cached)
        else setLiveData2(cached)
      }
      return
    }
    const isCrypto = ['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'ADA'].includes(ticker)
    const baseMeta = STOCK_DB[ticker] || DEFAULT_TICKER

    try {
      if (isCrypto) {
        const tickerRes = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${ticker}USDT`, { signal })
        const tickerJson = await tickerRes.json()

        const klineRes = await fetch(`https://api.binance.com/api/v3/klines?symbol=${ticker}USDT&interval=1d&limit=15`, { signal })
        const klineJson = await klineRes.json()

        const realPrice = parseFloat(tickerJson.lastPrice)
        const realChange = parseFloat(tickerJson.priceChangePercent)

        const candleHistory = klineJson.map(k => ({
          open: parseFloat(k[1]),
          high: parseFloat(k[2]),
          low: parseFloat(k[3]),
          close: parseFloat(k[4])
        }))
        const closeList = candleHistory.map(c => c.close)

        const finalObj = {
          name: baseMeta.name,
          price: realPrice,
          change: parseFloat(realChange.toFixed(2)),
          pe: 0,
          cap: isNaN(realPrice * 1.5) ? baseMeta.cap : (realPrice > 1000 ? `${(realPrice / 50000).toFixed(2)}T` : `${(realPrice / 2).toFixed(1)}B`),
          volume: `${(parseFloat(tickerJson.volume) / (realPrice > 100 ? 1000 : 1000000)).toFixed(1)}M`,
          history: closeList,
          candles: candleHistory
        }

        writeCachedTicker(ticker, finalObj)
        if (mountedRef.current) {
          if (isPrimary) setLiveData1(finalObj)
          else setLiveData2(finalObj)
        }
      } else {
        const yfUrls = [
          `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1d&range=15d`,
          `https://query2.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1d&range=15d`,
        ]
        let parsed = null
        if (isNative) {
          for (const url of yfUrls) {
            parsed = await fetchNativeJson(url)
            if (parsed?.chart?.result?.[0]) break
          }
        }
        if (!parsed || !parsed.chart?.result?.[0]) {
          for (const url of yfUrls) {
            try {
              const directRes = await fetch(url, { signal, headers: { Accept: 'application/json' } })
              if (directRes.ok) {
                parsed = await directRes.json()
                if (parsed?.chart?.result?.[0]) break
              }
            } catch {}
          }
        }

        if (!parsed || !parsed.chart?.result?.[0]) throw new Error("Stock data feed unavailable")

        const result = parsed.chart.result[0]
        const realPrice = result.meta.regularMarketPrice
        const prevClose = result.meta.chartPreviousClose
        const changeVal = realPrice - prevClose
        const realChange = (changeVal / prevClose) * 100

        const quotes = result.indicators.quote[0]
        const opens = quotes.open.filter(v => v != null)
        const highs = quotes.high.filter(v => v != null)
        const lows = quotes.low.filter(v => v != null)
        const closes = quotes.close.filter(v => v != null)

        const candleHistory = closes.map((c, i) => ({
          open: opens[i] || c * 0.99,
          high: highs[i] || c * 1.01,
          low: lows[i] || c * 0.98,
          close: c
        }))

        const finalObj = {
          name: baseMeta.name,
          price: realPrice,
          change: parseFloat(realChange.toFixed(2)),
          pe: baseMeta.pe,
          cap: baseMeta.cap,
          volume: baseMeta.volume,
          history: closes,
          candles: candleHistory
        }

        writeCachedTicker(ticker, finalObj)
        if (mountedRef.current) {
          if (isPrimary) setLiveData1(finalObj)
          else setLiveData2(finalObj)
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return
      console.warn("Live financial feed rate-limited, engaging static backup nodes:", err)
      const fallbackObj = {
        ...baseMeta,
        candles: baseMeta.history.map((val, idx) => ({
          open: idx === 0 ? val * 0.99 : baseMeta.history[idx - 1],
          high: val * 1.01,
          low: val * 0.98,
          close: val
        }))
      }
      if (mountedRef.current) {
        if (isPrimary) setLiveData1(fallbackObj)
        else setLiveData2(fallbackObj)
      }
    }
  }

  useEffect(() => {
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setIsLoading(true)
    Promise.all([
      fetchLiveTicker(ticker1, true, controller.signal),
      fetchLiveTicker(ticker2, false, controller.signal)
    ]).finally(() => {
      if (mountedRef.current) setIsLoading(false)
    })
    return () => controller.abort()
  }, [ticker1, ticker2])

  return { liveData1, liveData2, isLoading }
}

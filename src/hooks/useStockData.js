import { useState, useEffect, useRef } from 'react'
import { STOCK_DB } from '../data/stockData'
import { fetchNativeJson, isNative } from '../components/LauncherPlugin'

const emptyTicker = (ticker) => ({
  name: STOCK_DB[ticker]?.name || ticker, price: 0, change: 0, volume: '--', history: [], candles: []
})

const formatVolume = (value) => {
  if (!Number.isFinite(value)) return '--'
  return Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

const STOCK_CACHE_KEY = 'iris_stock_cache_v2'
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
  const [liveData1, setLiveData1] = useState(() => readCachedTicker(ticker1) || emptyTicker(ticker1))
  const [liveData2, setLiveData2] = useState(() => readCachedTicker(ticker2) || emptyTicker(ticker2))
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
    const baseMeta = emptyTicker(ticker)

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
          volume: `$${formatVolume(parseFloat(tickerJson.quoteVolume))}`,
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
        const quotes = result.indicators.quote[0]
        const candleHistory = quotes.close
          .map((close, i) => ({ open: quotes.open[i], high: quotes.high[i], low: quotes.low[i], close }))
          .filter(c => [c.open, c.high, c.low, c.close].every(v => v != null))
        const prevClose = candleHistory[candleHistory.length - 2]?.close ?? result.meta.chartPreviousClose
        const realChange = ((realPrice - prevClose) / prevClose) * 100
        const lastVolume = quotes.volume?.filter(v => v != null).pop()

        const finalObj = {
          name: baseMeta.name,
          price: realPrice,
          change: parseFloat(realChange.toFixed(2)),
          volume: `${formatVolume(lastVolume)} shares`,
          history: candleHistory.map(c => c.close),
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
      console.warn("Live market data unavailable:", err)
    }
  }

  useEffect(() => {
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setIsLoading(true)
    setLiveData1(readCachedTicker(ticker1) || emptyTicker(ticker1))
    setLiveData2(readCachedTicker(ticker2) || emptyTicker(ticker2))
    Promise.all([
      fetchLiveTicker(ticker1, true, controller.signal),
      fetchLiveTicker(ticker2, false, controller.signal)
    ]).finally(() => {
      if (mountedRef.current && !controller.signal.aborted) setIsLoading(false)
    })
    return () => controller.abort()
  }, [ticker1, ticker2])

  return { liveData1, liveData2, isLoading }
}

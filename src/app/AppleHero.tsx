import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import heroConfigJson from '../../public/assets/hero/config.json'
import {
  getProductStartingPrice,
  formatPrice,
  products,
  type ProductRecord,
  type ProductVariantRecord,
} from './data'

/**
 * Interactive video hero.
 *
 * Scene: a vintage trunk holding 4 wallets. Veo clips (1920x1080, 3.88 s):
 *   open_N  – wallet N lifts out of the trunk and opens
 *   close_N – the same clip reversed (wallet closes and settles back)
 * Only one clip plays at a time; the poster s0.webp (== frame 0 of every open clip)
 * is the resting state and the LCP image. See HERO_CONTEXT.md.
 */

type AppleHeroProps = {
  onAddToCart?: (product: ProductRecord, variant: ProductVariantRecord) => void
}

type HeroCfgProduct = {
  index: number
  id: string
  slug: string
  tabLabel: string
  name: string
  categoryLabel: string
  price: string
  colorCount: number
  url: string
  hotspot: { x: number; y: number; w: number; h: number }
}

type HeroProduct = HeroCfgProduct & {
  priceLabel: string
  highlight: string
  colors: number
  side: 'left' | 'right'
}

type Phase = 'idle' | 'opening' | 'open' | 'closing'
type Layer = { mode: 'open' | 'close'; i: number } | null

const CFG = heroConfigJson as typeof heroConfigJson & { products: HeroCfgProduct[] }
const COUNT = CFG.products.length
const DUR = CFG.durations

/** Share of the open clip after which the info card fades in. */
const CARD_AT = 0.68
const OPEN_RATE = 1.15
const CLOSE_RATE = 1.6
/** The opened wallet occupies the right/centre of frame; Garbi opens wide so its card goes left. */
const CARD_SIDES: Record<string, 'left' | 'right'> = { garbi: 'left' }

const clean = (s?: string) => (s && !/todo/i.test(s) ? s : null)

/** Card copy comes from data/products.json (the hero config's price/colour fields are not reliable). */
const HERO_PRODUCTS: HeroProduct[] = CFG.products.map((cfg) => {
  const rec = products.find((p) => p.slug === cfg.slug)
  let priceLabel = cfg.price
  let colors = cfg.colorCount
  let highlight = 'Hakiki deri · El yapımı'
  if (rec) {
    const prices = rec.variants.map((v) => v.price).filter((n): n is number => typeof n === 'number')
    if (prices.length) {
      const min = Math.min(...prices)
      const max = Math.max(...prices)
      priceLabel = `${formatPrice(min)}${max > min ? "'den" : ''}`
    }
    if (rec.variants.length) colors = rec.variants.length
    const size = clean(rec.specs?.boyut)
    const cap = clean(rec.specs?.kartKapasitesi)
    if (size && cap) highlight = `${size} · ${cap}`
    else if (size || cap) highlight = (size || cap) as string
    else {
      const parts = [clean(rec.specs?.malzeme), clean(rec.specs?.uretim)].filter(Boolean)
      if (parts.length) highlight = parts.join(' · ')
    }
  }
  return {
    ...cfg,
    categoryLabel: rec ? rec.productType.toLocaleUpperCase('tr-TR') : cfg.categoryLabel,
    priceLabel,
    colors,
    highlight,
    side: CARD_SIDES[cfg.id] ?? 'right',
  }
})

export function AppleHero({ onAddToCart: _onAddToCart }: AppleHeroProps) {
  const dockRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([null, null, null, null])
  const openRefs = useRef<(HTMLVideoElement | null)[]>([])
  const closeRefs = useRef<(HTMLVideoElement | null)[]>([])

  // engine state lives in refs; React state only mirrors what the UI needs
  const phaseRef = useRef<Phase>('idle')
  const curRef = useRef<number | null>(null) // wallet currently out of the trunk / animating
  const targetRef = useRef<number | null>(null) // wallet the user wants open
  const tokenRef = useRef(0)
  const rafRef = useRef(0)
  const warmed = useRef(new Set<string>())
  const touched = useRef(false)
  const fadeTimer = useRef(0)

  const [motion, setMotion] = useState<'video' | 'poster'>('video')
  const [target, setTarget] = useState<number | null>(null)
  const [cardFor, setCardFor] = useState<number | null>(null)
  const [layer, setLayer] = useState<Layer>(null)
  const [loading, setLoading] = useState<number | null>(null)

  const motionRef = useRef(motion)
  motionRef.current = motion

  const vid = (mode: 'open' | 'close', i: number) =>
    (mode === 'open' ? openRefs.current[i] : closeRefs.current[i]) ?? null

  const warm = useCallback((mode: 'open' | 'close', i: number) => {
    const key = `${mode}${i}`
    if (warmed.current.has(key)) return
    const v = (mode === 'open' ? openRefs.current[i] : closeRefs.current[i]) ?? null
    if (!v) return
    warmed.current.add(key)
    v.preload = 'auto'
    v.load()
  }, [])

  const fail = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    setMotion('poster')
    setLayer(null)
    setLoading(null)
    phaseRef.current = targetRef.current === null ? 'idle' : 'open'
    curRef.current = targetRef.current
    setCardFor(targetRef.current)
  }, [])

  const trackCard = useCallback((i: number) => {
    cancelAnimationFrame(rafRef.current)
    const tick = () => {
      const v = vid('open', i)
      if (!v || phaseRef.current !== 'opening' || curRef.current !== i) return
      const d = v.duration && isFinite(v.duration) ? v.duration : DUR.open[i]
      if (v.currentTime / d >= CARD_AT) {
        setCardFor(i)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const run = useCallback(
    (mode: 'open' | 'close', i: number, from: number, rate: number) => {
      const v = vid(mode, i)
      if (!v) {
        fail()
        return
      }
      warm(mode, i)
      const token = ++tokenRef.current
      const d = v.duration && isFinite(v.duration) ? v.duration : DUR[mode][i]
      phaseRef.current = mode === 'open' ? 'opening' : 'closing'
      curRef.current = i
      if (mode === 'close') {
        cancelAnimationFrame(rafRef.current)
        setCardFor(null)
      }
      setLoading(i)
      try {
        v.pause()
        v.currentTime = Math.max(0, Math.min(from, d - 0.04))
        v.playbackRate = rate
      } catch {
        /* metadata not ready yet – play() below still starts from 0 */
      }
      v.play()
        .then(() => {
          if (token !== tokenRef.current) return
          setLoading(null)
          setLayer({ mode, i })
          window.clearTimeout(fadeTimer.current)
          fadeTimer.current = window.setTimeout(() => {
            // pause whatever is no longer visible once the crossfade is done
            ;[...openRefs.current, ...closeRefs.current].forEach((o) => {
              if (o && o !== v && !o.paused) o.pause()
            })
          }, 320)
          if (mode === 'open') trackCard(i)
        })
        .catch(() => {
          if (token === tokenRef.current) fail()
        })
    },
    [fail, trackCard, warm]
  )

  const reconcile = useCallback(() => {
    const want = targetRef.current
    const cur = curRef.current
    const phase = phaseRef.current
    if (phase === 'idle') {
      if (want !== null) run('open', want, 0, OPEN_RATE)
    } else if (phase === 'open') {
      if (want !== cur && cur !== null) run('close', cur, 0, CLOSE_RATE)
    } else if (phase === 'opening') {
      if (want !== cur && cur !== null) {
        // reverse from exactly where we are: close clips are the open clips played backwards
        const v = vid('open', cur)
        const d = v && v.duration && isFinite(v.duration) ? v.duration : DUR.open[cur]
        run('close', cur, d - (v ? v.currentTime : 0), CLOSE_RATE)
      }
    } else if (phase === 'closing') {
      if (want === cur && cur !== null) {
        const v = vid('close', cur)
        const d = v && v.duration && isFinite(v.duration) ? v.duration : DUR.close[cur]
        run('open', cur, d - (v ? v.currentTime : 0), OPEN_RATE)
      }
      // another wallet requested while closing: wait for 'ended', then reconcile opens it
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])

  const handleEnded = useCallback(
    (mode: 'open' | 'close', i: number) => {
      if (curRef.current !== i) return
      if (mode === 'open' && phaseRef.current === 'opening') {
        phaseRef.current = 'open'
        setCardFor(targetRef.current === i ? i : null)
        reconcile()
      } else if (mode === 'close' && phaseRef.current === 'closing') {
        phaseRef.current = 'idle'
        curRef.current = null
        setLayer(null)
        reconcile()
      }
    },
    [reconcile]
  )

  const select = useCallback(
    (i: number | null) => {
      touched.current = true
      const next = i === null || targetRef.current === i ? null : i
      targetRef.current = next
      setTarget(next)
      if (motionRef.current === 'poster') {
        setCardFor(next)
        return
      }
      if (next === null) setCardFor(null)
      reconcile()
    },
    [reconcile]
  )

  // Choose motion mode, warm clips gently, auto-open the first wallet.
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection
    if (reduce || conn?.saveData) {
      setMotion('poster')
      return
    }
    const idle =
      typeof window.requestIdleCallback === 'function'
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 2500 })
        : (cb: () => void) => window.setTimeout(cb, 800)
    const timers: number[] = []
    idle(() => {
      for (let i = 0; i < COUNT; i++) timers.push(window.setTimeout(() => warm('open', i), i * 500))
    })
    if (CFG.autoOpenFirst) {
      timers.push(
        window.setTimeout(() => {
          if (!touched.current) {
            targetRef.current = 0
            setTarget(0)
            reconcile()
          }
        }, 900)
      )
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      cancelAnimationFrame(rafRef.current)
      window.clearTimeout(fadeTimer.current)
    }
  }, [reconcile, warm])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && targetRef.current !== null) select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [select])

  // window.__hero – deterministic hook for automated checks
  useEffect(() => {
    const api = {
      get state() {
        return {
          phase: phaseRef.current,
          motion: motionRef.current,
          current: curRef.current === null ? null : curRef.current + 1,
          target: targetRef.current === null ? null : targetRef.current + 1,
        }
      },
      select(n: number) {
        if (n >= 1 && n <= COUNT && targetRef.current !== n - 1) select(n - 1)
      },
      close() {
        select(null)
      },
    }
    ;(window as unknown as { __hero?: typeof api }).__hero = api
    return () => {
      delete (window as unknown as { __hero?: typeof api }).__hero
    }
  }, [select])

  const dockProducts = useMemo(() => {
    const boss = products.find((p) => p.slug === 'lodos-pro-miknatisli-deri-cuzdan')
    const rest = products.filter((p) => p.slug !== 'lodos-pro-miknatisli-deri-cuzdan')
    return boss ? [boss, ...rest] : products
  }, [])

  const scrollDock = (dir: -1 | 1) => {
    const el = dockRef.current
    if (!el) return
    el.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  const isOpen = target !== null
  const card = cardFor !== null ? HERO_PRODUCTS[cardFor] : null

  const clip = (mode: 'open' | 'close', i: number) => {
    const c = CFG.clips[mode][i]
    return (
      <video
        key={`${mode}${i}`}
        ref={(el) => {
          if (mode === 'open') openRefs.current[i] = el
          else closeRefs.current[i] = el
        }}
        className={`hero-clip ${layer && layer.mode === mode && layer.i === i ? 'is-on' : ''}`}
        muted
        playsInline
        preload="none"
        tabIndex={-1}
        aria-hidden="true"
        disablePictureInPicture
        onEnded={() => handleEnded(mode, i)}
        onError={() => {
          if (curRef.current === i) fail()
        }}
      >
        <source src={c.webm} type="video/webm" />
        <source src={c.mp4} type="video/mp4" />
      </video>
    )
  }

  return (
    <section className="interactive-hero" id="hero" aria-label="Elons Leather İnteraktif Cüzdan Sahnesi">
      <div className="hero-viewport">
        <div className="hero-stage-shell">
          <div className="hero-stage-box">
            {/* Resting frame = first frame of every open clip; also the LCP image */}
            <img
              src={CFG.posters.s0}
              alt="Elons Leather el yapımı hakiki deri cüzdan koleksiyonu, antika sandık içinde"
              width={1280}
              height={720}
              fetchPriority="high"
              loading="eager"
              decoding="sync"
              className="hero-stage-poster"
            />

            {motion === 'poster' && target !== null && (
              <img
                key={target}
                src={CFG.posters.open[target]}
                alt={`${HERO_PRODUCTS[target].name} açık görünüm`}
                className="hero-open-poster"
                decoding="async"
              />
            )}

            {motion === 'video' && (
              <div className="hero-clip-layer" aria-hidden="true">
                {HERO_PRODUCTS.map((_, i) => clip('open', i))}
                {HERO_PRODUCTS.map((_, i) => clip('close', i))}
              </div>
            )}

            <div className="hero-vignette-overlay" aria-hidden="true" />

            <div className="hero-hotspots">
              {HERO_PRODUCTS.map((item, i) => {
                const selected = target === i
                const h = item.hotspot
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`hero-hotspot ${selected ? 'is-selected' : ''}`}
                    style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }}
                    aria-label={
                      selected ? `${item.name} cüzdanını kapat` : `${item.name} cüzdanını aç (${item.priceLabel})`
                    }
                    aria-pressed={selected}
                    onMouseEnter={() => warm('open', i)}
                    onFocus={() => warm('open', i)}
                    onClick={() => select(i)}
                  >
                    <span className="hero-hotspot-tip" aria-hidden="true">
                      {item.name} · {item.priceLabel}
                    </span>
                    {loading === i && <span className="hero-hotspot-loader" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Centered Editorial Headline */}
        <div className={`hero-headline-overlay ${isOpen ? 'is-dimmed' : ''}`}>
          <h1 className="hero-main-h1">
            Cebinizdeki dünyayı<br />
            <em>yeniden tanımlayın.</em>
          </h1>
          {!isOpen && (
            <p className="hero-idle-hint" aria-live="polite">
              <span className="hint-pulse-dot" aria-hidden="true" />
              İçini görmek için bir cüzdan seçin
            </p>
          )}
        </div>

        {/* Product card */}
        <div
          className={`hero-product-card-wrap ${card ? 'is-visible' : ''} ${card?.side === 'left' ? 'is-left' : ''}`}
          role="region"
          aria-label="Seçili cüzdan bilgisi"
          aria-live="polite"
          hidden={!card}
        >
          {card && (
            <div className="hero-product-card">
              <svg className="hero-card-stitch-svg" aria-hidden="true" viewBox="0 0 360 320" preserveAspectRatio="none">
                <rect
                  x="3"
                  y="3"
                  width="354"
                  height="314"
                  rx="14"
                  ry="14"
                  fill="none"
                  stroke="#B08D57"
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                  className="hero-card-stitch-rect"
                />
              </svg>

              <span className="hero-card-cat">{card.categoryLabel}</span>
              <h2 className="hero-card-title">{card.name}</h2>
              <p className="hero-card-price">{card.priceLabel}</p>
              <p className="hero-card-meta">
                {card.highlight} · {card.colors} renk
              </p>

              <div className="hero-card-actions">
                <Link to={card.url} className="hero-card-btn-primary">
                  Ürünü İncele →
                </Link>
                <button type="button" className="hero-card-btn-quiet" onClick={() => select(null)}>
                  Tüm modeller
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom 4-wallet selector */}
        <div className="hero-selector-bar">
          <div
            className="hero-selector-tablist"
            role="tablist"
            aria-label="Cüzdan seçici"
            onKeyDown={(e) => {
              const currentIdx = tabRefs.current.findIndex((el) => el === document.activeElement)
              if (e.key === 'ArrowRight') {
                e.preventDefault()
                tabRefs.current[(currentIdx + 1) % COUNT]?.focus()
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault()
                tabRefs.current[(currentIdx - 1 + COUNT) % COUNT]?.focus()
              } else if ((e.key === 'Enter' || e.key === ' ') && currentIdx >= 0) {
                e.preventDefault()
                select(currentIdx)
              }
            }}
          >
            {HERO_PRODUCTS.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[idx] = el
                }}
                type="button"
                role="tab"
                aria-selected={target === idx}
                className={`hero-selector-tab ${target === idx ? 'is-active' : ''}`}
                onMouseEnter={() => warm('open', idx)}
                onFocus={() => warm('open', idx)}
                onClick={() => select(idx)}
              >
                <span>{item.tabLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Crawlable SEO product links */}
        <nav className="sr-only" aria-label="Öne Çıkan Cüzdan Bağlantıları">
          {HERO_PRODUCTS.map((item) => (
            <Link key={item.id} to={item.url}>
              {item.name} - {item.priceLabel}
            </Link>
          ))}
        </nav>
      </div>

      {/* Horizontal Collection Dock (16 Models) */}
      <div className="apple-collection-dock">
        <div className="apple-dock-header">
          <div>
            <span className="apple-dock-eyebrow">Öne Çıkan Modeller</span>
            <h2 className="apple-dock-title">Atölye Koleksiyonu · {products.length} Model</h2>
          </div>
          <div className="apple-dock-actions">
            <Link to="/kategoriler/" className="apple-dock-all-link">
              Tüm Ürünleri Gör →
            </Link>
          </div>
        </div>

        <div className="apple-dock-carousel">
          <button
            type="button"
            className="dock-edge-arrow is-prev"
            onClick={() => scrollDock(-1)}
            aria-label="Önceki modeller"
          >
            ‹
          </button>

          <div className="apple-dock-track" ref={dockRef}>
            {dockProducts.map((prod) => {
              const firstVariant = prod.variants[0]
              const thumb = firstVariant?.images[0]?.thumb || firstVariant?.images[0]?.full || ''
              const price = getProductStartingPrice(prod)
              return (
                <Link key={prod.slug} to={`/urun/${prod.slug}/`} className="apple-dock-card">
                  <div className="apple-dock-thumb">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={prod.name}
                        width={300}
                        height={300}
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                  </div>
                  <div className="apple-dock-label">
                    <strong>{prod.modelName}</strong>
                    <span className="apple-dock-category">{prod.productType}</span>
                    {price !== null ? (
                      <span className="apple-dock-price">{formatPrice(price)}</span>
                    ) : (
                      <span className="apple-dock-price-pending">Fiyat Güncelleniyor</span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>

          <button
            type="button"
            className="dock-edge-arrow is-next"
            onClick={() => scrollDock(1)}
            aria-label="Sonraki modeller"
          >
            ›
          </button>
        </div>
      </div>
    </section>
  )
}

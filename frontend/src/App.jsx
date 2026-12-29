import React, { useEffect, useRef, useState } from 'react'

const CANVAS_W = 960
const CANVAS_H = 540

const STARTER_SCENE = [
  { instanceId: 'bg_1', assetId: 'bg_city_noir', name: 'City Noir Skyline', x: 0, y: 0, endX: 0, endY: 0, zIndex: 0, scale: 1, state: 'idle', behavior: 'Static', lipSync: false },
  { instanceId: 'lamp_1', assetId: 'prop_streetlamp', name: 'Street Lamp', x: 780, y: 345, endX: 780, endY: 345, zIndex: 11, scale: 1, state: 'idle', behavior: 'Static', lipSync: false },
  { instanceId: 'desk_1', assetId: 'desk_laptop', name: 'Laptop Desk', x: 600, y: 405, endX: 600, endY: 405, zIndex: 12, scale: 1, state: 'idle', behavior: 'Static', lipSync: false },
  { instanceId: 'bird_1', assetId: 'bird_pigeon', name: 'Sky Pigeon', x: 80, y: 110, endX: 80, endY: 110, zIndex: 15, scale: 1, state: 'idle', behavior: 'SineWaveFlight', lipSync: false },
  { instanceId: 'hero_1', assetId: 'hero_agent', name: 'Noir Agent (Hero)', x: 140, y: 405, endX: 555, endY: 405, zIndex: 20, scale: 1, state: 'idle', behavior: 'AutoWalk', lipSync: true },
]

export default function App() {
  const [assets, setAssets] = useState([])
  const [entities, setEntities] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [duration, setDuration] = useState(5)
  const [currentTime, setCurrentTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [affordances, setAffordances] = useState([])
  const [shaclReport, setShaclReport] = useState(null)
  const [toast, setToast] = useState('')
  const [exportResult, setExportResult] = useState(null)
  const [rendering, setRendering] = useState(false)
  const [dragOverCanvas, setDragOverCanvas] = useState(false)

  // Custom sprite uploader state
  const [uploadLabel, setUploadLabel] = useState('')
  const [uploadCategory, setUploadCategory] = useState('Character')
  const [uploadFrames, setUploadFrames] = useState(1)
  const [uploadFile, setUploadFile] = useState(null)

  // Voice / Lip-sync state
  const [audioFile, setAudioFile] = useState(null)
  const [lipSyncCues, setLipSyncCues] = useState([])
  const audioElRef = useRef(null)

  const canvasRef = useRef(null)
  const imagesRef = useRef({})
  const dragRef = useRef({ active: false, id: null, offsetX: 0, offsetY: 0 })

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3400)
  }

  const preloadAssets = (list) => {
    list.forEach((a) => {
      Object.values(a.sprites).forEach((file) => {
        if (!imagesRef.current[file]) {
          const img = new Image()
          img.src = `/assets/${file}`
          imagesRef.current[file] = img
        }
      })
    })
  }

  const fetchCatalog = async (seedStarter = false) => {
    try {
      const r = await fetch('/api/assets')
      const data = await r.json()
      const list = data.assets || []
      setAssets(list)
      preloadAssets(list)
      if (seedStarter && list.length > 0) {
        setEntities(STARTER_SCENE)
        setSelectedId('hero_1')
      }
    } catch {
      showToast('Backend not reachable on :8000 — run start.sh or VS Code Task')
    }
  }

  useEffect(() => {
    fetchCatalog(true)
  }, [])

  // Keyboard shortcuts: Space = Play/Pause, Delete = Remove selected entity
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.code === 'Space') {
        e.preventDefault()
        setIsPlaying((p) => !p)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        setEntities((prev) => prev.filter((ent) => ent.instanceId !== selectedId))
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  // Sync audio playback with Play/Pause
  useEffect(() => {
    const el = audioElRef.current
    if (!el || !audioFile) return
    if (isPlaying) {
      el.currentTime = currentTime
      el.play().catch(() => {})
    } else {
      el.pause()
    }
  }, [isPlaying, audioFile])

  // Query KG affordances
  useEffect(() => {
    if (entities.length === 0) return
    fetch('/api/kg/affordances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duration, entities }),
    })
      .then((r) => r.json())
      .then((d) => setAffordances(d.affordances || []))
      .catch(() => {})
  }, [entities, duration])

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return
    let raf
    let last = performance.now()
    const tick = (now) => {
      const dt = (now - last) / 1000
      last = now
      setCurrentTime((prev) => {
        const next = prev + dt
        if (next >= duration) {
          if (audioElRef.current) {
            audioElRef.current.currentTime = 0
          }
          return 0
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [isPlaying, duration])

  const isSpeakingAt = (t) => {
    for (const c of lipSyncCues) {
      if (t >= c.start && t <= c.end) return Boolean(c.speaking)
    }
    return false
  }

  // 60 FPS Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const catalog = Object.fromEntries(assets.map((a) => [a.id, a]))
    const affMap = Object.fromEntries(affordances.map((a) => [a.characterInstanceId, a.action]))

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    ctx.fillStyle = '#0a0a0c'
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

    const progress = duration > 0 ? currentTime / duration : 0
    const sorted = [...entities].sort((a, b) => a.zIndex - b.zIndex)

    sorted.forEach((ent) => {
      const meta = catalog[ent.assetId]
      if (!meta) return

      const endX = ent.endX ?? ent.x
      const endY = ent.endY ?? ent.y
      let curX = ent.x + (endX - ent.x) * progress
      let curY = ent.y + (endY - ent.y) * progress
      let flipX = endX < ent.x
      let activeState = ent.state || 'idle'

      if (ent.behavior === 'SineWaveFlight') {
        curX = ((ent.x + currentTime * 140) % (CANVAS_W + 80)) - 40
        curY = ent.y + Math.sin(currentTime * 4.0) * 24
        flipX = false
        activeState = 'idle'
      } else if (ent.behavior === 'AutoWalk') {
        const dist = Math.hypot(endX - ent.x, endY - ent.y)
        if (dist > 4 && progress < 0.92 && isPlaying) {
          activeState = 'walk'
        } else if (ent.lipSync && isSpeakingAt(currentTime) && isPlaying) {
          activeState = 'talk'
        } else if (affMap[ent.instanceId] && activeState === 'idle') {
          activeState = affMap[ent.instanceId]
        }
      }

      const file = meta.sprites[activeState] || meta.sprites.idle
      const img = imagesRef.current[file]
      if (!img || !img.complete) return

      const animFrame = Math.floor(currentTime * 8) % Math.max(1, meta.frameCount)
      const sx = animFrame * meta.frameWidth
      const dw = meta.frameWidth * (ent.scale || 1)
      const dh = meta.frameHeight * (ent.scale || 1)

      ctx.save()
      if (flipX) {
        ctx.translate(curX + dw, curY)
        ctx.scale(-1, 1)
        ctx.drawImage(img, sx, 0, meta.frameWidth, meta.frameHeight, 0, 0, dw, dh)
      } else {
        ctx.drawImage(img, sx, 0, meta.frameWidth, meta.frameHeight, curX, curY, dw, dh)
      }
      ctx.restore()

      // Selection box + motion path preview
      if (ent.instanceId === selectedId && meta.category !== 'Background') {
        ctx.strokeStyle = '#dc2626'
        ctx.lineWidth = 1.5
        ctx.strokeRect(curX - 2, curY - 2, dw + 4, dh + 4)

        if (Math.hypot(endX - ent.x, endY - ent.y) > 4) {
          ctx.save()
          ctx.setLineDash([6, 4])
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.75)'
          ctx.beginPath()
          ctx.moveTo(ent.x + dw / 2, ent.y + dh / 2)
          ctx.lineTo(endX + dw / 2, endY + dh / 2)
          ctx.stroke()
          ctx.fillStyle = '#dc2626'
          ctx.beginPath()
          ctx.arc(endX + dw / 2, endY + dh / 2, 4, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }
    })
  }, [assets, entities, currentTime, duration, selectedId, affordances, isPlaying, lipSyncCues])

  const getCanvasCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    }
  }

  // Semantic Drop -> asks KG for placement rules
  const handleAddAsset = async (asset, dropX = 240, dropY = 300) => {
    const res = await fetch('/api/kg/placement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assetId: asset.id, dropX, dropY }),
    })
    const rule = await res.json()
    const newEnt = {
      instanceId: `${asset.id}_${Date.now().toString().slice(-4)}`,
      assetId: asset.id,
      name: asset.label,
      x: rule.snappedX,
      y: rule.snappedY,
      endX: rule.snappedX,
      endY: rule.snappedY,
      zIndex: rule.zIndex,
      scale: 1,
      state: 'idle',
      behavior: rule.behavior,
      lipSync: asset.category === 'Character',
    }
    setEntities((prev) => {
      // Replace existing background cleanly if dropping a new background
      if (asset.category === 'Background') {
        const filtered = prev.filter((e) => e.zIndex !== 0)
        return [newEnt, ...filtered]
      }
      return [...prev, newEnt]
    })
    setSelectedId(newEnt.instanceId)
    showToast(rule.ruleApplied)
  }

  // HTML5 Drag & Drop directly onto Canvas
  const onAssetDragStart = (e, asset) => {
    e.dataTransfer.setData('application/json', JSON.stringify(asset))
  }

  const onCanvasDragOver = (e) => {
    e.preventDefault()
    setDragOverCanvas(true)
  }

  const onCanvasDragLeave = () => setDragOverCanvas(false)

  const onCanvasDrop = (e) => {
    e.preventDefault()
    setDragOverCanvas(false)
    const raw = e.dataTransfer.getData('application/json')
    if (!raw) return
    const asset = JSON.parse(raw)
    const { x, y } = getCanvasCoords(e)
    handleAddAsset(asset, x, y)
  }

  // Mouse drag to reposition selected entity on stage
  const onCanvasMouseDown = (e) => {
    const { x, y } = getCanvasCoords(e)
    const catalog = Object.fromEntries(assets.map((a) => [a.id, a]))
    const hit = [...entities]
      .sort((a, b) => b.zIndex - a.zIndex)
      .find((ent) => {
        const m = catalog[ent.assetId]
        if (!m || m.category === 'Background') return false
        const dw = m.frameWidth * (ent.scale || 1)
        const dh = m.frameHeight * (ent.scale || 1)
        return x >= ent.x && x <= ent.x + dw && y >= ent.y && y <= ent.y + dh
      })
    if (hit) {
      setSelectedId(hit.instanceId)
      dragRef.current = { active: true, id: hit.instanceId, offsetX: x - hit.x, offsetY: y - hit.y }
    }
  }

  const onCanvasMouseMove = (e) => {
    if (!dragRef.current.active) return
    const { x, y } = getCanvasCoords(e)
    const nx = Math.round(x - dragRef.current.offsetX)
    const ny = Math.round(y - dragRef.current.offsetY)
    setEntities((prev) =>
      prev.map((ent) => (ent.instanceId === dragRef.current.id ? { ...ent, x: nx, y: ny } : ent))
    )
  }

  const onCanvasMouseUp = () => {
    dragRef.current.active = false
  }

  const updateSelected = (patch) => {
    setEntities((prev) =>
      prev.map((ent) => (ent.instanceId === selectedId ? { ...ent, ...patch } : ent))
    )
  }

  const deleteSelected = () => {
    if (!selectedId) return
    setEntities((prev) => prev.filter((ent) => ent.instanceId !== selectedId))
    setSelectedId(null)
  }

  const duplicateSelected = () => {
    const src = entities.find((e) => e.instanceId === selectedId)
    if (!src) return
    const copy = {
      ...src,
      instanceId: `${src.assetId}_${Date.now().toString().slice(-4)}`,
      x: src.x + 30,
      endX: (src.endX ?? src.x) + 30,
    }
    setEntities((prev) => [...prev, copy])
    setSelectedId(copy.instanceId)
  }

  // Upload custom PNG sprite sheet -> registers in KG automatically
  const handleUploadSprite = async (e) => {
    e.preventDefault()
    if (!uploadFile || !uploadLabel.trim()) return
    const fd = new FormData()
    fd.append('file', uploadFile)
    fd.append('label', uploadLabel.trim())
    fd.append('category', uploadCategory)
    fd.append('frameCount', String(uploadFrames))
    const res = await fetch('/api/assets/upload', { method: 'POST', body: fd })
    if (res.ok) {
      setUploadLabel('')
      setUploadFile(null)
      await fetchCatalog(false)
      showToast(`Added "${uploadLabel}" to Knowledge Graph!`)
    } else {
      showToast('Upload failed — make sure file is a PNG')
    }
  }

  // Upload voiceover WAV/MP3 -> runs offline lip-sync
  const handleAudioUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/audio/upload', { method: 'POST', body: fd })
    if (res.ok) {
      const data = await res.json()
      setAudioFile(data.filename)
      setLipSyncCues(data.lipSyncCues || [])
      showToast(`Voice track loaded (${(data.lipSyncCues || []).length} lip-sync cues)`)
    }
  }

  const runShaclLint = async () => {
    const res = await fetch('/api/kg/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duration, entities }),
    })
    const report = await res.json()
    setShaclReport(report)
    showToast(report.conforms ? 'SHACL: Scene is 100% valid!' : `SHACL found ${report.violationCount} issue(s)`)
  }

  const handleExport = async () => {
    setRendering(true)
    setExportResult(null)
    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          width: CANVAS_W,
          height: CANVAS_H,
          fps: 24,
          duration,
          audioFile,
          lipSyncCues,
          entities,
        }),
      })
      const data = await res.json()
      setExportResult(data)
      showToast(`Exported ${data.filename} (${data.frames} frames)`)
    } finally {
      setRendering(false)
    }
  }

  const selected = entities.find((e) => e.instanceId === selectedId)

  return (
    <div className="studio">
      {audioFile && <audio ref={audioElRef} src={`/audio/${audioFile}`} />}

      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          SPRITEGRAPH STUDIO <span style={{ color: 'var(--muted)', fontWeight: 400 }}>v1.0 · OFFLINE KG 2D ENGINE</span>
        </div>
        <div className="topbar-actions">
          <button className="btn" onClick={() => { setEntities(STARTER_SCENE); setSelectedId('hero_1') }}>Reset Demo</button>
          <button className="btn" onClick={runShaclLint}>Validate Scene (SHACL)</button>
          <button className="btn btn-primary" onClick={handleExport} disabled={rendering}>
            {rendering ? 'Rendering...' : 'Export Video (FFmpeg)'}
          </button>
        </div>
      </header>

      <div className="workspace">
        {/* Left: KG Asset Library + Custom Sprite Uploader */}
        <aside className="sidebar">
          <div>
            <div className="section-title">KG Asset Library</div>
            <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 10 }}>
              Drag any sprite onto the stage (or click). KG auto-snaps zones &amp; behaviors.
            </p>
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="asset-card"
                draggable
                onDragStart={(e) => onAssetDragStart(e, asset)}
                onClick={() => handleAddAsset(asset)}
              >
                <div className="asset-name">{asset.label}</div>
                <div className="asset-meta">
                  {asset.category} · {asset.preferredZone} · {asset.defaultBehavior}
                </div>
              </div>
            ))}
          </div>

          <form className="card" onSubmit={handleUploadSprite}>
            <div className="section-title">Add Your Own Sprite (PNG)</div>
            <div className="field">
              <label>Asset Name</label>
              <input value={uploadLabel} onChange={(e) => setUploadLabel(e.target.value)} placeholder="e.g. Samurai Walk" required />
            </div>
            <div className="field-row">
              <div className="field">
                <label>KG Class</label>
                <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                  <option value="Character">Character</option>
                  <option value="FlyingProp">FlyingProp (Sky)</option>
                  <option value="Furniture">Furniture (Floor)</option>
                  <option value="Background">Background</option>
                </select>
              </div>
              <div className="field">
                <label>Frames (Horizontal)</label>
                <input type="number" min={1} max={32} value={uploadFrames} onChange={(e) => setUploadFrames(Number(e.target.value))} />
              </div>
            </div>
            <div className="field" style={{ marginTop: 8 }}>
              <input type="file" accept="image/png" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 8 }}>
              Register in Knowledge Graph
            </button>
          </form>
        </aside>

        {/* Center: Interactive 16:9 Stage */}
        <main className="stage-wrap">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className={dragOverCanvas ? 'drag-over' : ''}
            onDragOver={onCanvasDragOver}
            onDragLeave={onCanvasDragLeave}
            onDrop={onCanvasDrop}
            onMouseDown={onCanvasMouseDown}
            onMouseMove={onCanvasMouseMove}
            onMouseUp={onCanvasMouseUp}
            onMouseLeave={onCanvasMouseUp}
          />
          {toast && <div className="toast">{toast}</div>}
        </main>

        {/* Right: Inspector, Voice Lip-Sync, Affordances & SHACL */}
        <aside className="inspector">
          {selected && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="section-title" style={{ marginBottom: 0 }}>Selected Entity</div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button className="btn" style={{ padding: '3px 7px', fontSize: 11 }} onClick={duplicateSelected}>Copy</button>
                  <button className="btn btn-danger" style={{ padding: '3px 7px', fontSize: 11 }} onClick={deleteSelected}>Del</button>
                </div>
              </div>
              <div style={{ fontWeight: 600, fontSize: 13, marginTop: 6 }}>{selected.name}</div>
              <div className="field-row">
                <div className="field">
                  <label>Start X</label>
                  <input type="number" value={selected.x} onChange={(e) => updateSelected({ x: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>Start Y</label>
                  <input type="number" value={selected.y} onChange={(e) => updateSelected({ y: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>End X (Walk To)</label>
                  <input type="number" value={selected.endX} onChange={(e) => updateSelected({ endX: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>End Y</label>
                  <input type="number" value={selected.endY} onChange={(e) => updateSelected({ endY: Number(e.target.value) })} />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>State Override</label>
                  <select value={selected.state} onChange={(e) => updateSelected({ state: e.target.value })}>
                    <option value="idle">Idle (Auto)</option>
                    <option value="walk">Walk</option>
                    <option value="work">Work</option>
                    <option value="talk">Talk</option>
                  </select>
                </div>
                <div className="field">
                  <label>Scale</label>
                  <input type="number" step="0.1" min="0.2" max="3" value={selected.scale} onChange={(e) => updateSelected({ scale: Number(e.target.value) })} />
                </div>
              </div>
              <label className="checkbox-row">
                <input type="checkbox" checked={Boolean(selected.lipSync)} onChange={(e) => updateSelected({ lipSync: e.target.checked })} />
                Sync mouth to uploaded voice track
              </label>
            </div>
          )}

          <div className="card">
            <div className="section-title">Offline Voice &amp; Lip-Sync</div>
            <input type="file" accept=".wav,.ogg,.mp3" onChange={handleAudioUpload} style={{ fontSize: 11, width: '100%' }} />
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
              {audioFile ? `Active: ${audioFile} (${lipSyncCues.length} cues)` : 'Upload a .wav/.mp3 to auto-animate Talk frames & mux into MP4.'}
            </div>
          </div>

          <div className="card">
            <div className="section-title">KG Affordances (Live)</div>
            {affordances.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Move a Character near Laptop Desk to trigger Work affordance.
              </div>
            ) : (
              affordances.map((a, i) => (
                <div key={i} style={{ fontSize: 12, marginBottom: 6 }}>
                  <span className="badge badge-info">{a.action}</span> {a.message}
                </div>
              ))
            )}
          </div>

          <div className="card">
            <div className="section-title">SHACL Scene Linter</div>
            {!shaclReport ? (
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Click "Validate Scene" to check gravity, sky bounds &amp; duration.
              </div>
            ) : shaclReport.conforms ? (
              <span className="badge badge-ok">PASS — 0 Violations</span>
            ) : (
              <div>
                <span className="badge badge-err">{shaclReport.violationCount} Violation(s)</span>
                {shaclReport.violations.map((v, i) => (
                  <div key={i} style={{ fontSize: 11, color: '#fca5a5', marginTop: 6 }}>
                    • {v.message}
                  </div>
                ))}
              </div>
            )}
          </div>

          {exportResult && (
            <div className="card">
              <div className="section-title">Export Ready</div>
              <a
                href={exportResult.url}
                download={exportResult.filename}
                className="btn btn-primary"
                style={{ display: 'inline-block', textDecoration: 'none' }}
              >
                Download {exportResult.filename}
              </a>
              {exportResult.note && (
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>{exportResult.note}</div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom: Timeline */}
      <footer className="timeline">
        <div className="timeline-controls">
          <button className="btn btn-primary" onClick={() => setIsPlaying((p) => !p)}>
            {isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          </button>
          <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
            {currentTime.toFixed(2)}s / {duration}s
          </span>
          <input
            className="scrubber"
            type="range"
            min={0}
            max={duration}
            step={0.05}
            value={currentTime}
            onChange={(e) => setCurrentTime(Number(e.target.value))}
          />
          <label style={{ fontSize: 11, color: 'var(--muted)' }}>
            Duration (s):
            <input
              type="number"
              min={1}
              max={60}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              style={{ width: 52, marginLeft: 6, background: 'var(--bg)', color: '#fff', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 6px' }}
            />
          </label>
        </div>
        <div className="tracks">
          {entities.map((ent) => (
            <div
              key={ent.instanceId}
              className={`track-row ${ent.instanceId === selectedId ? 'active' : ''}`}
              onClick={() => setSelectedId(ent.instanceId)}
            >
              <span>{ent.name}</span>
              <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                ({ent.x}, {ent.y}) → ({ent.endX}, {ent.endY}) · {ent.behavior}
              </span>
            </div>
          ))}
        </div>
      </footer>
    </div>
  )
}

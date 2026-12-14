/* ACE Music 工作室 —— 工作台 UI（原生 JS，零依赖，可挂载到页面或 DSH 面板的 Shadow DOM） */
export function mount(root, api) {
  root.innerHTML = template()
  const $ = (s) => root.querySelector(s)
  const $$ = (s) => Array.from(root.querySelectorAll(s))

  const state = {
    backend: 'api',
    job: null,
    pollTimer: null,
    library: [],
    status: null,
    playing: null,
  }

  /* ───────────────────────── Prompt 编排数据 ───────────────────────── */

  const GROUPS = [
    { key: 'genre', label: '流派', options: [
      ['Lo-fi hip hop', 'Lo-fi hip hop'], ['City pop', 'Japanese city pop'], ['Synthwave', '80s synthwave'],
      ['R&B', '90s R&B'], ['Mandarin pop', 'Mandarin pop ballad'], ['Folk', 'acoustic folk'],
      ['Jazz', 'smooth jazz'], ['Electronic', 'melodic electronic'], ['Cinematic', 'cinematic orchestral'],
      ['Gufeng', 'Chinese guofeng pop'], ['Rock', 'indie rock'], ['Dream pop', 'dream pop'],
    ] },
    { key: 'mood', label: '情绪', options: [
      ['治愈', 'warm and comforting'], ['忧郁', 'melancholic'], ['明亮', 'uplifting and bright'],
      ['慵懒', 'laid-back'], ['深夜', 'late-night introspective'], ['复古', 'nostalgic retro'],
      ['辽阔', 'expansive'], ['紧张', 'tense and driving'],
    ] },
    { key: 'vocal', label: '人声', options: [
      ['温暖男声', 'mellow male vocal'], ['清澈女声', 'clear female vocal'], ['气声女声', 'airy breathy female vocal'],
      ['沙哑男声', 'raspy male vocal'], ['合唱', 'layered harmonies'], ['童声感', 'youthful light vocal'],
      ['纯音乐', 'instrumental'],
    ] },
    { key: 'inst', label: '乐器', options: [
      ['Rhodes 电钢', 'warm Rhodes'], ['指弹吉他', 'fingerpicked acoustic guitar'], ['钢琴', 'soft piano'],
      ['合成器铺底', 'shimmering synth pads'], ['弦乐', 'lush strings'], ['萨克斯', 'saxophone'],
      ['鼓机', 'punchy drum machine'], ['真鼓', 'live drums'], ['贝斯', 'round bass'], ['古筝', 'guzheng'],
    ] },
    { key: 'prod', label: '质感', options: [
      ['磁带底噪', 'tape hiss and vinyl crackle'], ['干净现代', 'clean modern production'],
      ['大混响', 'wide reverb'], ['窄声场', 'intimate close-mic'], ['现场感', 'live room feel'],
      ['低保真', 'lo-fi texture'],
    ] },
    { key: 'tempo', label: '速度', options: [
      ['慢 60', '60 BPM'], ['中慢 75', '75 BPM'], ['中速 90', '90 BPM'], ['轻快 110', '110 BPM'], ['快 128', '128 BPM'],
    ] },
  ]

  const PRESETS = [
    {
      name: '深夜 Lo-fi',
      picks: { genre: ['Lo-fi hip hop'], mood: ['深夜', '慵懒'], vocal: ['温暖男声'], inst: ['Rhodes 电钢', '真鼓'], prod: ['磁带底噪'], tempo: ['中慢 75'] },
      caption: 'Warm lo-fi hip hop, mellow male vocal, dusty boom-bap drums, warm Rhodes chords, tape hiss, 75 BPM',
      lyrics: '[Verse]\n霓虹落在窗台\n咖啡凉了半杯\n[Chorus]\n慢一点 再慢一点\n别让夜色催人走',
    },
    {
      name: 'City Pop 夜车',
      picks: { genre: ['City pop'], mood: ['复古', '明亮'], vocal: ['清澈女声'], inst: ['合成器铺底', '贝斯', '鼓机'], prod: ['干净现代'], tempo: ['轻快 110'] },
      caption: 'Japanese city pop, bright clear female vocal, shimmering synth pads, groovy bass, punchy drum machine, 110 BPM',
      lyrics: '[Verse]\n高架上的灯一盏盏后退\n[Chorus]\n把窗摇下来 让风替我说话',
    },
    {
      name: '电影感弦乐',
      picks: { genre: ['Cinematic'], mood: ['辽阔'], vocal: ['纯音乐'], inst: ['弦乐', '钢琴'], prod: ['大混响'], tempo: ['中速 90'] },
      caption: 'Cinematic orchestral, soaring lush strings, soft piano, wide reverb, expansive and emotional, 90 BPM',
      lyrics: '',
    },
    {
      name: '国风叙事',
      picks: { genre: ['Gufeng'], mood: ['忧郁'], vocal: ['气声女声'], inst: ['古筝', '弦乐'], prod: ['大混响'], tempo: ['慢 60'] },
      caption: 'Chinese guofeng pop, airy female vocal, guzheng and lush strings, wide reverb, melancholic storytelling, 60 BPM',
      lyrics: '[Verse]\n一纸山河 落笔成霜\n[Chorus]\n故人来时 雪满长廊',
    },
  ]

  const LYRIC_TAGS = ['[Intro]', '[Verse]', '[Pre-Chorus]', '[Chorus]', '[Bridge]', '[Outro]']

  /* ───────────────────────── 小工具 ───────────────────────── */

  function toast(msg, bad = false) {
    const t = $('#toast')
    if (!t) return
    t.textContent = msg
    t.className = 'toast show' + (bad ? ' bad' : '')
    clearTimeout(toast.timer)
    toast.timer = setTimeout(() => { t.className = 'toast' }, 3200)
  }

  async function call(method, params) {
    return api.call(method, params)
  }

  function fmtTime(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  }
  function fmtDur(sec) {
    if (!sec && sec !== 0) return ''
    const s = Math.round(Number(sec))
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }

  /* ───────────────────────── 编排 UI ───────────────────────── */

  function renderGroups() {
    const wrap = $('#chip-groups')
    wrap.innerHTML = GROUPS.map((g) =>
      '<div class="chip-group" data-group="' + g.key + '"><span>' + g.label + '</span><div class="chips">' +
      g.options.map((o) => '<button class="chip" data-group="' + g.key + '" data-text="' + esc(o[1]) + '">' + esc(o[0]) + '</button>').join('') +
      '</div></div>'
    ).join('')
    wrap.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip')
      if (!chip) return
      if (chip.dataset.group === 'vocal') {
        $$('.chip.on').filter((c) => c.dataset.group === 'vocal').forEach((c) => { if (c !== chip) c.classList.remove('on') })
      }
      chip.classList.toggle('on')
    })
  }

  function renderPresets() {
    const wrap = $('#presets')
    wrap.innerHTML = PRESETS.map((p, i) => '<button class="preset" data-i="' + i + '">' + esc(p.name) + '</button>').join('')
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.preset')
      if (!btn) return
      const preset = PRESETS[Number(btn.dataset.i)]
      $$('.chip.on').forEach((c) => c.classList.remove('on'))
      for (const [group, labels] of Object.entries(preset.picks || {})) {
        for (const label of labels) {
          const def = GROUPS.find((g) => g.key === group)
          const opt = def && def.options.find((o) => o[0] === label)
          if (!opt) continue
          const node = $$('.chip').find((c) => c.dataset.group === group && c.dataset.text === opt[1])
          if (node) node.classList.add('on')
        }
      }
      $('#caption').value = preset.caption
      if (preset.lyrics !== undefined) $('#lyrics').value = preset.lyrics
      updateCounts()
      toast('已载入预设：' + preset.name)
    })
  }

  function renderLyricTags() {
    const wrap = $('#lyric-tags')
    wrap.innerHTML = LYRIC_TAGS.map((t) => '<button class="preset" data-tag="' + t + '">' + t + '</button>').join('')
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.preset')
      if (!btn) return
      insertAtCursor($('#lyrics'), btn.dataset.tag + '\n')
    })
  }

  function insertAtCursor(area, text) {
    const start = area.selectionStart ?? area.value.length
    const end = area.selectionEnd ?? area.value.length
    const before = area.value.slice(0, start)
    const needsNewline = before && !before.endsWith('\n')
    area.value = before + (needsNewline ? '\n' : '') + text + area.value.slice(end)
    area.selectionStart = area.selectionEnd = area.value.length
    area.focus()
    updateCounts()
  }

  function composeCaption() {
    const parts = []
    for (const g of GROUPS) {
      const picked = $$('.chip.on').filter((c) => c.dataset.group === g.key).map((c) => c.dataset.text)
      parts.push(...picked)
    }
    if (!parts.length) { toast('先选几个标签吧', true); return }
    $('#caption').value = parts.join(', ')
    updateCounts()
    toast('Caption 已生成，可继续手改')
  }

  function randomize() {
    $$('.chip.on').forEach((c) => c.classList.remove('on'))
    for (const g of GROUPS) {
      const picks = g.key === 'vocal' ? 1 : (Math.random() < 0.65 ? 1 : 2)
      const shuffled = [...g.options].sort(() => Math.random() - 0.5).slice(0, picks)
      for (const o of shuffled) {
        const node = $$('.chip').find((c) => c.dataset.group === g.key && c.dataset.text === o[1])
        if (node) node.classList.add('on')
      }
    }
    composeCaption()
  }

  function updateCounts() {
    const cap = $('#caption')
    $('#caption-count').textContent = cap.value.length + ' / 2000'
    const lines = $('#lyrics').value.split('\n').filter((l) => l.trim())
    const sung = lines.filter((l) => !/^\[.*\]$/.test(l.trim()))
    $('#lyric-stats').textContent = sung.length + ' 行歌词 · ' + sung.join('').length + ' 字'
  }

  function tidyLyrics() {
    const out = $('#lyrics').value
      .split('\n')
      .map((l) => l.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\s*\[(verse|chorus|bridge|intro|outro|pre-chorus|hook)\]\s*$/gim, (m, tag) => '[' + tag.replace(/\b\w/g, (c) => c.toUpperCase()) + ']')
      .trim()
    $('#lyrics').value = out
    updateCounts()
    toast('歌词格式已整理')
  }

  /* ───────────────────────── 生成 ───────────────────────── */

  function payload() {
    const formats = $$('input[name="fmt"]:checked').map((i) => i.value)
    const dur = Number($('#duration').value)
    return {
      caption: $('#caption').value.trim(),
      lyrics: $('#lyrics').value,
      model: $('#model').value,
      formats: formats.length ? formats : ['mp3'],
      duration_sec: dur >= 30 ? dur : undefined,
      instrumental: $('#instrumental').checked,
      abc: $('#abc').value.trim() || undefined,
      title: $('#caption').value.trim().slice(0, 40),
    }
  }

  async function generate() {
    const body = payload()
    if (!body.caption) { toast('先写 Caption（或点「生成 Caption」）', true); return }
    const btn = $('#generate')
    btn.disabled = true
    btn.textContent = '提交中…'
    stopPolling()
    setJob({ backend: state.backend, status: 'submitting' })
    try {
      const res = state.backend === 'mcp'
        ? await call('mcp/generate', body)
        : await call('generate', { ...body, backend: state.backend === 'auto' ? undefined : state.backend })
      const job = res.job
      state.job = { ...job, startedAt: Date.now() }
      renderJob()
      if (job.backend === 'mcp') pollMcp(job.ids)
      else pollApi(job.taskId || job.jobId)
    } catch (err) {
      renderError(err)
    } finally {
      btn.disabled = false
      btn.textContent = '生成音乐'
    }
  }

  function setJob(job) {
    state.job = job
    renderJob()
  }

  function renderJob() {
    const job = state.job
    const body = $('#job-body')
    const pill = $('#job-pill')
    if (!job) {
      pill.textContent = '空闲'; pill.className = 'pill'
      body.innerHTML = '<p class="empty">填好左侧 Prompt，按「生成音乐」。<br />任务会实时显示状态，完成后可直接试听、存进曲库。</p>'
      return
    }
    const statusMap = {
      submitting: ['提交中', 'running'], queued: ['排队中', 'running'], running: ['生成中', 'running'],
      writing: ['写作中', 'running'], rendering: ['渲染中', 'running'],
      succeeded: ['已完成', 'ok'], ready: ['已完成', 'ok'], failed: ['失败', 'bad'], timeout: ['等待超时', 'bad'],
    }
    const pair = statusMap[job.status] || [job.status, '']
    pill.textContent = pair[0]
    pill.className = 'pill ' + pair[1]

    const running = ['submitting', 'queued', 'running', 'writing', 'rendering'].includes(job.status)
    const head = []
    head.push('<div class="job-head"><span>' + (job.backend === 'mcp' ? 'MCP（订阅额度）' : 'REST API') + '</span>')
    if (job.taskId || job.jobId) head.push('<code>' + esc(job.taskId || job.jobId) + '</code>')
    if (job.priceUsd) head.push('<span>$' + esc(job.priceUsd) + '</span>')
    head.push('</div>')

    const bar = running ? '<div class="bar indeterminate"><i></i></div>' : (job.status === 'succeeded' || job.status === 'ready' ? '<div class="bar"><i style="width:100%"></i></div>' : '')

    let main = ''
    if (running) main = '<p class="empty">' + (job.backend === 'mcp' ? 'MCP 一般 1–3 分钟出两版，20 秒轮询一次…' : '通常十几秒到一分钟；状态会自动刷新。') + '</p>'

    if (job.songs && job.songs.length) {
      main += job.songs.map((s, i) => {
        const src = s.audioUrl || ''
        const title = esc(s.title || ('版本 ' + (i + 1)))
        const meta = [s.durationSec ? fmtDur(s.durationSec) : null, s.status === 'ready' ? '就绪' : s.status].filter(Boolean).join(' · ')
        return '<div class="player-card">' +
          '<div class="row"><span class="title">' + title + '</span><span class="muted" style="margin-left:auto;color:#5f6a80;font-size:12px">' + esc(meta) + '</span></div>' +
          (src ? '<audio controls preload="none" src="' + esc(src) + '"></audio>' : '') +
          '<div class="row">' +
          (job.backend === 'api'
            ? '<button class="ghost" data-save="' + esc(job.taskId || '') + '">保存到曲库</button>'
            : '<button class="ghost" data-save-mcp="' + esc(s.id || '') + '">收藏到曲库</button>') +
          (s.pageUrl ? '<a class="link-btn" href="' + esc(s.pageUrl) + '" target="_blank" rel="noreferrer">在 ACE Music 打开 ↗</a>' : '') +
          '</div></div>'
      }).join('')
    }

    if (job.notes && job.notes.length) main += '<div class="note">' + job.notes.map(esc).join('<br>') + '</div>'
    if (job.warnings && job.warnings.length) main += '<div class="note">' + job.warnings.map(esc).join('<br>') + '</div>'
    if (job.error) main += '<div class="note bad">' + esc(job.error.message || JSON.stringify(job.error)) + '</div>'

    body.innerHTML = head.join('') + bar + main
    body.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => saveTask()))
    body.querySelectorAll('[data-save-mcp]').forEach((b) => b.addEventListener('click', () => saveMcp(b.dataset.saveMcp)))
  }

  function renderError(err) {
    const detail = err.detail || {}
    const body = $('#job-body')
    const pill = $('#job-pill')
    pill.textContent = '失败'; pill.className = 'pill bad'
    let html = '<div class="note bad">' + esc(err.message || '未知错误') + '</div>'
    if (detail.status === 402 || detail.type === 'insufficient_credit') {
      html += '<div class="note">API 余额 $' + esc(detail.availableUsd || '0.00') + '，这首要 $' + esc(detail.priceUsd || '?') +
        '。API 余额与网页订阅分属两套账：到 <a href="https://acemusic.ai/developer/billing/" target="_blank" rel="noreferrer">控制台充值</a>，' +
        '或把右上角切到 <b>MCP</b>（走订阅额度）。</div>'
    }
    body.innerHTML = html
  }

  function pollApi(taskId) {
    state.pollTimer = setInterval(async () => {
      try {
        const { task } = await call('task', { id: taskId })
        state.job = { ...state.job, ...task, backend: 'api', taskId: task.taskId || taskId, jobId: task.taskId || taskId }
        if (['succeeded', 'failed'].includes(task.status)) {
          stopPolling()
          if (task.status === 'succeeded') toast('生成完成，可以试听或保存')
          else toast('任务失败：' + (task.error?.message || ''), true)
        }
        renderJob()
      } catch (err) {
        stopPolling()
        renderError(err)
      }
    }, 4000)
  }

  function pollMcp(ids) {
    state.pollTimer = setInterval(async () => {
      try {
        const { songs } = await call('mcp/job', { ids })
        const done = songs.length && songs.every((s) => s.status === 'ready' || s.status === 'failed')
        state.job = { ...state.job, songs, status: done ? (songs.every((s) => s.status === 'failed') ? 'failed' : 'ready') : (songs[0]?.status || 'queued') }
        if (done) { stopPolling(); toast('MCP 生成完成') }
        renderJob()
      } catch (err) {
        stopPolling()
        renderError(err)
      }
    }, 20000)
  }

  function stopPolling() {
    if (state.pollTimer) clearInterval(state.pollTimer)
    state.pollTimer = null
  }

  async function saveTask() {
    try {
      const { entry } = await call('save', { taskId: state.job.taskId, title: state.job.songs?.[0]?.title })
      toast('已入库：' + entry.title)
      await loadLibrary()
    } catch (err) { toast(err.message, true) }
  }

  async function saveMcp(id) {
    if (!id) return toast('缺少歌曲 id', true)
    toast('正在抓取 MCP 音轨…')
    try {
      const song = (state.job.songs || []).find((s) => s.id === id)
      const { entry } = await call('mcp/save', { id, title: song?.title, meta: song })
      toast(entry.note ? '已收藏：' + entry.title : '已入库：' + entry.title)
      await loadLibrary()
    } catch (err) { toast(err.message, true) }
  }

  /* ───────────────────────── 曲库 ───────────────────────── */

  function libRow(e, opts) {
    const sub = [e.backend === 'mcp' ? (Object.keys(e.files || {}).length ? 'MCP' : 'MCP 收藏') : 'API',
      e.durationSec ? fmtDur(e.durationSec) : null, fmtTime(e.createdAt)].filter(Boolean).join(' · ')
    const thumb = e.coverUrl
      ? '<img class="thumb" src="' + esc(api.imgUrl(e.coverUrl)) + '" alt="" onerror="this.style.display=\'none\'" />'
      : '<span class="thumb"></span>'
    return '<div class="lib-item' + (opts && opts.playing ? ' playing' : '') + '" data-id="' + esc(e.id) + '">' +
      thumb +
      '<div><div class="name">' + esc(e.title || '未命名') + '</div><div class="sub">' + esc(sub) + '</div></div>' +
      '<div class="acts">' +
      '<button class="icon-btn" data-play="' + esc(e.id) + '" title="播放">▶</button>' +
      '<a class="icon-btn" href="' + esc(api.audioUrl(e.id)) + '" download="' + esc((e.title || 'song') + '.mp3') + '" title="下载">↓</a>' +
      '<button class="icon-btn" data-del="' + esc(e.id) + '" title="删除">✕</button>' +
      '</div></div>'
  }

  function bindLibrary(wrap) {
    wrap.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => play(b.dataset.play)))
    wrap.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => removeEntry(b.dataset.del)))
  }

  async function loadLibrary() {
    try {
      const { entries } = await call('library')
      state.library = entries
      const wrap = $('#library')
      $('#lib-count').textContent = entries.length + ' 首'
      if (!entries.length) { wrap.innerHTML = '<p class="empty">还没有保存的曲子。</p>'; return }
      wrap.innerHTML = entries.map((e) => libRow(e, { playing: state.playing === e.id })).join('')
      bindLibrary(wrap)
    } catch (err) {
      $('#library').innerHTML = '<p class="empty">读取曲库失败：' + esc(err.message) + '</p>'
    }
  }

  async function loadMcpSongs() {
    const wrap = $('#mcp-songs')
    wrap.innerHTML = '<p class="empty">读取中…</p>'
    try {
      const { songs } = await call('mcp/songs', { limit: 12 })
      $('#mcp-count').textContent = songs.length + ' 首'
      if (!songs.length) { wrap.innerHTML = '<p class="empty">MCP 账号里还没有歌。</p>'; return }
      wrap.innerHTML = songs.map((s) => {
        const sub = [s.status === 'ready' ? '就绪' : s.status, s.durationSec ? fmtDur(s.durationSec) : null].filter(Boolean).join(' · ')
        return '<div class="lib-item" data-sid="' + esc(s.id) + '">' +
          (s.coverUrl ? '<img class="thumb" src="' + esc(api.imgUrl(s.coverUrl)) + '" alt="" onerror="this.style.display=\'none\'" />' : '<span class="thumb"></span>') +
          '<div><div class="name">' + esc(s.title || s.id) + '</div><div class="sub">' + esc(sub) + '</div></div>' +
          '<div class="acts">' +
          (s.audioUrl ? '<button class="icon-btn" data-mplay="' + esc(s.audioUrl) + '" title="试听">▶</button>' : '') +
          '<button class="icon-btn" data-mkeep="' + esc(s.id) + '" title="收藏到曲库">☆</button>' +
          (s.pageUrl ? '<a class="icon-btn" href="' + esc(s.pageUrl) + '" target="_blank" rel="noreferrer" title="歌页">↗</a>' : '') +
          '</div></div>'
      }).join('')
      wrap.querySelectorAll('[data-mplay]').forEach((b) => b.addEventListener('click', () => {
        const player = $('#player')
        player.src = b.dataset.mplay
        player.play().catch(() => {})
      }))
      wrap.querySelectorAll('[data-mkeep]').forEach((b) => b.addEventListener('click', () => keepMcp(b.dataset.mkeep)))
    } catch (err) {
      wrap.innerHTML = '<p class="empty">读取失败：' + esc(err.message) + '</p>'
    }
  }

  async function keepMcp(id) {
    const list = await call('mcp/songs', { limit: 30 }).catch(() => ({ songs: [] }))
    const song = (list.songs || []).find((s) => s.id === id)
    try {
      const { entry } = await call('mcp/save', { id, title: song?.title, meta: song })
      toast(entry.note ? '已收藏：' + entry.title : '已入库：' + entry.title)
      await loadLibrary()
    } catch (err) { toast(err.message, true) }
  }

  function play(id) {
    const player = $('#player')
    player.src = api.audioUrl(id)
    player.play().catch(() => {})
    state.playing = id
    loadLibrary()
  }

  async function removeEntry(id) {
    const ok = api.confirm ? api.confirm('从曲库删除这首（并删掉磁盘上的音频）？') : root.ownerDocument.defaultView.confirm('从曲库删除这首（并删掉磁盘上的音频）？')
    if (!ok) return
    try {
      await call('library/remove', { id })
      if (state.playing === id) { $('#player').pause(); state.playing = null }
      await loadLibrary()
      toast('已删除')
    } catch (err) { toast(err.message, true) }
  }

  /* ───────────────────────── 状态 / 账号 ───────────────────────── */

  async function loadState() {
    try {
      const { status, count } = await call('state')
      state.status = status
      state.backend = status.mode === 'mcp' ? 'mcp' : status.mode === 'auto' ? 'auto' : 'api'
      syncModeButtons()
      renderStatus(status)
      $('#lib-count').textContent = count + ' 首'
    } catch (err) {
      $('#status-text').textContent = '无法连接本地服务：' + err.message
      $('#status-dot').className = 'dot bad'
    }
  }

  function renderStatus(status) {
    const dot = $('#status-dot')
    const text = $('#status-text')
    const apiOn = status.api.configured
    const mcpOn = status.mcp.loggedIn
    if (status.mode === 'api') {
      dot.className = 'dot ' + (apiOn ? 'ok' : 'bad')
      text.textContent = apiOn ? 'REST API 已配置 · ' + status.api.key : 'REST API 未配置 key'
    } else if (status.mode === 'mcp') {
      dot.className = 'dot ' + (mcpOn ? 'ok' : 'bad')
      text.textContent = mcpOn ? 'MCP 已授权' : 'MCP 未登录'
    } else {
      dot.className = 'dot ' + (apiOn || mcpOn ? 'warn' : 'bad')
      text.textContent = '自动：' + (apiOn ? 'API' : '') + (apiOn && mcpOn ? ' → ' : '') + (mcpOn ? 'MCP 兜底' : '')
    }

    const rows = [
      ['模式', status.mode],
      ['REST', status.api.configured ? 'key ' + status.api.key : '未配置'],
      ['Base URL', status.baseUrl],
      ['MCP', status.mcp.loggedIn ? (status.mcp.expiresAt ? '令牌至 ' + fmtTime(new Date(status.mcp.expiresAt).toISOString()) : '已登录') : '未登录'],
      ['输出目录', status.outDir],
    ]
    let html = rows.map((r) => '<div class="kv"><span>' + esc(r[0]) + '</span><span>' + esc(r[1] || '—') + '</span></div>').join('')
    html += '<div class="row" style="display:flex;gap:10px;margin-top:4px">' +
      '<button class="ghost" id="probe">检查 API 余额</button>' +
      (status.mcp.loggedIn ? '<button class="ghost" id="refresh-mcp">刷新 MCP 账号</button>' : '<button class="primary small" id="login-mcp">登录 MCP</button>') +
      '</div>'
    html += '<div id="account-extra" class="account" style="margin-top:6px"></div>'
    $('#account').innerHTML = html
    $('#probe').addEventListener('click', probeApi)
    const login = $('#login-mcp')
    if (login) login.addEventListener('click', loginMcp)
    const refresh = $('#refresh-mcp')
    if (refresh) refresh.addEventListener('click', mcpAccount)
  }

  async function probeApi() {
    const box = $('#account-extra')
    box.innerHTML = '<p class="empty">查询中…</p>'
    try {
      const { status } = await call('status', { probe: true })
      if (status.api.ok) box.innerHTML = '<p class="empty">API 可用，最近任务数：' + (status.api.tasks ?? 0) + '</p>'
      else box.innerHTML = '<div class="note bad">' + esc(status.api.error || '未知错误') + '</div>'
    } catch (err) {
      box.innerHTML = '<div class="note bad">' + esc(err.message) + '</div>'
    }
  }

  async function loginMcp() {
    try {
      const { url } = await call('mcp/login')
      const win = root.ownerDocument.defaultView
      if (win && win.open) win.open(url, '_blank', 'width=560,height=720')
      const box = $('#account-extra')
      box.innerHTML = '<div class="note">若浏览器拦截了弹窗，手动打开：<a href="' + esc(url) + '" target="_blank" rel="noreferrer">授权链接</a>。点「允许」后回来刷新。</div>'
    } catch (err) { toast(err.message, true) }
  }

  async function mcpAccount() {
    const box = $('#account-extra')
    box.innerHTML = '<p class="empty">查询中…</p>'
    try {
      const { account } = await call('mcp/account')
      const parts = []
      if (account.plan_name) parts.push('套餐：' + esc(account.plan_name))
      if (account.credits_refill_at) parts.push('额度刷新：' + esc(fmtTime(account.credits_refill_at)))
      if (account.uploads) parts.push('上传分钟：' + esc(account.uploads.used_minutes) + ' / ' + esc(account.uploads.limit_minutes))
      if (account.subscription_url) parts.push('<a class="link-btn" href="' + esc(account.subscription_url) + '" target="_blank" rel="noreferrer">订阅页 ↗</a>')
      box.innerHTML = parts.map((p) => '<div>' + p + '</div>').join('') || '<p class="empty">' + esc(JSON.stringify(account).slice(0, 200)) + '</p>'
    } catch (err) {
      box.innerHTML = '<div class="note bad">' + esc(err.message) + '</div>'
    }
  }

  /* ───────────────────────── 模式切换 / 草稿 ───────────────────────── */

  function syncModeButtons() {
    $$('#mode-switch button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.backend))
  }

  async function setMode(mode) {
    state.backend = mode
    syncModeButtons()
    if (state.status) renderStatus({ ...state.status, mode })
    try {
      const { status } = await call('config', { mode })
      state.status = status
      renderStatus(status)
      toast('接入方式：' + mode)
    } catch (err) { toast(err.message, true) }
  }

  function draftKey() { return 'acemusic.draft.v1' }

  function saveDraft() {
    const draft = { caption: $('#caption').value, lyrics: $('#lyrics').value, model: $('#model').value, duration: $('#duration').value, abc: $('#abc').value }
    try { root.ownerDocument.defaultView.localStorage.setItem(draftKey(), JSON.stringify(draft)) } catch { /* 隐私模式 */ }
    toast('草稿已存在浏览器本地')
  }

  function loadDraft() {
    let raw = null
    try { raw = root.ownerDocument.defaultView.localStorage.getItem(draftKey()) } catch { /* 隐私模式 */ }
    if (!raw) return toast('还没有草稿', true)
    try {
      const d = JSON.parse(raw)
      $('#caption').value = d.caption || ''
      $('#lyrics').value = d.lyrics || ''
      if (d.model) $('#model').value = d.model
      if (d.duration) { $('#duration').value = d.duration; syncDuration() }
      $('#abc').value = d.abc || ''
      updateCounts()
      toast('草稿已载入')
    } catch { toast('草稿损坏', true) }
  }

  function syncDuration() {
    const v = Number($('#duration').value)
    $('#dur-label').textContent = v >= 30 ? fmtDur(v) : '自动'
  }

  /* ───────────────────────── 启动 ───────────────────────── */

  function init() {
    renderGroups()
    renderPresets()
    renderLyricTags()
    $('#compose').addEventListener('click', composeCaption)
    $('#randomize').addEventListener('click', randomize)
    $('#tidy').addEventListener('click', tidyLyrics)
    $('#clear-lyrics').addEventListener('click', () => { $('#lyrics').value = ''; updateCounts() })
    $('#caption').addEventListener('input', updateCounts)
    $('#lyrics').addEventListener('input', updateCounts)
    $('#duration').addEventListener('input', syncDuration)
    $('#generate').addEventListener('click', generate)
    $('#save-draft').addEventListener('click', saveDraft)
    $('#load-draft').addEventListener('click', loadDraft)
    $('#refresh-lib').addEventListener('click', loadLibrary)
    $('#refresh-mcp-songs').addEventListener('click', loadMcpSongs)
    $('#refresh-status').addEventListener('click', loadState)
    $$('#mode-switch button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)))
    $('#model').addEventListener('change', () => {
      const abc = $('#abc').closest('.field')
      if (abc) abc.style.opacity = $('#model').value === 'acemusic1.1-preview' ? '1' : '.45'
    })

    loadState()
    loadLibrary()
    loadMcpSongs()
    updateCounts()
    syncDuration()
  }

  init()

  return function dispose() {
    stopPolling()
    const player = $('#player')
    if (player) { player.pause(); player.src = '' }
    root.innerHTML = ''
  }
}

/* ───────────────────────── 模板 ───────────────────────── */

function template() {
  return '' +
  '<div class="ace-app">' +
  '<header class="top">' +
  '  <div class="brand"><span class="logo">♪</span><div><strong>ACE Music 工作室</strong><small>dsh-ace-music · Prompt 编排 / 生成 / 曲库</small></div></div>' +
  '  <div class="seg" id="mode-switch" role="group" aria-label="接入方式">' +
  '    <button data-mode="api" class="on">REST API</button><button data-mode="mcp">MCP</button><button data-mode="auto">自动</button>' +
  '  </div>' +
  '  <div class="status"><span class="dot" id="status-dot"></span><span id="status-text">连接中…</span></div>' +
  '</header>' +
  '<main>' +
  '  <section class="panel composer">' +
  '    <div class="panel-head"><h2>① 风格 Prompt</h2><div class="head-actions">' +
  '      <button class="ghost" id="randomize">随机</button><button class="primary small" id="compose">生成 Caption</button></div></div>' +
  '    <div class="presets" id="presets"></div>' +
  '    <div class="chip-groups" id="chip-groups"></div>' +
  '    <label class="field"><span class="label">Caption（风格描述，英文效果最好，≤2000 字符）<em id="caption-count">0 / 2000</em></span>' +
  '      <textarea id="caption" rows="3" placeholder="Lo-fi hip hop, mellow male vocal, dusty drums, warm Rhodes, 78 BPM"></textarea></label>' +
  '    <div class="panel-head sub"><h2>② 歌词</h2><div class="head-actions">' +
  '      <button class="ghost" id="tidy">整理格式</button><button class="ghost" id="clear-lyrics">清空</button></div></div>' +
  '    <div class="lyric-tags" id="lyric-tags"></div>' +
  '    <textarea id="lyrics" class="lyrics" rows="8" placeholder="[Verse]&#10;霓虹落在窗台&#10;咖啡凉了半杯&#10;[Chorus]&#10;慢一点 再慢一点"></textarea>' +
  '    <div class="meta-line"><span id="lyric-stats">0 行歌词 · 0 字</span><span>分段标签要和模型听到的结构一致</span></div>' +
  '    <details class="advanced"><summary>高级参数</summary>' +
  '      <div class="adv-grid">' +
  '        <label class="field"><span class="label">模型</span><select id="model">' +
  '          <option value="acemusic1.0">ACE Music v1（稳定）</option>' +
  '          <option value="acemusic1.1-preview">ACE Music v1.1 Preview（可读 ABC 谱）</option></select></label>' +
  '        <label class="field"><span class="label">时长 <em id="dur-label">自动</em></span>' +
  '          <input type="range" id="duration" min="0" max="360" step="15" value="0" /></label>' +
  '        <label class="field"><span class="label">格式</span><span class="checks">' +
  '          <label><input type="checkbox" name="fmt" value="mp3" checked /> mp3</label>' +
  '          <label><input type="checkbox" name="fmt" value="wav" /> wav</label>' +
  '          <label><input type="checkbox" name="fmt" value="flac" /> flac</label></span></label>' +
  '        <label class="field"><span class="label">纯音乐</span><span class="checks">' +
  '          <label><input type="checkbox" id="instrumental" /> 不唱（instrumental）</label></span></label>' +
  '      </div>' +
  '      <label class="field"><span class="label">ABC 谱（可选，仅 v1.1）</span>' +
  '        <textarea id="abc" rows="4" placeholder="X:1&#10;T:&#10;M:4/4&#10;L:1/8&#10;Q:1/4=90&#10;V: Vocal&#10;V: Ins&#10;K:C"></textarea></label>' +
  '    </details>' +
  '    <div class="run"><button class="primary big" id="generate">生成音乐</button>' +
  '      <button class="ghost" id="save-draft">存草稿</button><button class="ghost" id="load-draft">读草稿</button></div>' +
  '    <p class="hint">REST：$0.12/首（v1）· $0.15/首（v1.1）　MCP：按订阅额度</p>' +
  '  </section>' +
  '  <section class="studio-col">' +
  '    <div class="panel"><div class="panel-head"><h2>③ 生成任务</h2><span class="pill" id="job-pill">空闲</span></div>' +
  '      <div id="job-body" class="job-body"><p class="empty">填好左侧 Prompt，按「生成音乐」。<br />任务会实时显示状态，完成后可直接试听、存进曲库。</p></div></div>' +
  '    <div class="panel"><div class="panel-head"><h2>④ 曲库</h2><div class="head-actions">' +
  '      <span class="muted" id="lib-count">0 首</span><button class="ghost" id="refresh-lib">刷新</button></div></div>' +
  '      <div id="library" class="library"><p class="empty">还没有保存的曲子。</p></div></div>' +
  '    <div class="panel"><div class="panel-head"><h2>⑤ MCP 在线曲库</h2><div class="head-actions">' +
  '      <span class="muted" id="mcp-count">—</span><button class="ghost" id="refresh-mcp-songs">刷新</button></div></div>' +
  '      <div id="mcp-songs" class="library"><p class="empty">登录 MCP 后，这里列出账号里生成过的歌。</p></div></div>' +
  '    <div class="panel"><div class="panel-head"><h2>⑥ 账号与接口</h2><button class="ghost" id="refresh-status">检查</button></div>' +
  '      <div id="account" class="account"><p class="empty">—</p></div></div>' +
  '  </section>' +
  '</main>' +
  '<div id="toast" class="toast"></div>' +
  '<audio id="player" preload="none"></audio>' +
  '</div>'
}

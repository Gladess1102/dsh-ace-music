/**
 * DSH 客户端插件的包装层（由 scripts/build-client.mjs 注入 CSS 与 app 源码）。
 * 构建时把 /*__CSS__*\/ 与 /*__APP__*\/ 换成正文字面量。
 */
window.__ModuleLoader__.load({
  id: "dsh-ace-music",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require("react");

    var CSS = ".ace-app {\n  --bg: #0a0b10;\n  --panel: #12151d;\n  --panel-2: #171b25;\n  --line: #232a38;\n  --text: #e9edf6;\n  --muted: #8c95a8;\n  --accent: #7c5cff;\n  --accent-2: #26d0ce;\n  --ok: #3ddc97;\n  --warn: #f6b73c;\n  --danger: #ff5f7a;\n  --radius: 14px;\n  --shadow: 0 18px 50px rgba(0, 0, 0, .45);\n}\n\n.ace-app *, .ace-app *::before, .ace-app *::after { box-sizing: border-box; }\n.ace-app {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  min-height: 100%;\n  overflow: auto;\n  background:\n    radial-gradient(1200px 600px at 12% -10%, rgba(124, 92, 255, .18), transparent 60%),\n    radial-gradient(900px 500px at 95% 0%, rgba(38, 208, 206, .12), transparent 55%),\n    var(--bg);\n  color: var(--text);\n  font: 15px/1.55 -apple-system, \"SF Pro Text\", \"PingFang SC\", \"Microsoft YaHei\", system-ui, sans-serif;\n  padding-bottom: 40px;\n}\n\n/* ── 顶栏 ── */\n.top {\n  display: flex; align-items: center; gap: 18px;\n  padding: 16px 26px;\n  border-bottom: 1px solid var(--line);\n  background: rgba(10, 11, 16, .75);\n  backdrop-filter: blur(14px);\n  position: sticky; top: 0; z-index: 20;\n}\n.brand { display: flex; align-items: center; gap: 12px; min-width: 250px; }\n.brand .logo {\n  width: 38px; height: 38px; display: grid; place-items: center;\n  border-radius: 12px; font-size: 19px; color: #fff;\n  background: linear-gradient(135deg, var(--accent), var(--accent-2));\n  box-shadow: 0 8px 24px rgba(124, 92, 255, .35);\n}\n.brand strong { display: block; font-size: 15.5px; letter-spacing: .2px; }\n.brand small { display: block; color: var(--muted); font-size: 11.5px; }\n\n.seg {\n  display: inline-flex; padding: 3px; gap: 2px;\n  background: var(--panel-2); border: 1px solid var(--line); border-radius: 11px;\n}\n.seg button {\n  border: 0; background: transparent; color: var(--muted);\n  padding: 7px 16px; border-radius: 8px; font-size: 13px; font-weight: 600;\n  cursor: pointer; transition: .15s;\n}\n.seg button:hover { color: var(--text); }\n.seg button.on {\n  color: #fff; background: linear-gradient(135deg, rgba(124, 92, 255, .95), rgba(38, 208, 206, .8));\n  box-shadow: 0 6px 18px rgba(124, 92, 255, .3);\n}\n\n.status { margin-left: auto; display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 12.5px; }\n.dot { width: 8px; height: 8px; border-radius: 50%; background: #555c6d; box-shadow: 0 0 0 3px rgba(255, 255, 255, .04); }\n.dot.ok { background: var(--ok); box-shadow: 0 0 0 3px rgba(61, 220, 151, .15); }\n.dot.warn { background: var(--warn); box-shadow: 0 0 0 3px rgba(246, 183, 60, .15); }\n.dot.bad { background: var(--danger); box-shadow: 0 0 0 3px rgba(255, 95, 122, .15); }\n\n@media (max-width: 760px) {\n  .top { flex-wrap: wrap; gap: 10px 12px; padding: 12px 16px; }\n  .brand { min-width: 0; width: 100%; }\n  .brand small { display: none; }\n  .seg { order: 3; }\n  .status { margin-left: 0; order: 4; }\n  main { padding: 0 14px; margin-top: 14px; }\n  .panel { padding: 14px 14px 12px; }\n}\n\n/* ── 布局 ── */\nmain {\n  flex: 1; width: 100%;\n  max-width: 1420px; margin: 22px auto 0; padding: 0 26px;\n  display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); gap: 20px;\n  align-items: start;\n}\n@media (max-width: 960px) { main { grid-template-columns: 1fr; } }\n\n.studio-col { display: grid; gap: 20px; }\n\n.panel {\n  background: linear-gradient(180deg, rgba(255, 255, 255, .025), transparent 40%), var(--panel);\n  border: 1px solid var(--line); border-radius: var(--radius);\n  padding: 18px 18px 16px; box-shadow: var(--shadow);\n}\n.panel-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }\n.panel-head.sub { margin-top: 22px; }\n.panel-head h2 { margin: 0; font-size: 14.5px; letter-spacing: .3px; font-weight: 650; }\n.head-actions { margin-left: auto; display: flex; gap: 8px; align-items: center; }\n\n/* ── 按钮 ── */\nbutton { font-family: inherit; }\n.primary, .ghost {\n  border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600; white-space: nowrap;\n  padding: 8px 14px; transition: .15s; border: 1px solid transparent;\n}\n.primary {\n  color: #fff; background: linear-gradient(135deg, var(--accent), #5b8cff);\n  box-shadow: 0 8px 20px rgba(124, 92, 255, .28);\n}\n.primary:hover { filter: brightness(1.08); transform: translateY(-1px); }\n.primary:disabled { opacity: .45; cursor: not-allowed; transform: none; box-shadow: none; }\n.primary.small { padding: 6px 12px; font-size: 12.5px; }\n.primary.big { padding: 12px 26px; font-size: 15px; border-radius: 12px; }\n.ghost { background: var(--panel-2); border-color: var(--line); color: var(--muted); }\n.ghost:hover { color: var(--text); border-color: #34405a; }\n\n/* ── 预设与 chips ── */\n.presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }\n.preset {\n  border: 1px solid var(--line); background: rgba(255, 255, 255, .02); color: var(--text);\n  padding: 6px 12px; border-radius: 999px; font-size: 12.5px; cursor: pointer; transition: .15s;\n}\n.preset:hover { border-color: var(--accent); color: #fff; background: rgba(124, 92, 255, .1); }\n\n.chip-groups { display: grid; gap: 10px; margin-bottom: 16px; }\n.chip-group { display: grid; grid-template-columns: 78px 1fr; gap: 10px; align-items: start; }\n.chip-group > span { color: var(--muted); font-size: 12.5px; padding-top: 6px; }\n.chips { display: flex; flex-wrap: wrap; gap: 6px; }\n.chip {\n  border: 1px solid var(--line); background: var(--panel-2); color: var(--muted); white-space: nowrap;\n  padding: 5px 11px; border-radius: 8px; font-size: 12.5px; cursor: pointer; transition: .12s;\n}\n.chip:hover { color: var(--text); border-color: #35405a; }\n.chip.on {\n  color: #fff; border-color: rgba(124, 92, 255, .8);\n  background: linear-gradient(135deg, rgba(124, 92, 255, .35), rgba(38, 208, 206, .18));\n}\n\n/* ── 表单 ── */\n.field { display: block; margin-bottom: 12px; }\n.label { display: flex; justify-content: space-between; gap: 10px; color: var(--muted); font-size: 12.5px; margin-bottom: 6px; }\n.label em { font-style: normal; color: #5f6a80; }\ntextarea, select, input[type=\"text\"], input[type=\"password\"] {\n  width: 100%; background: #0d1017; color: var(--text);\n  border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px;\n  font: inherit; font-size: 13.5px; resize: vertical; outline: none; transition: .15s;\n}\ntextarea:focus, select:focus, input:focus { border-color: rgba(124, 92, 255, .75); box-shadow: 0 0 0 3px rgba(124, 92, 255, .12); }\ntextarea.lyrics { font-family: \"SF Mono\", \"JetBrains Mono\", ui-monospace, monospace; font-size: 13px; line-height: 1.7; }\ninput[type=\"range\"] { width: 100%; accent-color: var(--accent); }\n.checks { display: flex; gap: 14px; flex-wrap: wrap; color: var(--text); font-size: 13px; padding-top: 6px; }\n.checks label { display: flex; align-items: center; gap: 6px; }\ninput[type=\"checkbox\"] { accent-color: var(--accent); }\n\n.lyric-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }\n.meta-line { display: flex; justify-content: space-between; color: #5f6a80; font-size: 12px; margin: 6px 2px 0; }\n\n.advanced { margin-top: 16px; border-top: 1px dashed var(--line); padding-top: 12px; }\n.advanced summary { cursor: pointer; color: var(--muted); font-size: 13px; margin-bottom: 10px; }\n.advanced summary:hover { color: var(--text); }\n.adv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }\n@media (max-width: 640px) { .adv-grid { grid-template-columns: 1fr; } .chip-group { grid-template-columns: 1fr; } }\n\n.run {\n  display: flex; gap: 10px; align-items: center;\n  margin-top: 14px; padding: 10px 0 6px;\n  position: sticky; bottom: 0; z-index: 5;\n  background: var(--panel);\n  border-top: 1px solid var(--line);\n}\n.hint { color: #5f6a80; font-size: 12px; margin: 8px 2px 0; }\n\n/* ── 任务卡 ── */\n.pill {\n  margin-left: auto; padding: 4px 11px; border-radius: 999px; font-size: 12px;\n  background: var(--panel-2); border: 1px solid var(--line); color: var(--muted);\n}\n.pill.running { color: var(--warn); border-color: rgba(246, 183, 60, .4); }\n.pill.ok { color: var(--ok); border-color: rgba(61, 220, 151, .4); }\n.pill.bad { color: var(--danger); border-color: rgba(255, 95, 122, .4); }\n\n.empty { color: #5f6a80; font-size: 13px; margin: 4px 0; }\n.job-body { display: grid; gap: 12px; }\n.job-head { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); }\n.job-head code { color: var(--text); background: #0d1017; border: 1px solid var(--line); border-radius: 6px; padding: 2px 7px; font-size: 12px; }\n.bar { height: 6px; border-radius: 99px; background: #0d1017; overflow: hidden; border: 1px solid var(--line); }\n.bar > i { display: block; height: 100%; width: 0%; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width .6s; }\n.bar.indeterminate > i { width: 35%; animation: slide 1.4s infinite ease-in-out; }\n@keyframes slide { 0% { margin-left: -35%; } 100% { margin-left: 100%; } }\n\n.player-card { display: grid; gap: 8px; background: #0d1017; border: 1px solid var(--line); border-radius: 12px; padding: 12px; }\n.player-card audio { width: 100%; height: 36px; filter: invert(.92) hue-rotate(180deg); }\n.player-card .row { display: flex; gap: 10px; align-items: center; }\n.player-card .title { font-weight: 600; font-size: 14px; }\n\n.note { font-size: 12.5px; color: var(--muted); background: rgba(246, 183, 60, .08); border: 1px solid rgba(246, 183, 60, .25); border-radius: 10px; padding: 9px 12px; }\n.note.bad { color: #ffc7d0; background: rgba(255, 95, 122, .08); border-color: rgba(255, 95, 122, .3); }\n.note a { color: var(--accent-2); }\n\n/* ── 曲库 ── */\n.library { display: grid; gap: 8px; max-height: 420px; overflow: auto; padding-right: 4px; }\n.lib-item { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; background: #0d1017; border: 1px solid var(--line); border-radius: 11px; padding: 10px 12px; }\n.lib-item .name { font-size: 13.5px; font-weight: 600; }\n.lib-item .sub { color: #5f6a80; font-size: 11.5px; margin-top: 2px; }\n.lib-item .acts { display: flex; gap: 6px; }\n.lib-item { grid-template-columns: auto 1fr auto; }\n.lib-item .thumb { width: 38px; height: 38px; border-radius: 9px; object-fit: cover; border: 1px solid var(--line); background: #0a0c12; }\n.lib-item.playing { border-color: rgba(124, 92, 255, .7); box-shadow: 0 0 0 2px rgba(124, 92, 255, .12); }\n.icon-btn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px; border: 1px solid var(--line); background: var(--panel-2); color: var(--muted); cursor: pointer; }\n.icon-btn:hover { color: var(--text); border-color: #35405a; }\n\n/* ── 账号 ── */\n.account { display: grid; gap: 8px; font-size: 13px; }\n.kv { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dashed var(--line); padding-bottom: 6px; }\n.kv span:first-child { color: var(--muted); }\n.kv span:last-child { text-align: right; word-break: break-all; }\n.link-btn { background: none; border: 0; color: var(--accent-2); cursor: pointer; font-size: 13px; padding: 0; }\n\n/* ── toast ── */\n.toast {\n  position: absolute; left: 50%; bottom: 28px; transform: translate(-50%, 20px);\n  background: #1b2030; border: 1px solid #2c3550; color: var(--text);\n  padding: 10px 18px; border-radius: 10px; font-size: 13px; box-shadow: var(--shadow);\n  opacity: 0; pointer-events: none; transition: .25s; max-width: 70vw;\n}\n.toast.show { opacity: 1; transform: translate(-50%, 0); }\n.toast.bad { border-color: rgba(255, 95, 122, .5); }\n";
    var ACE_APP = (function () {
/* ACE Music 工作室 —— 工作台 UI（原生 JS，零依赖，可挂载到页面或 DSH 面板的 Shadow DOM） */
function mount(root, api) {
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

return mount
})();

    function rpc(method, params) {
      return fetch("/api/ace-music/rpc", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: method, params: params || {} })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (!res.ok || json.ok === false) {
            var err = new Error(json.error || ("HTTP " + res.status));
            err.detail = json;
            throw err;
          }
          return json;
        });
      });
    }

    var api = {
      call: rpc,
      audioUrl: function (id, fmt) {
        return "/api/ace-music/audio?id=" + encodeURIComponent(id) + "&fmt=" + (fmt || "mp3");
      },
      imgUrl: function (u) {
        return "/api/ace-music/img?u=" + encodeURIComponent(u);
      }
    };

    function Panel() {
      var hostRef = React.useRef(null);
      React.useEffect(function () {
        var host = hostRef.current;
        if (!host) return undefined;
        var shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
        var style = document.createElement("style");
        style.textContent = CSS;
        shadow.appendChild(style);
        var container = document.createElement("div");
        container.style.height = "100%";
        container.setAttribute("data-ace-music-root", "1");
        shadow.appendChild(container);
        var dispose = ACE_APP(container, api);
        return function () {
          try { if (dispose) dispose(); } catch (e) { /* 卸载失败不影响宿主 */ }
          shadow.innerHTML = "";
        };
      }, []);
      return React.createElement("div", {
        ref: hostRef,
        "data-ace-music-panel": "1",
        style: { height: "100%", minHeight: 0, display: "flex", flexDirection: "column" }
      });
    }

    function Icon(props) {
      var size = (props && props.size) || 16;
      return React.createElement("svg", {
        viewBox: "0 0 16 16", width: size, height: size, fill: "none",
        stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true"
      },
        React.createElement("path", { d: "M6 3.2v8.2a1.9 1.9 0 1 1-1.2-1.77" }),
        React.createElement("path", { d: "M6 3.2l6-1.2v8.1a1.9 1.9 0 1 1-1.2-1.77" })
      );
    }

    function apply(ctx) {
      if (!ctx.slots) {
        console.error("[dsh-ace-music] slots service unavailable");
        return;
      }
      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register({
            name: "sidebar.panellist",
            id: "ace-music",
            order: 28,
            label: "ACE Music"
          }, Icon);
        });
        console.log("[dsh-ace-music] sidebar.panellist registered");
      } catch (err) {
        console.error("[dsh-ace-music] sidebar.panellist registration failed", err);
      }
      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: "ace-music" }, Panel);
        });
        console.log("[dsh-ace-music] main panel registered");
      } catch (err) {
        console.error("[dsh-ace-music] main panel registration failed", err);
      }
    }

    exports.apply = apply;
    exports.inject = ["slots"];
    return module.exports;
  }
});

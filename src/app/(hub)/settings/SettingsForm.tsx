'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveAiSettings } from '@/lib/actions'
import { AI_ROLES, routingKey, type AiSettings, type ModelRule, type ProviderId } from '@/lib/ai/model-types'
import type { ProviderInfo } from '@/lib/ai/provider-info'
import { Button, Chip, Eyebrow, cx } from '@/components/ui'

function ModelInput({ value, options, onChange, label }: {
  value: string; options: string[]; onChange: (value: string) => void; label: string
}) {
  const id = useId()
  return <><input aria-label={label} list={id} className="field h-8" value={value} onChange={(e) => onChange(e.target.value)} /><datalist id={id}>{options.map((m) => <option key={m} value={m} />)}</datalist></>
}

export default function SettingsForm({ providers, probes, settings, options, stages, counts }: {
  providers: ProviderInfo[]
  probes: Record<string, { ok: boolean; detail: string }>
  settings: AiSettings
  options: Record<string, string[]>
  stages: { id: string; title: string }[]
  counts: { craft: number; resources: number }
}) {
  const router = useRouter()
  const [config, setConfig] = useState(settings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<ModelRule>({ provider: settings.provider, model: settings.models[settings.provider] })
  const [download, setDownload] = useState('')
  const [pulling, setPulling] = useState(false)
  const [progress, setProgress] = useState('')
  const update = (patch: Partial<AiSettings>) => { setConfig({ ...config, ...patch }); setMessage(''); setError('') }
  const name = (p: string) => providers.find((x) => x.id === p)?.label ?? p
  const stageName = (id?: string) => stages.find((s) => s.id === id)?.title ?? id ?? '全部环节'

  const save = async () => {
    setSaving(true); setError(''); setMessage('')
    try { await saveAiSettings(config); setMessage('已保存'); router.refresh() }
    catch (e) { setError((e as Error).message) }
    finally { setSaving(false) }
  }

  const addRule = () => {
    if (!draft.stageId && !draft.role) { setError('请至少选择一个环节或角色'); return }
    if (!draft.model.trim()) { setError('请填写模型名称'); return }
    const rules = config.routing.rules.filter((r) => routingKey(r) !== routingKey(draft))
    update({ routing: { version: 1, rules: [...rules, { ...draft, model: draft.model.trim() }] } })
  }

  const pull = async () => {
    setPulling(true); setProgress('连接已保存的 Ollama 服务…'); setError('')
    try {
      const response = await fetch('/api/models/pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: download.trim() }) })
      if (!response.ok) throw new Error((await response.json()).error ?? '模型下载失败')
      if (!response.body) throw new Error('模型服务没有返回进度')
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = ''; let complete = false
      try {
        for (;;) {
          const { done, value } = await reader.read()
          buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
          const lines = buffer.split('\n'); buffer = lines.pop() ?? ''
          if (done && buffer.trim()) { lines.push(buffer); buffer = '' }
          for (const line of lines.filter((l) => l.trim())) {
            const event = JSON.parse(line) as { status?: string; error?: string; total?: number; completed?: number }
            if (event.error) throw new Error(event.error)
            if (event.status === 'success') complete = true
            setProgress(`${event.status ?? '下载中'}${event.total ? ` · ${Math.floor((event.completed ?? 0) / event.total * 100)}%` : ''}`)
          }
          if (done) break
        }
      } finally { reader.releaseLock() }
      if (!complete) throw new Error('模型下载未完成，请查看进度后重试')
      const info = await fetch(`/api/models/info?model=${encodeURIComponent(download.trim())}`)
      if (!info.ok) throw new Error((await info.json()).error ?? '无法核实下载后的模型')
      setProgress('模型已就绪，可在模型列表中选择'); router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setPulling(false) }
  }

  return (
    <div className="mx-auto max-w-[960px] px-5 py-10 sm:px-10 sm:py-14">
      <h1 className="display text-[26px] tracking-tight">设置</h1>
      <section className="mt-9 frame p-5">
        <Eyebrow>本地与版权</Eyebrow>
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-[14px]">
          <input type="checkbox" checked={config.localOnly} onChange={(e) => update({ localOnly: e.target.checked, ...(e.target.checked ? { provider: 'ollama' as const } : {}) })} />
          仅使用本机模型，不向外部 AI 服务发送作品内容
        </label>
        <p className="mt-2 text-[12px] leading-relaxed text-[var(--text-faint)]">开启时仅允许本机 Ollama，云端规则会被拦截。作品与调用记录保存在本机；使用外部后端需要明确取消此选项。</p>
        <label className="mt-4 block text-[14px]">Ollama 服务地址<input className="field mt-2 h-8" value={config.ollamaUrl} onChange={(e) => update({ ollamaUrl: e.target.value })} /></label>
      </section>
      <section className="mt-8">
        <Eyebrow>全局默认模型</Eyebrow>
        <p className="mt-2 text-[14px] text-[var(--text-faint)]">没有覆盖规则的调用使用这里的模型。任何环节仍可手动填写和复制提示词。</p>
        <div className="mt-4 space-y-3">{providers.map((p) => {
          const selected = config.provider === p.id; const disabled = config.localOnly && p.id !== 'ollama'
          return <div key={p.id} className={cx('frame-thin p-4', selected && 'bg-[var(--bg-sunk)]', disabled && 'opacity-60')}>
            <label className="flex flex-wrap items-center gap-3 text-[14px]"><input type="radio" name="default-provider" checked={selected} disabled={disabled} onChange={() => update({ provider: p.id })} /><span className="font-medium">{p.label}</span><Chip tone={probes[p.id]?.ok ? 'good' : 'mute'}>{probes[p.id]?.ok ? '可用' : '不可用'}</Chip><span className="text-[12px] text-[var(--text-faint)]">{probes[p.id]?.detail}</span></label>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-dim)]">{p.desc}</p>
            {selected && <div className="mt-3"><ModelInput label={`${p.label} 默认模型`} value={config.models[p.id]} options={options[p.id] ?? []} onChange={(model) => update({ models: { ...config.models, [p.id]: model } })} /></div>}
          </div>
        })}</div>
      </section>
      <section className="mt-8 frame p-5">
        <Eyebrow>按环节与角色选择模型</Eyebrow>
        <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-faint)]">优先级：本次调用指定 → 环节＋角色 → 环节 → 角色 → 全局默认。模型是否适合创作、审稿或回写，需要按自己的作品和硬件评估。</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-[12px]">环节<select className="field mt-1 h-8" value={draft.stageId ?? ''} onChange={(e) => setDraft({ ...draft, stageId: e.target.value || undefined })}><option value="">全部环节</option>{stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label className="text-[12px]">角色<select className="field mt-1 h-8" value={draft.role ?? ''} onChange={(e) => setDraft({ ...draft, role: e.target.value || undefined })}><option value="">全部角色</option>{AI_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <label className="text-[12px]">后端<select className="field mt-1 h-8" value={draft.provider} onChange={(e) => { const provider = e.target.value as ProviderId; setDraft({ ...draft, provider, model: config.models[provider] }) }}>{providers.map((p) => <option key={p.id} value={p.id} disabled={config.localOnly && p.id !== 'ollama'}>{p.label}</option>)}</select></label>
          <div className="text-[12px]">模型<div className="mt-1"><ModelInput label="规则模型" value={draft.model} options={options[draft.provider] ?? []} onChange={(model) => setDraft({ ...draft, model })} /></div></div>
        </div>
        <div className="mt-3"><Button variant="quiet" onClick={addRule}>添加或更新规则</Button></div>
        <div className="mt-4 divide-y divide-[var(--line-soft)]">{config.routing.rules.map((rule) => <div key={routingKey(rule)} className="flex flex-wrap items-center gap-3 py-3 text-[14px]"><span>{stageName(rule.stageId)} · {rule.role ?? '全部角色'}</span><span className="text-[12px] text-[var(--text-faint)]">{name(rule.provider)} / {rule.model}{config.localOnly && rule.provider !== 'ollama' ? '（仅本机模式已拦截）' : ''}</span><button type="button" className="ml-auto text-[12px] text-[var(--accent)]" onClick={() => update({ routing: { version: 1, rules: config.routing.rules.filter((r) => routingKey(r) !== routingKey(rule)) } })}>移除</button></div>)}{!config.routing.rules.length && <p className="py-3 text-[12px] text-[var(--text-faint)]">尚未设置覆盖规则，所有调用使用全局默认模型。</p>}</div>
      </section>
      <div className="mt-5 flex items-center gap-3"><Button variant="solid" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存 AI 设置'}</Button><span role="status" className="text-[14px]">{message}</span></div>
      {error && <p role="alert" className="mt-3 text-[14px] text-[var(--accent)]">{error}</p>}
      <section className="mt-9 frame p-5">
        <Eyebrow>本地模型下载</Eyebrow>
        <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-faint)]">先安装并启动 <a className="text-[var(--accent)]" href="https://ollama.com/download" target="_blank" rel="noreferrer">Ollama</a>，保存服务地址后，再填写模型发布者提供的名称。下载会占用网络和磁盘，模型许可与硬件要求以发布者说明为准。</p>
        <div className="mt-4 flex flex-wrap gap-3"><input aria-label="要下载的 Ollama 模型名称" className="field h-8 w-full sm:w-[300px]" value={download} onChange={(e) => setDownload(e.target.value)} placeholder="输入模型名称" /><Button disabled={pulling || !download.trim()} onClick={pull}>{pulling ? '下载中…' : '下载到 Ollama'}</Button></div><p role="status" className="mt-2 text-[12px] text-[var(--text-faint)]">{progress}</p>
      </section>
      <section className="mt-9"><Eyebrow>资产层</Eyebrow><p className="mt-3 text-[14px]">方法论卡片 {counts.craft} · 核心资源 {counts.resources}</p><p className="mt-2 text-[12px] text-[var(--text-faint)]">资产来自仓库自带的数据，不依赖作者个人目录。重建资产不会修改作品数据。</p></section>
    </div>
  )
}

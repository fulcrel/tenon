'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveAiSettings } from '@/lib/actions'
import {
  AI_ROLES, isLocalProvider, routingKey,
  type AiSettings, type ApiKeyProviderId, type ApiKeyStatus, type ModelRule, type ProviderId,
} from '@/lib/ai/model-types'
import {
  CUSTOM_OPENAI_PRESETS, LOCAL_OPENAI_PRESETS, PROVIDER_GROUPS,
  type EndpointPreset, type ProviderInfo,
} from '@/lib/ai/provider-info'
import { Button, Chip, Eyebrow, cx } from '@/components/ui'

function ModelInput({ value, options, onChange, label, placeholder }: {
  value: string; options: string[]; onChange: (value: string) => void; label: string; placeholder?: string
}) {
  const id = useId()
  return (
    <>
      <input
        aria-label={label}
        list={id}
        className="field h-8"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={id}>{options.map((m) => <option key={m} value={m} />)}</datalist>
    </>
  )
}

function ApiKeyField({
  label,
  status,
  value,
  clearing,
  optional,
  onChange,
  onToggleClear,
}: {
  label: string
  status?: ApiKeyStatus
  value: string
  clearing: boolean
  optional?: boolean
  onChange: (value: string) => void
  onToggleClear: () => void
}) {
  const savedInSettings = status?.source === 'settings'
  const statusText = clearing
    ? '保存后将清除已存密钥'
    : status?.configured
      ? `已配置（来自${status.source === 'settings' ? '本地设置' : '环境变量'} · ${status.hint}）`
      : optional
        ? '未设置（可选；若本地服务开启了鉴权再填）'
        : '未设置'

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="text-[var(--text-faint)]">{label}</span>
        <span className="text-[var(--text-faint)]">{statusText}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          type="password"
          autoComplete="off"
          aria-label={label}
          className="field h-8 min-w-0 flex-1"
          value={value}
          disabled={clearing}
          onChange={(e) => onChange(e.target.value)}
          placeholder={status?.configured ? '留空保持当前密钥不变，输入新密钥则覆盖' : '粘贴 API Key（仅保存在本机 SQLite）'}
        />
        {savedInSettings && (
          <Button size="sm" variant="quiet" onClick={onToggleClear}>
            {clearing ? '取消清除' : '清除已存密钥'}
          </Button>
        )}
      </div>
    </div>
  )
}

function PresetChips({
  presets,
  currentUrl,
  onPick,
}: {
  presets: EndpointPreset[]
  currentUrl: string
  onPick: (url: string) => void
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {presets.map((preset) => {
        const active = currentUrl.trim().replace(/\/+$/, '') === preset.url
        return (
          <button
            key={preset.label}
            type="button"
            title={preset.modelHint}
            onClick={() => onPick(preset.url)}
            className={cx(
              'rounded-[2px] border px-2 py-0.5 text-[12px] transition-colors',
              active
                ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                : 'border-[var(--line-soft)] text-[var(--text-dim)] hover:border-[var(--line)] hover:text-[var(--text)]',
            )}
          >
            {preset.label}
          </button>
        )
      })}
    </div>
  )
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
  const [config, setConfig] = useState<AiSettings>(settings)
  const [keyInputs, setKeyInputs] = useState<Partial<Record<ApiKeyProviderId, string>>>({})
  const [clearKeys, setClearKeys] = useState<Partial<Record<ApiKeyProviderId, boolean>>>({})
  const [expanded, setExpanded] = useState<Partial<Record<ProviderId, boolean>>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<ModelRule>({
    provider: settings.provider,
    model: settings.models[settings.provider] ?? providers.find((p) => p.id === settings.provider)?.defaultModel ?? '',
  })
  const [download, setDownload] = useState('')
  const [pulling, setPulling] = useState(false)
  const [progress, setProgress] = useState('')

  const update = (patch: Partial<AiSettings>) => { setConfig((c) => ({ ...c, ...patch })); setMessage(''); setError('') }
  const modelOf = (p: ProviderId) => config.models[p] ?? providers.find((x) => x.id === p)?.defaultModel ?? ''
  const name = (p: string) => providers.find((x) => x.id === p)?.label ?? p
  const stageName = (id?: string) => stages.find((s) => s.id === id)?.title ?? id ?? '全部环节'
  const activeProvider = providers.find((p) => p.id === config.provider) ?? providers[0]
  const hasAdvanced = config.routing.rules.length > 0 || !!config.experimentalAutopilot

  const save = async () => {
    setSaving(true); setError(''); setMessage('')
    try {
      await saveAiSettings({
        ...config,
        apiKeyInputs: keyInputs,
        clearApiKeys: clearKeys,
      })
      setKeyInputs({})
      setClearKeys({})
      setMessage('已保存，连接状态已刷新')
      router.refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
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
      const response = await fetch('/api/models/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: download.trim() }),
      })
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

  const toggleLocalOnly = (checked: boolean) => {
    const nextProvider = checked && !isLocalProvider(config.provider) ? 'ollama' : config.provider
    update({ localOnly: checked, provider: nextProvider })
  }

  const renderProviderConfig = (p: ProviderInfo) => {
    if (p.id === 'ollama') {
      return (
        <div className="mt-3 space-y-3 border-t border-[var(--line-soft)] pt-3">
          <div>
            <label className="block text-[12px] text-[var(--text-faint)]">Ollama 服务地址</label>
            <input
              aria-label="Ollama 服务地址"
              className="field mt-1.5 h-8"
              value={config.ollamaUrl}
              onChange={(e) => update({ ollamaUrl: e.target.value })}
              placeholder="http://localhost:11434"
            />
          </div>
          <div>
            <label className="block text-[12px] text-[var(--text-faint)]">
              直接拉取本地模型（需先启动{' '}
              <a className="text-[var(--accent)] hover:underline" href="https://ollama.com/download" target="_blank" rel="noreferrer">Ollama</a>）
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <input
                aria-label="要下载的 Ollama 模型名称"
                className="field h-8 w-full sm:w-[280px]"
                value={download}
                onChange={(e) => setDownload(e.target.value)}
                placeholder="例如 qwen3:8b"
              />
              <Button disabled={pulling || !download.trim()} onClick={pull}>
                {pulling ? '下载中…' : '下载到 Ollama'}
              </Button>
            </div>
            {progress && <p role="status" className="mt-1.5 text-[12px] text-[var(--text-faint)]">{progress}</p>}
          </div>
        </div>
      )
    }

    if (p.id === 'local-openai') {
      const url = config.localOpenaiUrl ?? 'http://127.0.0.1:1234/v1'
      return (
        <div className="mt-3 border-t border-[var(--line-soft)] pt-3">
          <label className="block text-[12px] text-[var(--text-faint)]">服务地址（包含 /v1）</label>
          <input
            aria-label="本地 OpenAI 兼容服务地址"
            className="field mt-1.5 h-8"
            value={url}
            onChange={(e) => update({ localOpenaiUrl: e.target.value })}
            placeholder="http://127.0.0.1:1234/v1"
          />
          <PresetChips presets={LOCAL_OPENAI_PRESETS} currentUrl={url} onPick={(u) => update({ localOpenaiUrl: u })} />
          <ApiKeyField
            label="本地服务 API Key（可选）"
            status={settings.apiKeys?.['local-openai']}
            value={keyInputs['local-openai'] ?? ''}
            clearing={!!clearKeys['local-openai']}
            optional
            onChange={(v) => { setKeyInputs((k) => ({ ...k, 'local-openai': v })); setMessage(''); setError('') }}
            onToggleClear={() => setClearKeys((c) => ({ ...c, 'local-openai': !c['local-openai'] }))}
          />
        </div>
      )
    }

    if (p.id === 'openai-api') {
      const url = config.openaiBaseUrl ?? 'https://api.openai.com/v1'
      return (
        <div className="mt-3 border-t border-[var(--line-soft)] pt-3">
          <label className="block text-[12px] text-[var(--text-faint)]">Base URL（包含 /v1 或兼容路径）</label>
          <input
            aria-label="自定义 OpenAI 兼容 API 地址"
            className="field mt-1.5 h-8"
            value={url}
            onChange={(e) => update({ openaiBaseUrl: e.target.value })}
            placeholder="https://api.openai.com/v1"
          />
          <PresetChips presets={CUSTOM_OPENAI_PRESETS} currentUrl={url} onPick={(u) => update({ openaiBaseUrl: u })} />
          <ApiKeyField
            label="API Key（也可通过环境变量 OPENAI_API_KEY 提供）"
            status={settings.apiKeys?.['openai-api']}
            value={keyInputs['openai-api'] ?? ''}
            clearing={!!clearKeys['openai-api']}
            onChange={(v) => { setKeyInputs((k) => ({ ...k, 'openai-api': v })); setMessage(''); setError('') }}
            onToggleClear={() => setClearKeys((c) => ({ ...c, 'openai-api': !c['openai-api'] }))}
          />
        </div>
      )
    }

    if (p.id === 'anthropic-api') {
      return (
        <div className="mt-3 border-t border-[var(--line-soft)] pt-3">
          <label className="block text-[12px] text-[var(--text-faint)]">自定义 Base URL（可选，留空走官方端点）</label>
          <input
            aria-label="Anthropic API 地址"
            className="field mt-1.5 h-8"
            value={config.anthropicBaseUrl ?? ''}
            onChange={(e) => update({ anthropicBaseUrl: e.target.value })}
            placeholder="例如 https://api.anthropic.com 或兼容中转地址"
          />
          <ApiKeyField
            label="API Key（也可通过环境变量 ANTHROPIC_API_KEY 提供）"
            status={settings.apiKeys?.['anthropic-api']}
            value={keyInputs['anthropic-api'] ?? ''}
            clearing={!!clearKeys['anthropic-api']}
            onChange={(v) => { setKeyInputs((k) => ({ ...k, 'anthropic-api': v })); setMessage(''); setError('') }}
            onToggleClear={() => setClearKeys((c) => ({ ...c, 'anthropic-api': !c['anthropic-api'] }))}
          />
        </div>
      )
    }

    return null
  }

  return (
    <div className="mx-auto max-w-[860px] px-5 py-10 sm:px-10 sm:py-14">
      <h1 className="display text-[26px] tracking-tight">设置</h1>
      <p className="mt-2 text-[14px] text-[var(--text-faint)]">
        支持本机模型（Ollama / LM Studio / llama.cpp）、本机 AI 订阅 CLI（Claude / Codex / Gemini）与自定义 API，并可按环节与角色分模型路由。
      </p>

      {/* ── 顶层摘要：隐私开关 + 当前默认模型 ── */}
      <section className="mt-8 frame p-5">
        <Eyebrow>本机隐私与当前默认</Eyebrow>
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-[14px]">
          <input
            type="checkbox"
            checked={config.localOnly}
            onChange={(e) => toggleLocalOnly(e.target.checked)}
          />
          仅使用本机模型，不向外部 AI 服务发送作品内容
        </label>
        <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-faint)]">
          开启时仅允许本机回环地址的本地模型服务（Ollama / 本地 OpenAI 兼容），并拦截 Ollama 云模型别名；关闭后可选用本机 AI 订阅 CLI 与自定义 API。
        </p>

        <div className="mt-5 border-t border-[var(--line-soft)] pt-5">
          <div className="flex flex-wrap items-center gap-2.5 text-[14px]">
            <span className="font-medium">当前后端：{activeProvider.label}</span>
            <Chip tone={probes[activeProvider.id]?.ok ? 'good' : 'mute'}>
              {probes[activeProvider.id]?.ok ? '可用' : '不可用'}
            </Chip>
            <span className="text-[12px] text-[var(--text-faint)]">{probes[activeProvider.id]?.detail}</span>
          </div>
          <div className="mt-3">
            <label className="block text-[12px] text-[var(--text-faint)]">默认模型</label>
            <div className="mt-1.5">
              <ModelInput
                label={`${activeProvider.label} 默认模型`}
                value={modelOf(activeProvider.id)}
                options={options[activeProvider.id] ?? []}
                onChange={(model) => update({ models: { ...config.models, [activeProvider.id]: model } })}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button variant="solid" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存设置'}</Button>
          <span role="status" className="text-[14px] text-[var(--color-celadon)]">{message}</span>
        </div>
        {error && <p role="alert" className="mt-3 text-[14px] text-[var(--accent)]">{error}</p>}
      </section>

      {/* ── AI 接入方式：三大类清晰分组 ── */}
      <section className="mt-8 space-y-6">
        {PROVIDER_GROUPS.map((group) => {
          const groupProviders = providers.filter((p) => p.group === group.id)
          const lockedByLocalOnly = config.localOnly && group.id !== 'local'
          return (
            <div key={group.id} className="frame-thin p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Eyebrow>{group.title}</Eyebrow>
                {lockedByLocalOnly && (
                  <span className="text-[12px] text-[var(--text-faint)]">
                    需取消上方「仅使用本机模型」后启用
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-faint)]">{group.desc}</p>

              <div className="mt-3.5 space-y-2.5">
                {groupProviders.map((p) => {
                  const selected = config.provider === p.id
                  const disabled = config.localOnly && !isLocalProvider(p.id)
                  const configurable = p.id === 'ollama' || p.id === 'local-openai' || p.id === 'openai-api' || p.id === 'anthropic-api'
                  const showDetails = selected || !!expanded[p.id]
                  return (
                    <div
                      key={p.id}
                      className={cx(
                        'border border-[var(--line-soft)] p-4 transition-colors',
                        selected && 'border-[var(--line)] bg-[var(--bg-sunk)]',
                        disabled && 'opacity-55',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2.5 text-[14px]">
                        <label className="flex cursor-pointer flex-wrap items-center gap-2.5">
                          <input
                            type="radio"
                            name="default-provider"
                            checked={selected}
                            disabled={disabled}
                            onChange={() => update({ provider: p.id })}
                          />
                          <span className="font-medium">{p.label}</span>
                        </label>
                        <Chip tone={probes[p.id]?.ok ? 'good' : 'mute'}>
                          {probes[p.id]?.ok ? '可用' : '不可用'}
                        </Chip>
                        <span className="text-[12px] text-[var(--text-faint)]">{probes[p.id]?.detail}</span>
                        {!selected && configurable && (
                          <button
                            type="button"
                            onClick={() => setExpanded((e) => ({ ...e, [p.id]: !e[p.id] }))}
                            className="ml-auto text-[12px] text-[var(--text-dim)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                          >
                            {expanded[p.id] ? '收起配置' : '配置连接'}
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-dim)]">{p.desc}</p>

                      {showDetails && (
                        <>
                          <div className="mt-3">
                            <label className="block text-[12px] text-[var(--text-faint)]">模型名称（可从下拉选择或自由输入）</label>
                            <div className="mt-1.5">
                              <ModelInput
                                label={`${p.label} 模型名称`}
                                value={modelOf(p.id)}
                                options={options[p.id] ?? []}
                                onChange={(model) => update({ models: { ...config.models, [p.id]: model } })}
                              />
                            </div>
                          </div>
                          {renderProviderConfig(p)}
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </section>

      {/* ── 高级与实验性设置（按环节/角色分模型路由 + 自主续写） ── */}
      <details open={hasAdvanced} className="mt-8 border border-[var(--line-soft)] bg-[var(--surface)]">
        <summary className="cursor-pointer select-none px-5 py-3.5 text-[14px] font-medium text-[var(--text-dim)] hover:text-[var(--text)]">
          高级与实验性设置
          <span className="ml-2 text-[12px] font-normal text-[var(--text-faint)]">
            按环节/角色分模型路由 · 自主续写开关
          </span>
        </summary>

        <div className="space-y-8 border-t border-[var(--line-soft)] px-5 py-6">
          {/* 细粒度模型路由 */}
          <div>
            <Eyebrow>按环节与角色分模型路由</Eyebrow>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-faint)]">
              可混用不同接入方式（例如本地模型写初稿、订阅 CLI 或自定义 API 做审校）。优先级：本次调用指定 → 环节＋角色 → 环节 → 角色 → 全局默认。
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[12px]">
                环节
                <select className="field mt-1 h-8" value={draft.stageId ?? ''} onChange={(e) => setDraft({ ...draft, stageId: e.target.value || undefined })}>
                  <option value="">全部环节</option>
                  {stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </label>
              <label className="text-[12px]">
                角色
                <select className="field mt-1 h-8" value={draft.role ?? ''} onChange={(e) => setDraft({ ...draft, role: e.target.value || undefined })}>
                  <option value="">全部角色</option>
                  {AI_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label className="text-[12px]">
                后端
                <select
                  className="field mt-1 h-8"
                  value={draft.provider}
                  onChange={(e) => {
                    const provider = e.target.value as ProviderId
                    setDraft({ ...draft, provider, model: modelOf(provider) })
                  }}
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id} disabled={config.localOnly && !isLocalProvider(p.id)}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-[12px]">
                模型
                <div className="mt-1">
                  <ModelInput
                    label="规则模型"
                    value={draft.model}
                    options={options[draft.provider] ?? []}
                    onChange={(model) => setDraft({ ...draft, model })}
                  />
                </div>
              </div>
            </div>
            <div className="mt-3"><Button variant="quiet" onClick={addRule}>添加或更新规则</Button></div>
            <div className="mt-3 divide-y divide-[var(--line-soft)]">
              {config.routing.rules.map((rule) => (
                <div key={routingKey(rule)} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
                  <span>{stageName(rule.stageId)} · {rule.role ?? '全部角色'}</span>
                  <span className="text-[12px] text-[var(--text-faint)]">
                    {name(rule.provider)} / {rule.model}
                    {config.localOnly && !isLocalProvider(rule.provider) ? '（仅本机模式已拦截）' : ''}
                  </span>
                  <button
                    type="button"
                    className="ml-auto text-[12px] text-[var(--accent)]"
                    onClick={() => update({ routing: { version: 1, rules: config.routing.rules.filter((r) => routingKey(r) !== routingKey(rule)) } })}
                  >
                    移除
                  </button>
                </div>
              ))}
              {!config.routing.rules.length && <p className="py-2 text-[12px] text-[var(--text-faint)]">尚未设置覆盖规则，所有调用使用默认模型。</p>}
            </div>
          </div>

          {/* 实验性：自主续写 */}
          <div className="border-t border-[var(--line-soft)] pt-5">
            <Eyebrow>实验性功能</Eyebrow>
            <label className="mt-2.5 flex cursor-pointer items-center gap-3 text-[14px]">
              <input
                type="checkbox"
                checked={!!config.experimentalAutopilot}
                onChange={(e) => update({ experimentalAutopilot: e.target.checked })}
              />
              在写作台显示「自主续写」模式
            </label>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-faint)]">
              默认关闭。开启后可在写作台手动切入连续生成模式（直接落库，保留门禁刹车与 auto/ 调用留痕；关闭时后端接口同步拦截）。
            </p>
          </div>
        </div>
      </details>

      {/* ── 底部操作栏 ── */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="solid" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存全部设置'}</Button>
        <span role="status" className="text-[14px] text-[var(--color-celadon)]">{message}</span>
        <span className="ml-auto text-[12px] text-[var(--text-faint)]">
          内置资产：方法论卡片 {counts.craft} · 核心资源 {counts.resources}
        </span>
      </div>
    </div>
  )
}

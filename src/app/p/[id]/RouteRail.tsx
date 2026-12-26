'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import type { Layer, LayerId, Weight } from '@/lib/stages'
import { Tenon, cx } from '@/components/ui'

export interface RailItem {
  id: string
  no: number
  title: string
  layer: LayerId
  weight: Weight
  minViable: boolean
  crossBook: boolean
  sequential: boolean
  done: number
  total: number
  passed: boolean
  started: boolean
}

/**
 * 左轨收敛为日常写作的 3 大工作区（设定 / 结构 / 写作台）；
 * 完整 46 环节地图默认折叠为「专家模式」，按需展开，不把内部对象模型直接压给作者。
 */
export default function RouteRail({
  projectId,
  items,
  layers,
  hasGenre,
}: {
  projectId: string
  items: RailItem[]
  layers: Layer[]
  hasGenre: boolean
}) {
  const path = usePathname()
  const onStagePage = path.startsWith(`/p/${projectId}/s/`)
  const [expert, setExpert] = useState(onStagePage)
  const [mode, setMode] = useState<'route' | 'all'>('route')

  const mv = items.filter((i) => i.minViable)
  const mvDone = mv.filter((i) => i.passed).length
  const core = items.filter((i) => i.weight === '必经' && i.sequential)
  const coreDone = core.filter((i) => i.passed).length

  const visible = (i: RailItem) => (mode === 'all' ? true : i.weight !== '不适用')

  return (
    <nav className="flex-1 overflow-y-auto px-2.5 pb-6">
      {/* 核心工作区：4 个直白入口 */}
      <Quick href={`/p/${projectId}/write`} path={path} accent>
        写作台 · 执笔与审校
      </Quick>
      <Quick href={`/p/${projectId}`} path={path}>
        总览
      </Quick>

      <div className="eyebrow px-2.5 pb-1 pt-4">设定与构思</div>
      <Quick href={`/p/${projectId}/interview`} path={path}>开书访谈</Quick>
      <Quick href={`/p/${projectId}/s/b7-concept`} path={path}>核心创意与卖点</Quick>
      <Quick href={`/p/${projectId}/cast`} path={path}>人物档案</Quick>

      <div className="eyebrow px-2.5 pb-1 pt-4">大纲与伏笔</div>
      <Quick href={`/p/${projectId}/s/f1-outline`} path={path}>全书总纲</Quick>
      <Quick href={`/p/${projectId}/s/f2-volume`} path={path}>卷纲与章节</Quick>
      <Quick href={`/p/${projectId}/threads`} path={path}>伏笔账本</Quick>

      {/* 温和的动笔准备进度提示（不阻断写作） */}
      <Link
        href={`/p/${projectId}/guide`}
        className="mt-5 block border border-[var(--line-soft)] px-3 py-2.5 transition-colors hover:border-[var(--line)]"
      >
        <div className="flex items-baseline justify-between">
          <span className="eyebrow">动笔准备</span>
          <span className="num text-[12px] text-[var(--text-faint)]">
            {mvDone}/{mv.length}
          </span>
        </div>
        <div className="mt-2 flex gap-[5px]">
          {mv.map((i) => (
            <Tenon
              key={i.id}
              seated={i.passed}
              size={12}
              tone={mvDone === mv.length ? 'good' : 'accent'}
              idle={!i.started}
            />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-faint)]">
          {mvDone === mv.length ? '关键设定已齐备' : '点此查看建议补全项，不挡直接开写'}
        </p>
      </Link>

      {/* 专家模式：完整 46 环节图谱（默认收起） */}
      <div className="mt-5 border-t border-[var(--line-soft)] pt-3">
        <button
          type="button"
          onClick={() => setExpert(!expert)}
          className="flex w-full items-center justify-between rounded-[2px] px-2.5 py-1.5 text-left text-[12px] text-[var(--text-faint)] transition-colors hover:bg-[var(--bg-sunk)]/60 hover:text-[var(--text)]"
        >
          <span>{expert ? '▾' : '▸'} 完整工作流（46 环节）</span>
          <span className="num text-[11px]">{coreDone}/{core.length}</span>
        </button>

        {expert && (
          <div className="mt-2">
            <div className="flex items-center gap-1.5 px-2.5">
              <button
                type="button"
                onClick={() => setMode(mode === 'route' ? 'all' : 'route')}
                className="text-[11px] text-[var(--text-faint)] transition-colors hover:text-[var(--text)]"
              >
                {mode === 'route' ? '当前裁剪路线' : '全部 46 环节'}
                <span className="ml-1 opacity-60">切换</span>
              </button>
            </div>
            {!hasGenre && (
              <p className="mt-1.5 px-2.5 text-[11px] leading-relaxed text-[var(--text-faint)]">
                尚未指定题材类型，暂显示全部环节。
              </p>
            )}

            {layers.map((l) => {
              const ls = items.filter((i) => i.layer === l.id && visible(i))
              if (!ls.length) return null
              return (
                <div key={l.id}>
                  <div className="eyebrow flex items-center gap-1.5 px-2.5 pb-1 pt-4">
                    <span className="h-[6px] w-[6px] rounded-sm" style={{ background: `hsl(${l.hue} 46% 52%)` }} />
                    {l.title}
                    {l.id === 'author' && <span className="text-[11px] opacity-70">跨书</span>}
                    {l.id === 'protocol' && <span className="text-[11px] opacity-70">随时</span>}
                  </div>
                  {ls.map((i) => {
                    const on = path === `/p/${projectId}/s/${i.id}`
                    const dim = i.weight !== '必经'
                    return (
                      <Link
                        key={i.id}
                        href={`/p/${projectId}/s/${i.id}`}
                        className={cx(
                          'group relative flex items-center gap-2 rounded-[2px] px-2.5 py-[6px] text-[14px] transition-colors',
                          on ? 'bg-[var(--bg-sunk)] font-medium text-[var(--text)]' : 'hover:bg-[var(--bg-sunk)]/60',
                          dim ? 'text-[var(--text-faint)]' : 'text-[var(--text-dim)]',
                          i.weight === '不适用' && 'line-through decoration-[var(--line)]',
                        )}
                      >
                        {on && (
                          <span className="absolute left-0 top-1/2 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]" />
                        )}
                        <span className="num w-5 flex-none text-[11px] text-[var(--text-faint)]">
                          {String(i.no).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{i.title}</span>
                        {i.minViable && !i.passed && (
                          <span className="flex-none text-[11px] text-[var(--accent)]" title="关键准备项">
                            ●
                          </span>
                        )}
                        <span className="num flex-none text-[11px] text-[var(--text-faint)]">
                          {i.passed ? (
                            <span style={{ color: 'var(--color-celadon)' }}>✓</span>
                          ) : i.started ? (
                            `${i.done}/${i.total}`
                          ) : (
                            ''
                          )}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </nav>
  )
}

function Quick({
  href,
  path,
  accent,
  children,
}: {
  href: string
  path: string
  accent?: boolean
  children: React.ReactNode
}) {
  const on = path === href
  return (
    <Link
      href={href}
      className={cx(
        'relative block rounded-[2px] px-2.5 py-[7px] text-[14px] transition-colors',
        on ? 'bg-[var(--bg-sunk)] font-medium text-[var(--text)]' : 'text-[var(--text-dim)] hover:bg-[var(--bg-sunk)]/60',
        accent && !on && 'font-medium text-[var(--accent)]',
      )}
    >
      {on && <span className="absolute left-0 top-1/2 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]" />}
      {children}
    </Link>
  )
}

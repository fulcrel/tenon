import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  cast,
  chapters,
  decisions,
  locks,
  metrics,
  projects,
  stageStore,
  threads,
  volumes,
} from '@/lib/repo'
import { LAYERS, STAGES, gateProgress, isSequential } from '@/lib/stages'
import { weightsOf } from '@/lib/route'
import { autosOf } from '@/lib/gate-ctx'
import { PipelineRibbon, ribbonCells } from '@/components/PipelineRibbon'
import { Chip, Eyebrow } from '@/components/ui'
import ProjectHeader from './ProjectHeader'

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const p = projects.get(id)
  if (!p) notFound()

  const states = stageStore.all(id)
  const weights = weightsOf(p)
  const autos = autosOf(id)
  const cells = ribbonCells(states, weights, autos)
  const chs = chapters.list(id)
  const ths = threads.list(id)
  const people = cast.list(id)
  const words = chs.reduce((s, c) => s + c.words, 0)
  const dec = decisions.list(id)
  const lk = locks.list(id)
  const ms = metrics.list(id)

  // 下一步只从顺序主干里挑：优先关键准备项（minViable），避免刚开书就推跨书的作者层
  const seqCells = cells.filter((c) => isSequential(c.stage) && c.weight === '必经')
  const next =
    seqCells.find((c) => c.stage.minViable && !c.passed) ??
    seqCells.find((c) => !c.passed)
  const overdue = ths.filter(
    (t) => (t.status === '已埋设' || t.status === '已强化') && t.plan_ch != null && chs.length > t.plan_ch,
  )

  return (
    <div className="mx-auto max-w-[1000px] px-10 py-10">
      <ProjectHeader project={p} />

      {/* 快捷入口：直接进入写作或推进下一步 */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href={`/p/${id}/write`}
          className="inline-flex h-9 items-center rounded-[2px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--on-accent)] transition-opacity hover:opacity-90"
        >
          进入写作台 →
        </Link>
        <Link
          href={`/p/${id}/interview`}
          className="inline-flex h-9 items-center rounded-[2px] border border-[var(--line)] px-4 text-[14px] text-[var(--text-dim)] transition-colors hover:border-[var(--text-faint)] hover:text-[var(--text)]"
        >
          开书访谈（4 问出初版设定）
        </Link>
        {next && (
          <Link
            href={`/p/${id}/s/${next.stage.id}`}
            className="inline-flex h-9 items-center gap-2 rounded-[2px] border border-[var(--line-soft)] px-3.5 text-[14px] text-[var(--text-dim)] transition-colors hover:border-[var(--accent)]/40 hover:text-[var(--text)]"
          >
            <span className="text-[12px] text-[var(--accent)]">建议补全</span>
            <span>{next.stage.title}</span>
            <span className="num text-[12px] text-[var(--text-faint)]">{next.done}/{next.total}</span>
          </Link>
        )}
      </div>

      {/* 真相源 */}
      <section className="mt-9">
        <Eyebrow>作品状态</Eyebrow>
        <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden border border-[var(--line-soft)] bg-[var(--line-soft)] sm:grid-cols-4">
          {[
            { k: '人物', v: people.length, s: `主角 ${people.filter((x) => x.role === '主角').length} · 反派 ${people.filter((x) => x.role === '反派').length}`, href: `/p/${id}/cast` },
            { k: '伏笔', v: ths.length, s: `未收 ${ths.filter((t) => t.status === '已埋设' || t.status === '已强化').length}${overdue.length ? ` · 逾期 ${overdue.length}` : ''}`, href: `/p/${id}/threads` },
            {
              k: '卷 / 章',
              v: `${volumes.list(id).length} / ${chs.length}`,
              s: words > 0
                ? `${chs.filter((c) => c.words > 0).length} 章有正文 · ${(words / 10000).toFixed(1)} 万字`
                : chs.length
                  ? '正文待填'
                  : '点击去写作台新建',
              href: `/p/${id}/write`,
            },
            { k: '已发布', v: chs.filter((c) => c.status === '已发布').length, s: ms.length ? `${ms.length} 章有数据` : '无数据', href: `/p/${id}/s/h2-metrics` },
          ].map((x) => (
            <Link key={x.k} href={x.href} className="bg-[var(--surface)] px-4 py-4 transition-colors hover:bg-[var(--bg-sunk)]">
              <div className="eyebrow">{x.k}</div>
              <div className="num mt-1.5 text-[26px] font-light leading-none">{x.v}</div>
              <div className="mt-2 truncate text-[12px] text-[var(--text-faint)]">{x.s}</div>
            </Link>
          ))}
        </div>
        {overdue.length > 0 && (
          <p className="mt-2.5 text-[12px] text-[var(--accent)]">
            {overdue.map((t) => t.fid).join('、')} 已超过计划回收章，建议在写作台安排回收。
          </p>
        )}
      </section>

      {/* 创作管线概览 */}
      <section className="mt-10">
        <div className="flex items-baseline justify-between">
          <Eyebrow>创作进度</Eyebrow>
          <span className="num text-[12px] text-[var(--text-faint)]">
            主干 {seqCells.filter((c) => c.passed).length}/{seqCells.length}
          </span>
        </div>
        <div className="mt-3">
          <PipelineRibbon cells={cells} projectId={id} height={30} showLayers />
        </div>
      </section>

      {/* 锁定项 / 决策留痕 */}
      <section className="mt-10 grid gap-5 sm:grid-cols-2">
        <div>
          <Eyebrow>锁定项 · 禁止修改</Eyebrow>
          {lk.length === 0 ? (
            <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--text-faint)]">
              还没有锁定项。章节回写时若确立了“后续不能改动”的核心设定（如规则代价、关键身世），可记在这里。
            </p>
          ) : (
            <ul className="mt-2.5 space-y-1.5">
              {lk.map((x) => (
                <li key={x.id} className="text-[14px] leading-relaxed text-[var(--text-dim)]">
                  <span className="text-[var(--accent)]">·</span> {x.item}
                  {x.reason && <span className="ml-1.5 text-[12px] text-[var(--text-faint)]">{x.reason}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <Eyebrow>决策留痕</Eyebrow>
          {dec.length === 0 ? (
            <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--text-faint)]">
              涉及回改已发正文或修改锁定设定时，可在此记录依据与结论，防止长篇推进中的设定遗忘与反复推翻。
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {dec.slice(0, 6).map((d) => (
                <li key={d.id} className="text-[14px] leading-relaxed">
                  <div className="flex items-center gap-1.5">
                    <Chip tone={d.signed ? 'good' : 'warn'}>{d.signed ? '已签字' : '待签'}</Chip>
                    <span className="text-[12px] text-[var(--text-faint)]">{d.kind}</span>
                    <span className="text-[12px] text-[var(--text-faint)]">{d.evidence}</span>
                  </div>
                  <div className="mt-0.5 text-[var(--text-dim)]">{d.motion}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 各层门禁（默认折叠，按需展开专家明细） */}
      <details className="mt-10 border border-[var(--line-soft)] bg-[var(--surface)]">
        <summary className="cursor-pointer select-none px-5 py-3.5 text-[14px] font-medium text-[var(--text-dim)] hover:text-[var(--text)]">
          查看完整 46 环节门禁盘（专家视图）
        </summary>
        <div className="space-y-3 border-t border-[var(--line-soft)] p-5">
          {LAYERS.map((l) => {
            const ss = STAGES.filter((s) => s.layer === l.id)
            return (
              <div key={l.id} className="frame-thin px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-sm" style={{ background: `hsl(${l.hue} 46% 52%)` }} />
                  <span className="text-[14px] font-semibold">{l.title}</span>
                  <span className="text-[12px] text-[var(--text-faint)]">{l.desc}</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-3">
                  {ss.filter((s) => weights[s.id] !== '不适用').map((s) => {
                    const g = gateProgress(s, states[s.id]?.gate ?? {}, autos)
                    return (
                      <Link
                        key={s.id}
                        href={`/p/${id}/s/${s.id}`}
                        className="group flex items-center gap-2 py-0.5"
                      >
                        <span className="num w-4 flex-none text-[12px] text-[var(--text-faint)]">{s.no}</span>
                        <span className="min-w-0 flex-1 truncate text-[14px] text-[var(--text-dim)] group-hover:text-[var(--text)]">
                          {s.title}
                        </span>
                        {g.passed ? (
                          <Chip tone="good">过</Chip>
                        ) : g.hardLeft ? (
                          <span className="num flex-none text-[12px] text-[var(--accent)]">硬{g.hardLeft}</span>
                        ) : (
                          <span className="num flex-none text-[12px] text-[var(--text-faint)]">
                            {g.done}/{g.total}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </details>
    </div>
  )
}

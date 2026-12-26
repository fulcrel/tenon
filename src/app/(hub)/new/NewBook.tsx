'use client'

import { useState } from 'react'
import { createProject } from '@/lib/actions'
import { GENRES } from '@/lib/genre'
import { VENUES, type VenueId } from '@/lib/platform'
import { Eyebrow, cx } from '@/components/ui'

/**
 * 极简开书：一屏完成建书。
 * 只让用户做最自然的两件事（起个工作代号 + 选一个写作节奏），
 * 题材类型与细粒度规则全部设为可选，随时在书内补全，不拦路。
 */
export default function NewBook() {
  const [venueId, setVenueId] = useState<VenueId>('fast-serial')
  const [genreId, setGenreId] = useState('')
  const [title, setTitle] = useState('')

  const venue = VENUES.find((v) => v.id === venueId) ?? VENUES[0]
  const fitGenres = GENRES.filter((g) => g.venueFit.includes(venue.id))
  const otherGenres = GENRES.filter((g) => !g.venueFit.includes(venue.id))

  return (
    <div className="mx-auto max-w-[780px] px-6 py-12 sm:px-10 sm:py-14">
      <Eyebrow>开新书</Eyebrow>
      <h1 className="display mt-3 text-[26px]">写下想法，立刻开始</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-dim)]">
        只需填一个书名或临时工作代号即可创建。大纲、人物与节奏预设都可以边写边调整。
      </p>

      <form action={createProject} className="seat mt-8 space-y-7">
        <input type="hidden" name="venue" value={venueId} />
        <input type="hidden" name="genre" value={genreId} />

        {/* 1 · 书名与一句话想法 */}
        <div className="frame p-5 space-y-4">
          <div>
            <label htmlFor="book-title" className="block text-[14px] font-medium">
              书名 / 工作代号
            </label>
            <input
              id="book-title"
              name="title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field mt-2"
              placeholder="还没定书名就先写代号，例如《潮汐测绘局》"
            />
          </div>

          <div>
            <label htmlFor="book-logline" className="block text-[14px] font-medium">
              一句话想法 <span className="text-[12px] font-normal text-[var(--text-faint)]">可选</span>
            </label>
            <textarea
              id="book-logline"
              name="logline"
              rows={2}
              className="field mt-2 resize-y"
              placeholder="一个人 + 他想得到什么 + 什么挡着他（留空也可以，下一步开书访谈会帮你问出来）"
            />
          </div>
        </div>

        {/* 2 · 写作节奏预设 */}
        <div>
          <Eyebrow>写作节奏预设</Eyebrow>
          <p className="mt-1.5 text-[12px] text-[var(--text-faint)]">
            决定默认的单章字数与审稿节奏提醒，不绑定任何外部平台，创建后随时可换。
          </p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {VENUES.map((v) => {
              const on = venueId === v.id
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVenueId(v.id)}
                  className={cx(
                    'border p-3.5 text-left transition-colors',
                    on ? 'border-[var(--accent)] bg-[var(--accent)]/6' : 'border-[var(--line-soft)] hover:border-[var(--line)]',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[14px] font-medium">{v.name}</span>
                    <span className="num text-[11px] text-[var(--text-faint)]">
                      {v.words[0]}–{v.words[1]} 字/章
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] leading-relaxed text-[var(--text-dim)]">{v.tagline}</div>
                </button>
              )
            })}
          </div>
        </div>

        {/* 3 · 可选：指定题材类型 */}
        <details className="border border-[var(--line-soft)] bg-[var(--surface)]">
          <summary className="cursor-pointer select-none px-4 py-3 text-[14px] text-[var(--text-dim)] hover:text-[var(--text)]">
            可选：指定题材类型
            {genreId && (
              <span className="ml-2 text-[12px] text-[var(--accent)]">
                已选：{GENRES.find((g) => g.id === genreId)?.name}
              </span>
            )}
          </summary>
          <div className="space-y-4 border-t border-[var(--line-soft)] px-4 py-4">
            <div className="flex flex-wrap gap-1.5">
              {fitGenres.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenreId(genreId === g.id ? '' : g.id)}
                  className={cx(
                    'rounded-[2px] border px-2.5 py-1.5 text-[14px] transition-colors',
                    genreId === g.id
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--text-dim)] hover:border-[var(--text-faint)]',
                  )}
                >
                  {g.name}
                </button>
              ))}
            </div>
            {otherGenres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {otherGenres.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGenreId(genreId === g.id ? '' : g.id)}
                    className={cx(
                      'rounded-[2px] border px-2.5 py-1.5 text-[14px] transition-colors',
                      genreId === g.id
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-[var(--line-soft)] text-[var(--text-faint)] hover:border-[var(--line)]',
                    )}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </details>

        {/* 4 · 动作 */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            name="startMode"
            value="interview"
            disabled={!title.trim()}
            className="h-9 rounded-[2px] border border-[var(--accent)] bg-[var(--accent)] px-5 text-[14px] font-medium text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            创建并用 4 问访谈生成初版设定 →
          </button>
          <button
            type="submit"
            name="startMode"
            value="write"
            disabled={!title.trim()}
            className="h-9 rounded-[2px] border border-[var(--line)] px-4 text-[14px] text-[var(--text-dim)] transition-colors hover:border-[var(--text-faint)] hover:text-[var(--text)] disabled:opacity-35"
          >
            直接进入写作台
          </button>
        </div>
      </form>
    </div>
  )
}

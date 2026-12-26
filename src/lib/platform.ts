// 写作节奏预设（Writing Profiles）
//
// 不绑定任何具体商业平台名称、分成规则或主观读者标签；
// 只抽象出长篇连载与长篇写作真正影响引擎行为的客观结构参数：
// 单章字数区间、最大节拍间隔、蓄能窗口、主轴契约与硬性写作提醒。

export type ChannelId = '男频' | '女频'
export type PacingId = 'fast' | 'long'
export type VenueId = 'fast-serial' | 'long-arc' | 'relationship-arc' | 'freeform'

export interface Venue {
  id: VenueId
  /** 展示名称（中立节奏预设名） */
  name: string
  /** 节奏档位：快节奏留存向 / 长线纵深向 */
  pacing: PacingId
  /** 默认叙事主轴（用于裁剪路线与情感线提示） */
  channel: ChannelId
  tagline: string
  /** 核心留存/节奏考验窗口 */
  deathline: string
  /** 建议关注的阅读反馈指标 */
  metrics: string[]
  /** 单章目标字数区间 */
  words: [number, number]
  wordsNote: string
  /** 中爽及以上的最大允许间隔（章） */
  maxBeatGap: number
  /** 蓄能的耐受窗口（章） */
  tensionWindow: number
  /** 目标阅读场景 */
  readers: string
  /** 常见适配题材 */
  hotGenres: string[]
  /** 写作硬约束（进入生成与审稿提示词） */
  hardRules: string[]
}

const FAST_HARD = [
  '第 1 章前 300~500 字建立具体冲突或钩子，避免大段前置世界观说明',
  '前 3 章交代清楚：主角处境、核心能力/优势、第一次具体兑现、长期目标方向',
  '每章章尾保留明确钩子，避免平淡收尾',
  '压抑蓄能尽量不超过 1~2 章即给阶段性反馈',
  '叙事主线清晰，避免过早展开过多并行支线',
]

const LONG_HARD = [
  '世界观具备纵深与升级空间，设定随剧情分批展开，避免开头堆砌',
  '成长或主线节奏不断层，每阶段有清晰目标、阻力与阶段兑现',
  '分卷结构明确，卷末形成完整高潮与下一卷钩子',
  '严格保持设定与伏笔前后自洽，不靠临时新增规则救场',
]

export const VENUES: Venue[] = [
  {
    id: 'fast-serial',
    name: '快节奏连载',
    pacing: 'fast',
    channel: '男频',
    tagline: '短章高频、强钩子、高推进密度',
    deathline: '前 3 章。开篇冲突与首次兑现直接决定读者留存。',
    metrics: ['完读率', '追读率', '停留时长', '收藏率'],
    words: [2000, 3000],
    wordsNote: '适合移动端碎片阅读：段落精炼、对白利落、每章有推进',
    maxBeatGap: 3,
    tensionWindow: 2,
    readers: '碎片时间阅读为主，偏好清晰主线、高频反馈与强悬念断章。',
    hotGenres: ['都市异能', '系统流', '规则怪谈', '末世求生', '都市职场商战', '种田基建'],
    hardRules: FAST_HARD,
  },
  {
    id: 'long-arc',
    name: '长线连载',
    pacing: 'long',
    channel: '男频',
    tagline: '长章纵深、重世界观自洽与卷级高潮',
    deathline: '前 30 章与第一卷末。长线逻辑与卷级兑现决定追更粘性。',
    metrics: ['收藏转化', '长线留存', '追更比', '读者反馈'],
    words: [3000, 4500],
    wordsNote: '适合深度连载：信息密度充足，扩写补场景与反应，不灌水',
    maxBeatGap: 8,
    tensionWindow: 5,
    readers: '偏好完整世界观、严密伏笔回收与长线成长弧光的深度读者。',
    hotGenres: ['玄幻修仙', '科幻', '历史权谋', '武侠', '无限流', '悬疑推理'],
    hardRules: LONG_HARD,
  },
  {
    id: 'relationship-arc',
    name: '情感与关系驱动',
    pacing: 'long',
    channel: '女频',
    tagline: '事业与情感双主轴、强人物弧光与关系节点',
    deathline: '前 5~10 章。人物立住与关系张力决定读者是否继续追看。',
    metrics: ['收藏转化', '追更粘性', '互动评论', '完读率'],
    words: [2500, 4500],
    wordsNote: '兼顾情节推进与情绪细节，保持人物动机与关系变化清晰',
    maxBeatGap: 6,
    tensionWindow: 4,
    readers: '重视人物立体度、双向情感张力与主角主体性的读者。',
    hotGenres: ['现代言情', '女强玄幻仙侠', '宅斗宫斗', '重生复仇', '穿书快穿', '年代文', '娱乐圈', '悬疑推理'],
    hardRules: [
      ...LONG_HARD,
      '成长线与情感线双主轴互相供能，每 5~8 章推进一次关系状态变化',
      '主角始终保有清晰主体性与行动动机，核心问题不依赖他人代劳',
    ],
  },
  {
    id: 'freeform',
    name: '自由长篇',
    pacing: 'long',
    channel: '男频',
    tagline: '不设硬性商业爽点密度，聚焦结构自洽与完本',
    deathline: '每卷结构闭环。重点保持主线聚焦、伏笔回收与人物一致。',
    metrics: ['完读进度', '伏笔回收率', '章节字数'],
    words: [2000, 5000],
    wordsNote: '按题材自然定章长，重场景质感与信息增量',
    maxBeatGap: 12,
    tensionWindow: 8,
    readers: '关注主题深度、人物弧光与整体叙事完整性的长篇读者。',
    hotGenres: ['科幻', '悬疑推理', '历史权谋', '武侠', '种田基建'],
    hardRules: [
      '开篇尽快进入具体人物与处境，避免大段抽象背景说明',
      '保持人物动机、时间线与核心设定前后一致',
      '每卷有清晰推进目标，已埋伏笔有明确回收计划',
    ],
  },
]

export const VENUE_MAP: Record<string, Venue> = Object.fromEntries(VENUES.map((v) => [v.id, v]))

/** 向后兼容旧版数据库和导入参数里可能残留的历史 ID（不在界面暴露） */
const LEGACY_MAP: Record<string, VenueId> = {
  'fanqie-m': 'fast-serial',
  'qimao-m': 'fast-serial',
  'fanqie-f': 'relationship-arc',
  'qimao-f': 'relationship-arc',
  qidian: 'long-arc',
  zongheng: 'long-arc',
  qdmm: 'relationship-arc',
  hongxiu: 'relationship-arc',
  yunqi: 'relationship-arc',
  jjwxc: 'relationship-arc',
}

export function normalizeVenueId(id?: string | null): VenueId {
  if (!id) return 'fast-serial'
  if (id in VENUE_MAP) return id as VenueId
  return LEGACY_MAP[id] ?? 'fast-serial'
}

export function resolveVenue(id?: string | null): Venue {
  return VENUE_MAP[normalizeVenueId(id)]
}

export function venuesOf(channel: ChannelId): Venue[] {
  return VENUES.filter((v) => v.channel === channel)
}

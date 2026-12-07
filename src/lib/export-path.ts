import path from 'node:path'

/** 导出目录必须是根目录下的一个文件名；同时处理 Windows 的尾部点/空格和设备名。 */
export function exportDirectory(root: string, title: string): string {
  let name = title.replace(/[\/\\:*?"<>|\x00-\x1f]/g, '_').slice(0, 60).replace(/[. ]+$/g, '')
  if (!name || name === '.' || name === '..') throw new Error('作品标题不能作为导出目录名，请先修改标题')
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `_${name}`
  const base = path.resolve(root)
  const directory = path.resolve(base, name)
  if (path.dirname(directory) !== base) throw new Error('导出目录越过了允许的根目录')
  return directory
}

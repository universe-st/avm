/** 每段完整脚本单独认读。改词、改分支或只从中间预览都不会误认成旧段。 */
export function storyId(scene: string, script: readonly unknown[]): string {
  const text = JSON.stringify(script);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return `${scene}:${text.length}:${hash >>> 0}`;
}

export function normalizeReadStory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]+:\d+:\d+$/.test(id));
  return [...new Set(valid)].slice(-512);
}

/** 仍走一次补全、一次翻页。每帧最多消费一次，卡顿恢复也不跨页追赶。 */
export class FastForward {
  private elapsed = 0;

  tick(dt: number): boolean {
    this.elapsed += dt;
    if (this.elapsed < 160) return false;
    this.elapsed = 0;
    return true;
  }
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CINING_OPENING_BEATS,
  CINING_OPENING_CUE_SEQUENCE,
  CINING_OPENING_INDEXES,
  CINING_OPENING_LINES,
  CINING_OPENING_STAGE,
  decideCiningOpeningEntry,
  normalizeCiningPreviewPhase,
  openingActorAt,
  openingBeatAt,
  openingCuesAt,
  openingNpcAt,
} from '../src/story/ch01-cining-opening';
import { isForbiddenLineStart, type DialogueLine } from '../src/story/dialogue';
import { paginateText } from '../src/story/dialogue-player';
import { portraitForSpeaker, reducePortraitForLine } from '../src/story/portraits';
import {
  newCiningSnapshot,
  newCiningState,
  readCiningState,
  sanitizeCiningSnapshot,
  writeCiningState,
} from '../src/app/cining-state';
import { FieldBag } from '../src/app/field-bag';
import { starterRun } from '../src/rpg/run-state';
import { CINING_ROOM } from '../src/map/rooms/ch01-cining';
import { isWalkableTile } from '../src/map/core/room';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { KITCHEN_CAST } from '../src/assets/keys';
import { MODULES } from '../src/app/modules';
import { STAGE_CATALOG } from '../src/dev/stage-catalog';
import {
  FLIGHT_KILL_LINES,
  FLIGHT_KILL_TRANSFORM_INDEX,
  FETCH_FOOD_LINES,
  FOLLOW_START_LINES,
} from '../src/story/ch01-kitchen-follow';
import { KITCHEN_NODES } from '../src/story/ch01-kitchen';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');

afterEach(() => vi.unstubAllGlobals());

function memoryLocal() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    map,
  };
}

/** 用户邮件 uid=275 原文全量快照（speaker → text）。 */
const EXPECTED_SCRIPT: readonly { readonly speaker: string; readonly text: string }[] = [
  { speaker: '周全', text: '得赶紧找到老郑。刚才那两个厨子说得明白——楚公公让他们把膳送到养心殿，老郑就在那儿。可这养心殿……怎么走来着？' },
  { speaker: '旁白', text: '这时，一个太监从你前方走过。' },
  { speaker: '周全', text: '不如，问问路？' },
  { speaker: '旁白', text: '你走上前，轻轻拍了拍太监的后背。' },
  { speaker: '太监', text: '欸？麦御厨？咱家正要去御膳房寻您，倒在这儿碰上了——省得再跑一趟腿了。' },
  { speaker: '周全', text: '找我？' },
  { speaker: '太监', text: '可不是嘛。皇上啊，刚啃了俩香辣鸡腿堡，嘴里又干又辣，拍着桌子打发咱家来找您，劳驾您呐，再带两杯快乐水来。' },
  { speaker: '周全', text: '那皇上还是在养心殿吗？' },
  { speaker: '太监', text: '是啊。皇上除了上朝，哪天不在那儿？' },
  { speaker: '周全', text: '那个……这位公公，今儿养心殿那条道，怎么走来着？我这一急，叫御膳房的油烟给熏忘了。您给指个路？' },
  { speaker: '太监', text: '您忘了？您一天往养心殿跑十几趟，闭着眼都该摸得着道儿啊。' },
  { speaker: '周全', text: '我这不是贵人多忘事嘛。' },
  { speaker: '太监', text: '贵人？哟——麦御厨如今，真拿自个儿当贵人了。' },
  { speaker: '旁白', text: '太监直勾勾地盯着你，半晌没吭声。你这才意识到自己说错了话。' },
  { speaker: '周全', text: '…………' },
  { speaker: '太监', text: '也是。您现在是贵人了，可不得多忘事嘛。走，咱家带您去吧。' },
  { speaker: '周全', text: '（不成，我这变身坚持不了太久，一会儿就露馅了。）' },
  { speaker: '周全', text: '不用不用。我这快乐水还得现熬，总不能叫您干等着。您先回去复命，我随后就到。先跟我说说，怎么走吧？' },
  { speaker: '太监', text: '那养心殿啊，打这儿往北，顺着宫墙再往东一绕就到了。不过麦御厨，有句话不知咱家当讲不当讲。' },
  { speaker: '周全', text: '您说。' },
  { speaker: '太监', text: '这人呐，最怕一朝得宠，就忘了自己几斤几两。大安宫那位爷，可还康健着呢——心里可得掂量掂量，别到时候吃不了兜着走。' },
  { speaker: '周全', text: '（啥情况？怎么突然阴阳怪气起来了。合着这老麦平时得有多招人恨啊？不对，他这话里有话啊……）' },
  { speaker: '周全', text: '大安宫那位爷？您说的，可是太上皇吗？' },
  { speaker: '太监', text: '哟——看来您心里门儿清啊，咱家还当您得了新主子的宠，连这茬儿都忘了呢。得了，赶紧去准备那什么……快乐水吧，皇上可得等急了。' },
  { speaker: '旁白', text: '太监哼了一声，转身就要走。你突然变回了原本的模样，掏出匕首狠狠向前一戳。' },
  { speaker: '太监', text: '哎……哟……喂……' },
  { speaker: '旁白', text: '白光一闪，站在原地的已是那太监的模样。' },
  { speaker: '周全（太监形态）', text: '养心殿……先得出了这慈宁宫。老郑，你可别出事。' },
];

describe('275 慈宁宫开幕 · 台词快照（2026-12-21 用户拍板润色稿）', () => {
  it('全套 28 句/speaker 与润色稿快照逐字一致', () => {
    expect(CINING_OPENING_LINES).toHaveLength(EXPECTED_SCRIPT.length);
    expect(
      CINING_OPENING_LINES.map((line) => ({ speaker: line.speaker ?? '', text: line.text })),
    ).toEqual(EXPECTED_SCRIPT);
  });

  it('旁白统一第二人称「你」：不再出现第三人称「周全」', () => {
    const narrations = CINING_OPENING_LINES.filter((line) => line.speaker === '旁白');
    expect(narrations.length).toBeGreaterThan(0);
    for (const line of narrations) {
      expect(line.text).not.toContain('周全');
    }
    expect(CINING_OPENING_LINES[24]?.text).toContain('你突然变回了原本的模样');
  });

  it('舞台指示（老麦形象 / 惊叹号气泡 / 转身 / 冷笑嘲讽）不混进台词正文', () => {
    for (const line of CINING_OPENING_LINES) {
      expect(line.text).not.toContain('冷笑');
      expect(line.text).not.toContain('惊叹号气泡');
      expect(line.text).not.toContain('（转身）');
      expect(line.text).not.toContain('此时周全为老麦形象');
    }
    // 周全的内心独白是台词内容（保留括号）；沉默统一用双省略号「…………」；受击呻吟统一双省略号。
    expect(CINING_OPENING_LINES[21]?.text.startsWith('（啥情况？')).toBe(true);
    expect(CINING_OPENING_LINES[21]?.text.endsWith('）')).toBe(true);
    expect(CINING_OPENING_LINES[16]?.text).toBe('（不成，我这变身坚持不了太久，一会儿就露馅了。）');
    expect(CINING_OPENING_LINES[14]?.text).toBe('…………');
    expect(Array.from(CINING_OPENING_LINES[25]?.text ?? '')).toEqual([
      '哎', '…', '…', '哟', '…', '…', '喂', '…', '…',
    ]);
  });

  it('分页/行首禁则：68 字（普通）与 44 字（大字）逐页合法，拼回原文不变', () => {
    for (const pageChars of [68, 44]) {
      for (const line of CINING_OPENING_LINES) {
        const pages = paginateText(line.text, pageChars);
        expect(pages.join('')).toBe(line.text);
        // 整句的第一个字不叫「换行」（「…………」整句以省略号开头是台词内容）；
        // 只有第二页起的新页首与页内换行后不能是标点。
        pages.forEach((page, pageIndex) => {
          if (pageIndex === 0) return;
          expect(isForbiddenLineStart(Array.from(page)[0]), `${pageChars}: ${page}`).toBe(false);
        });
      }
    }
  });

  it('场景与 HUD 不硬编码台词：唯一真值只在 src/story/；对话走公共 buildDialoguePanel', () => {
    const scene = read('src/scenes/ch01-cining-scene.ts');
    const hud = read('src/ui/explore-hud.ts');
    const stripComments = (source: string): string =>
      source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    const sceneCode = stripComments(scene);
    const hudCode = stripComments(hud);
    for (const literal of [
      '得赶紧找到老郑',
      '咱家正要去御膳房寻您',
      '哎……哟……喂……',
      '养心殿……先得出了这慈宁宫',
    ]) {
      expect(sceneCode).not.toContain(literal);
      expect(hudCode).not.toContain(literal);
    }
    expect(hud).toContain('buildDialoguePanel(');
    expect(hud).toContain('dialogueVisible: model.dialogueVisible');
  });
});

describe('275 慈宁宫开幕 · 节拍时间线（纯逻辑）', () => {
  it('六大节拍顺序：太监走过 → 拍背 → 惊叹号转身 → 冷笑 → 变回原样刺击 → 变太监', () => {
    expect(CINING_OPENING_CUE_SEQUENCE).toEqual([
      'eunuch-cross',
      'approach-pat',
      'eunuch-turn',
      'eunuch-sneer',
      'revert-stab',
      'transform-eunuch',
    ]);
    expect(CINING_OPENING_INDEXES).toEqual({
      eunuchCross: 1,
      approachPat: 3,
      eunuchTurn: 4,
      eunuchSneer: 20,
      revertStab: 24,
      transform: 26,
      finalLine: 27,
    });
    expect(openingCuesAt(1)).toEqual(['eunuch-cross']);
    expect(openingCuesAt(3)).toEqual(['approach-pat']);
    expect(openingCuesAt(4)).toEqual(['eunuch-turn']);
    expect(openingCuesAt(20)).toEqual(['eunuch-sneer']);
    expect(openingCuesAt(24)).toEqual(['revert-stab']);
    expect(openingCuesAt(26)).toEqual(['transform-eunuch']);
    expect(openingBeatAt(0)?.id).toBe('arrive');
    expect(openingBeatAt(CINING_OPENING_LINES.length)).toBeNull();
  });

  it('主角外观阶段：oldMai（0–23）→ zhou（24–25 变回原样刺击）→ eunuch（26–27 变太监/最后一句）→ 收尾恢复 zhou', () => {
    expect(openingActorAt(0)).toBe('oldMai');
    expect(openingActorAt(23)).toBe('oldMai');
    expect(openingActorAt(24)).toBe('zhou');
    expect(openingActorAt(25)).toBe('zhou');
    expect(openingActorAt(26)).toBe('eunuch');
    expect(openingActorAt(27)).toBe('eunuch');
    expect(openingActorAt(CINING_OPENING_LINES.length)).toBe('zhou');
    // 第一句字幕时主角必须是老麦形象（用户括号要求）。
    expect(CINING_OPENING_BEATS[0]?.actor).toBe('oldMai');
    expect(CINING_OPENING_BEATS[0]?.line.text).toContain('刚才那两个厨子说得明白');
  });

  it('太监 NPC 状态：offstage → walking → stopped → approached → turned → struck → gone', () => {
    expect(openingNpcAt(0)).toBe('offstage');
    expect(openingNpcAt(1)).toBe('walking');
    expect(openingNpcAt(2)).toBe('stopped');
    expect(openingNpcAt(3)).toBe('approached');
    expect(openingNpcAt(4)).toBe('turned');
    expect(openingNpcAt(20)).toBe('turned');
    expect(openingNpcAt(24)).toBe('struck');
    expect(openingNpcAt(26)).toBe('gone');
    expect(openingNpcAt(27)).toBe('gone');
    expect(openingNpcAt(CINING_OPENING_LINES.length)).toBe('gone');
  });

  it('走位数据在真实慈宁宫地图里可站（南夹道 [24,70] 附近）', () => {
    expect(CINING_ROOM.spawn.at).toEqual([24, 70]);
    const tiles = [
      CINING_OPENING_STAGE.eunuchFrom,
      CINING_OPENING_STAGE.eunuchStop,
      CINING_OPENING_STAGE.playerPatSpot,
      ...CINING_OPENING_STAGE.playerApproachPath,
    ];
    for (const [col, row] of tiles) {
      expect(isWalkableTile(CINING_ROOM, col, row), `${col},${row} 应可站`).toBe(true);
    }
    // 太监横穿方向（西→东）停在主角右前方；玩家拍背点紧贴太监左侧背后。
    expect(CINING_OPENING_STAGE.eunuchFrom[0]).toBeLessThan(CINING_OPENING_STAGE.eunuchStop[0]);
    expect(CINING_OPENING_STAGE.playerPatSpot[1]).toBe(CINING_OPENING_STAGE.eunuchStop[1]);
    expect(CINING_OPENING_STAGE.playerPatSpot[0]).toBe(CINING_OPENING_STAGE.eunuchStop[0] - 1);
    expect(CINING_OPENING_STAGE.eunuchWalkFacing).toBe('right');
    expect(CINING_OPENING_STAGE.eunuchTurnFacing).toBe('left');
  });
});

describe('275 慈宁宫开幕 · 立绘对位与资源', () => {
  it('全局「太监」仍收脸（御膳房口径不变）；本剧本太监与「周全（太监形态）」用太监半身像', () => {
    expect(portraitForSpeaker('太监')).toBeNull();
    expect(portraitForSpeaker('太监', 'cining-eunuch')).toEqual({
      key: 'img.char.portrait.eunuch',
      side: 'right',
    });
    expect(portraitForSpeaker('周全（太监形态）')).toEqual({
      key: 'img.char.portrait.eunuch',
      side: 'right',
    });
    expect(portraitForSpeaker('周全')).toEqual({ key: 'img.char.portrait.zhou', side: 'left' });
    // 所有太监台词带稳定 role；最后一句用身份名「周全（太监形态）」。
    const eunuchIndices = EXPECTED_SCRIPT.flatMap((row, index) =>
      row.speaker === '太监' ? [index] : [],
    );
    for (const index of eunuchIndices) {
      expect(CINING_OPENING_LINES[index]?.role, `line ${index}`).toBe('cining-eunuch');
      expect(CINING_OPENING_LINES[index]?.speaker).toBe('太监');
    }
    expect(CINING_OPENING_LINES[27]?.speaker).toBe('周全（太监形态）');
  });

  it('逐句走 reducePortraitForLine：旁白收脸，太监 → 太监脸，周全（太监形态）→ 太监脸而非周全面孔', () => {
    let current: { key: string } | null = null;
    const seen: Array<string | null> = [];
    for (const line of CINING_OPENING_LINES) {
      const step = reducePortraitForLine(line, current);
      if (step.action === 'show') current = { key: step.key };
      else if (step.action === 'hide') current = null;
      seen.push(current?.key ?? null);
    }
    expect(seen[0]).toBe('img.char.portrait.zhou'); // 周全开口
    expect(seen[1]).toBeNull(); // 旁白收脸
    expect(seen[2]).toBe('img.char.portrait.zhou');
    expect(seen[3]).toBeNull(); // 拍背旁白
    expect(seen[4]).toBe('img.char.portrait.eunuch'); // 太监开口
    expect(seen[5]).toBe('img.char.portrait.zhou');
    expect(seen[13]).toBeNull(); // 旁白
    expect(seen[14]).toBe('img.char.portrait.zhou');
    expect(seen[24]).toBeNull(); // 刺击旁白
    expect(seen[25]).toBe('img.char.portrait.eunuch');
    expect(seen[26]).toBeNull(); // 变身旁白
    expect(seen[27]).toBe('img.char.portrait.eunuch'); // 周全（太监形态）
  });

  it('资源：eunuch 立绘 key 进 ch01.portraits（新专属 720×900 RGBA 透明图），慈宁宫模块 requires 含该包', () => {
    const bundle = BUNDLES['ch01.portraits'];
    const asset = bundle.assets.find((item) => item.key === 'img.char.portrait.eunuch');
    expect(asset, '缺少 img.char.portrait.eunuch').toBeTruthy();
    expect(asset?.url).toBe('assets/img/character/ch01/portrait_eunuch.png');
    // 不再复用金殿侍卫图（金殿那张原图仍留在 palace 目录，由金殿场景使用）。
    expect(asset?.url).not.toContain('portrait_shiwei');
    const bytes = readFileSync(resolve(process.cwd(), 'public', asset!.url));
    expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(bytes.readUInt32BE(16)).toBe(720);
    expect(bytes.readUInt32BE(20)).toBe(900);
    expect(bytes[24]).toBe(8); // bit depth
    expect(bytes[25]).toBe(6); // RGBA

    // 透明底与留边（现场解码 PNG，不依赖 Pillow）：四角 alpha=0、内容高 800–890、左右各 ≥24px、
    // 头顶距上沿 ≤2px；边缘低透明像素不出现绿幕残留。
    const decoded = decodePng(bytes);
    const corner = (x: number, y: number) => decoded.rgba[(y * decoded.width + x) * 4 + 3] ?? 0;
    expect([corner(0, 0), corner(719, 0), corner(0, 899), corner(719, 899)]).toEqual([0, 0, 0, 0]);
    let left = decoded.width;
    let top = decoded.height;
    let right = -1;
    let bottom = -1;
    let edgeGreen = 0;
    for (let y = 0; y < decoded.height; y += 1) {
      for (let x = 0; x < decoded.width; x += 1) {
        const offset = (y * decoded.width + x) * 4;
        const alpha = decoded.rgba[offset + 3] ?? 0;
        if (alpha < 8) continue;
        if (x < left) left = x;
        if (y < top) top = y;
        if (x > right) right = x;
        if (y > bottom) bottom = y;
        if (alpha <= 64) {
          const r = decoded.rgba[offset] ?? 0;
          const g = decoded.rgba[offset + 1] ?? 0;
          const b = decoded.rgba[offset + 2] ?? 0;
          if (g > r + 40 && g > b + 40) edgeGreen += 1;
        }
      }
    }
    expect(left, '左侧透明留边不足 24px').toBeGreaterThanOrEqual(24);
    expect(decoded.width - (right + 1), '右侧透明留边不足 24px').toBeGreaterThanOrEqual(24);
    expect(top, '头顶应贴画布上沿或只留极小透明').toBeLessThanOrEqual(2);
    expect(bottom + 1 - top, '内容高度应在 800–890').toBeGreaterThanOrEqual(800);
    expect(bottom + 1 - top, '内容高度应在 800–890').toBeLessThanOrEqual(890);
    expect(edgeGreen, '边缘不应有绿色抠像残留').toBe(0);

    expect(MODULES.ch01Cining.requires).toContain('ch01.portraits');
    const loaded = new Set(collectAssets(MODULES.ch01Cining.requires).map((item) => item.key));
    expect(loaded.has('img.char.portrait.eunuch')).toBe(true);
    expect(loaded.has('img.char.portrait.zhou')).toBe(true);
    // 老麦 / 太监的八方向站走素材走 ch01.kitchen（慈宁宫模块已 requires）。
    expect(loaded.has(KITCHEN_CAST.oldMai.still.down)).toBe(true);
    expect(loaded.has(KITCHEN_CAST.oldMai.walk.down)).toBe(true);
    expect(loaded.has(KITCHEN_CAST.eunuch.still.down)).toBe(true);
    expect(loaded.has(KITCHEN_CAST.eunuch.walk.down)).toBe(true);
  });

  it('舞台目录：scene.ch01.cining 声明 phase=opening（可反复看），requires 带 ch01.portraits', () => {
    const stage = STAGE_CATALOG.find((item) => item.id === 'scene.ch01.cining');
    expect(stage?.kind).toBe('scene');
    expect(stage?.requires).toContain('ch01.portraits');
    const phase = stage?.options?.find((option) => option.name === 'phase');
    expect(phase?.example).toBe('opening');
    expect(phase?.description).toContain('opening');
  });

  it('替身演员 CiningDisguiseBody 支持 oldMai / eunuch / guard，有转身/受击/拍背表现', () => {
    const body = read('src/actors/cining-disguise.ts');
    expect(body).toContain("kind: CiningEnemyKind | 'oldMai'");
    expect(body).toContain('KITCHEN_CAST.oldMai');
    expect(body).toContain('KITCHEN_CAST.eunuch');
    expect(body).toContain('KITCHEN_CAST.guard');
    expect(body).toContain('setFacing(dir: CastDir)');
    expect(body).toContain('playHit(reduced = false)');
    expect(body).toContain('playBump(dx: number, dy: number, ms: number, reduced = false)');
    expect(body).toContain('flash(color: number, ms: number)');
    // 替身跟脚 update 仍走 SpritePose 幂等缓存（不直接 setTexture）。
    expect(body).not.toContain('.setTexture(');
  });
});

describe('275 慈宁宫开幕 · 进入 / 重播 / 旧档 / 预览口径', () => {
  it('正式首次进入（openingSeen=false）才播；已看过不重播；读档/战斗返场不播', () => {
    const base = { preview: false, previewPhase: 'explore' as const, restored: false, battleReturn: false };
    expect(decideCiningOpeningEntry({ ...base, openingSeen: false })).toBe('play');
    expect(decideCiningOpeningEntry({ ...base, openingSeen: true })).toBe('skip');
    expect(decideCiningOpeningEntry({ ...base, restored: true, openingSeen: true })).toBe('skip');
    expect(decideCiningOpeningEntry({ ...base, restored: true, openingSeen: false })).toBe('skip-mark-seen');
    expect(decideCiningOpeningEntry({ ...base, battleReturn: true, openingSeen: true })).toBe('skip');
    expect(decideCiningOpeningEntry({ ...base, battleReturn: true, openingSeen: false })).toBe('skip-mark-seen');
    // 从御膳房回程/标题继续拿的是同一份快照：openingSeen=true → skip。
    expect(decideCiningOpeningEntry({ ...base, openingSeen: true })).toBe('skip');
  });

  it('预览：默认 explore 不播；phase=opening 才播（可反复看）；未知 phase 回落 explore', () => {
    expect(normalizeCiningPreviewPhase(undefined)).toBe('explore');
    expect(normalizeCiningPreviewPhase('explore')).toBe('explore');
    expect(normalizeCiningPreviewPhase('opening')).toBe('opening');
    expect(normalizeCiningPreviewPhase('bogus')).toBe('explore');
    const base = { preview: true, restored: false, battleReturn: false, openingSeen: false };
    expect(decideCiningOpeningEntry({ ...base, previewPhase: 'explore' })).toBe('skip');
    expect(decideCiningOpeningEntry({ ...base, previewPhase: 'opening' })).toBe('play');
    // 预览即使快照 openingSeen=true（例如同场景重开）仍可反复看。
    expect(decideCiningOpeningEntry({ ...base, previewPhase: 'opening', openingSeen: true })).toBe('play');
  });

  it('CiningState 新档 openingSeen=false；快照往返保留；旧档探索>0 等进度视为已看', () => {
    expect(newCiningState().openingSeen).toBe(false);
    expect(newCiningSnapshot().openingSeen).toBe(false);
    // 显式字段以布尔为准。
    expect(sanitizeCiningSnapshot({ openingSeen: true }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ openingSeen: false }).openingSeen).toBe(false);
    // 旧档（没有 openingSeen）：
    expect(sanitizeCiningSnapshot({}).openingSeen).toBe(false);
    expect(sanitizeCiningSnapshot({ explored: ['24,70'] }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ chests: ['ch01.cining.01'] }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ cleared: ['flower'] }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ westDoor: true }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ completed: true }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ hasKey: true }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ keyDrop: { x: 2880, y: 4224 } }).openingSeen).toBe(true);
    // 脏值当作缺省，按旧档进度推断。
    expect(sanitizeCiningSnapshot({ openingSeen: 'yes', explored: ['1,2'] }).openingSeen).toBe(true);
    expect(sanitizeCiningSnapshot({ openingSeen: 1 }).openingSeen).toBe(false);
    // 往返。
    const state = newCiningState();
    state.openingSeen = true;
    expect(readCiningState(writeCiningState(starterRun(), state)).openingSeen).toBe(true);
    const roundTrip = readCiningState({
      ...starterRun(),
      maps: { cining: { ...newCiningSnapshot(), openingSeen: true } },
    });
    expect(roundTrip.openingSeen).toBe(true);
  });

  it('正式模式置已看会写进周目/存档；预览模式只写内存样本、绝不碰 localStorage', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const formal = new FieldBag(false);
    const formalState = formal.cining();
    expect(formalState.openingSeen).toBe(false);
    formalState.openingSeen = true;
    expect(formal.saveCining(formalState)).toBe(true);
    expect(storage.map.size).toBeGreaterThan(0);
    expect(new FieldBag(false).cining().openingSeen).toBe(true);

    const previewStorage = memoryLocal();
    vi.stubGlobal('localStorage', previewStorage);
    const preview = new FieldBag(true, 3);
    const sample = preview.cining();
    expect(sample.openingSeen).toBe(false);
    sample.openingSeen = true;
    expect(preview.saveCining(sample)).toBe(true);
    expect(previewStorage.map.size).toBe(0);
    // 第二次预览启动仍是全新内存样本（可反复看开幕）。
    expect(new FieldBag(true, 3).cining().openingSeen).toBe(false);
  });
});

describe('275 慈宁宫开幕 · 场景/跳过/清理护栏（源码级）', () => {
  const sceneOnly = read('src/scenes/ch01-cining-scene.ts');
  const base = read('src/explore/explore-scene.ts');
  // 公共对话/生命周期 plumbing 已迁入 ExploreScene；护栏跨两份源码断言。
  const scene = `${sceneOnly}\n${base}`;

  function block(start: string, end: string): string {
    const from = scene.indexOf(start);
    expect(from, `找不到：${start}`).toBeGreaterThanOrEqual(0);
    const to = scene.indexOf(end, from + start.length);
    expect(to, `找不到：${end}`).toBeGreaterThan(from);
    return scene.slice(from, to);
  }

  it('场景接入同一套对话面板/立绘/跳过/历史/自动：DialoguePlayer + DialoguePortrait + alignForLine', () => {
    expect(scene).toContain('new DialoguePlayer(');
    expect(scene).toContain('new DialoguePortrait(');
    expect(scene).toContain('alignForLine(event.line)');
    expect(scene).toContain('buildCiningHud({');
    expect(scene).toContain("story.request(this.mvvm, () => this.skipOpening(), () => this.scheduleAutoAdvance())");
    expect(scene).toContain('this.reading.bind()');
    expect(scene).toContain('this.portrait?.destroy()');
    expect(scene).not.toMatch(/event\.line\.speaker\s*===\s*'/);
  });

  it('进入判定走纯函数 decideCiningOpeningEntry；首句用 openingActorAt(0) 生成老麦替身', () => {
    expect(scene).toContain('decideCiningOpeningEntry({');
    expect(base).toContain('this.normalizePreviewPhase(stageParam(context, \'phase\'))');
    expect(sceneOnly).toContain('return normalizeCiningPreviewPhase(raw);');
    const start = block('  private startOpening(): void {', '  /** 单句开始时按纯逻辑时间线');
    expect(start).toContain('this.spawnOpeningActor(openingActorAt(0));');
    expect(start).toContain('this.startDialogue(CINING_OPENING_LINES, () => this.finishOpening(\'complete\'), true);');
    expect(start).toContain('new ExploreAttackController(this, {');
    // 节拍只按 openingCuesAt(index) 分发，不在场景里数台词。
    const beat = block('  private onOpeningBeatLine(index: number): void {', '  private runOpeningCue(');
    expect(beat).toContain('for (const cue of openingCuesAt(index)) this.runOpeningCue(cue);');
  });

  it('跳过与自然播完同一个收尾：finishOpening 幂等 + 清替身/气泡/延时器/立绘 + 恢复本体 + 置已看', () => {
    const finish = block('  protected override finishOpening(reason:', '  /** 销毁全部过场对象与延时器');
    expect(finish).toContain('if (!this.openingActive) return;');
    expect(finish).toContain('if (!this.lifecycle.isLive(this.openingRunId)) return;');
    expect(finish).toContain('this.disposeOpeningObjects();');
    expect(finish).toContain('this.openingActor = \'zhou\';');
    expect(finish).toContain('this.state.openingSeen = true;');
    expect(finish).toContain('this.commitStateNow();');
    expect(finish).toContain('this.enemies?.resumeAfterReturn(REENTRY_GRACE_MS);');
    // 邮件 277 第 2 条：开幕收尾（自然播完 / 跳过同一入口）赐予 10 秒玩法层太监善变。
    expect(finish).toContain('this.enemies?.beginStoryEunuchDisguise();');
    const skip = block('  protected skipOpening(): void {', '  protected cancelAutoAdvance(): void {');
    // 2026-12-25：skipOpening 同一个入口也处理后续解谜引导对话（非开幕 → finishDialogue）；
    // 开幕分支仍必须走 finishOpening('skip')，与自然播完同一个收尾。
    expect(skip).toContain('if (!this.openingActive) {');
    expect(skip).toContain('this.finishDialogue();');
    expect(skip).toContain('this.finishOpening(\'skip\');');
    const dispose = block('  protected override disposeOpeningObjects(): void {', '  // ------------------------------------------------------------------ 对话面板');
    for (const needle of [
      'this.openingStabTimer?.remove(false);',
      'this.openingAttackFx?.cancel();',
      'this.openingAttackFx?.destroy();',
      'this.openingBody?.destroy();',
      'this.openingEunuch?.destroy();',
      'this.openingBubble?.destroy();',
      'this.portrait?.hide();',
      'this.player?.display?.setVisible(true);',
      'this.player?.sync();',
    ]) {
      expect(dispose, `dispose 缺：${needle}`).toContain(needle);
    }
    // 串帧复位只由公共 ExploreAttackController 完成（不在场景里直呼 setStrikeOverride）。
    expect(scene).not.toContain('.setStrikeOverride(');
  });

  it('SHUTDOWN 销毁全部过场对象并关闭生命周期闩；迟到的 stab 回调先验 isLive(runId)', () => {
    const shutdown = block('  private onShutdown(): void {', '  // ------------------------------------------------------------------ DEV / 预览验收');
    expect(shutdown).toContain('this.lifecycle.close();');
    expect(shutdown).toContain('this.disposeOpeningObjects();');
    expect(shutdown).toContain('this.portrait?.destroy();');
    expect(shutdown).toContain('this.story.reset();');
    const stab = block('  private beginOpeningRevertStab(): void {', '  private beginOpeningTransform(): void {');
    expect(stab).toContain('if (!this.lifecycle.isLive(runId) || !this.openingActive || !this.openingStabStarted) return;');
    // update() 先于 hardPaused 早退推进开幕；演完自动回到自由探索。
    const update = block('  override update(_time: number, delta: number): void {', '  // ------------------------------------------------------------------ 上下文回调');
    expect(update).toContain('if (this.openingActive) {');
    expect(update.indexOf('if (this.openingActive) {')).toBeLessThan(update.indexOf('if (this.hardPaused()) {'));
  });

  it('存档口径：开幕演出中 cutscene 挡住手动存档；openingSeen 只经 finishOpening 置真', () => {
    const avail = block('  private saveAvailability(): SaveAvailability {', '  protected openMenu(): void {');
    expect(avail).toContain('cutscene: this.openingActive');
    expect(avail).toContain("phase: 'explore'");
    expect(avail).toContain('dialogue: this.dialogue !== null');
    const hard = block('  protected hardPaused(): boolean {', '  // ------------------------------------------------------------------ 移动 / 视野');
    expect(hard).toContain('this.openingActive');
    // openingSeen 只在两处置真：① create 里读档/返场旧档未记时 skip-mark-seen；② finishOpening 收尾。
    const writes = [...scene.matchAll(/openingSeen\s*=\s*true/g)].length;
    expect(writes).toBe(2);
    const sceneOutsideFinish = scene.replace(
      block('  protected override finishOpening(reason:', '  /** 销毁全部过场对象与延时器'),
      '',
    );
    expect(sceneOutsideFinish).toContain('if (openingEntry === \'skip-mark-seen\' && !this.state.openingSeen) {');
    const outsideWrites = [...sceneOutsideFinish.matchAll(/openingSeen\s*=\s*true/g)].length;
    expect(outsideWrites).toBe(1);
  });

  it('执行节拍的真实表现接线：走过/拍背/惊叹号转身/冷笑/刺击/变太监/受击/reduced 降级', () => {
    const opening = block('  private startOpening(): void {', '  // ------------------------------------------------------------------ 对话面板');
    for (const needle of [
      "case 'eunuch-cross':",
      "case 'approach-pat':",
      "case 'eunuch-turn':",
      "case 'eunuch-sneer':",
      "case 'revert-stab':",
      "case 'transform-eunuch':",
      'this.showOpeningBubble(\'surprised\'',
      'this.showOpeningBubble(\'annoyed\'',
      'this.openingBody?.playBump(',
      'this.openingEunuch?.playHit(this.reduced);',
      "this.spawnOpeningActor('zhou');",
      "this.spawnOpeningActor('eunuch');",
      'this.cameras.main.flash(160, 235, 250, 255)',
      'if (!this.reduced) this.cameras.main.flash',
      "CH01_KITCHEN_ASSET_KEYS.audio.stepB",
      'this.lifecycle.isLive(runId)',
    ]) {
      expect(opening, `开幕实现缺：${needle}`).toContain(needle);
    }
    // 不改相机缩放（只走既有相机跟随）也不写魔法 depth：setZoom 只在既有 createPlayer 出现一次，开幕段没有。
    expect(opening).not.toContain('setZoom');
    expect(opening).not.toContain('setDepth(');
    expect([...scene.matchAll(/cameras\.main\.setZoom/g)].length).toBe(1);
    expect(scene).not.toContain('setDepth(999');
  });
});

describe('275-A 御膳房补台词：楚公公让他们传膳到养心殿', () => {
  it('takedown-talk 原有 4 句逐字未动，只在末尾追加老肯/老麦两句点明楚公公与养心殿', () => {
    const lines = KITCHEN_NODES['takedown-talk'].lines;
    expect(lines).toHaveLength(6);
    expect(lines[0]?.text).toBe('等他走近，视线里只有被翻乱的干草堆——草下空荡荡，「老肯」站在堆边，表情有些呆滞。');
    expect(lines[1]).toMatchObject({ speaker: '老麦', text: '老肯，找啥呢？' });
    expect(lines[2]).toMatchObject({ speaker: '老肯', text: '没……没啥……' });
    expect(lines[3]).toMatchObject({
      speaker: '老麦',
      text: '唉呀，你就是疑心病太重。楚公公催得急，咱赶紧传膳去，走吧。',
    });
    expect(lines[4]?.speaker).toBe('老肯');
    expect(lines[5]?.speaker).toBe('老麦');
    const added = `${lines[4]?.text ?? ''}\n${lines[5]?.text ?? ''}`;
    expect(added).toContain('楚公公');
    expect(added).toContain('养心殿');
    expect(added).toContain('传');
    expect(added).toContain('皇上');
  });

  it('既有断言的索引/数量/关键台词不受影响（pair-enter 首尾、端菜催促、FLIGHT_KILL_TRANSFORM_INDEX）', () => {
    const pairEnter = KITCHEN_NODES['pair-enter'].lines;
    expect(pairEnter[0]?.text).toContain('屏风');
    expect(pairEnter[pairEnter.length - 1]?.text).toBe('你贴着屏风等脚步声往南去了，才从后头缀上去。');
    expect(pairEnter.some((line) => line.text.includes('屏风另一侧'))).toBe(true);
    expect(FLIGHT_KILL_TRANSFORM_INDEX).toBe(3);
    expect(FLIGHT_KILL_LINES[FLIGHT_KILL_TRANSFORM_INDEX]?.text).toContain('全身开始变化');
    expect(FLIGHT_KILL_LINES[FLIGHT_KILL_TRANSFORM_INDEX + 1]?.speaker).toBe('老麦');
    expect(FETCH_FOOD_LINES.map((line) => line.text).join('')).toContain('端上你的鸡');
    expect(FOLLOW_START_LINES.map((line) => line.text).join('')).not.toContain('端上你的鸡');
  });

  it('新增台词与慈宁宫开幕第一句呼应（“刚才那两个厨子说得明白——楚公公让他们把膳送到养心殿”）', () => {
    const added = KITCHEN_NODES['takedown-talk'].lines.slice(4).map((line) => line.text).join('');
    expect(added).toContain('传');
    expect(added).toContain('养心殿');
    expect(CINING_OPENING_LINES[0]?.text).toContain('刚才那两个厨子说得明白');
    expect(CINING_OPENING_LINES[0]?.text).toContain('楚公公');
  });

  it('新增台词本身守行首禁则与单页长度（≤68 字）', () => {
    const added: DialogueLine[] = KITCHEN_NODES['takedown-talk'].lines.slice(4);
    for (const line of added) {
      expect(Array.from(line.text).length).toBeLessThanOrEqual(68);
      for (const page of paginateText(line.text, 68)) {
        expect(isForbiddenLineStart(Array.from(page)[0])).toBe(false);
      }
    }
  });
});

// ------------------------------------------------------------------ PNG 解码

interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly rgba: Buffer;
  readonly bitDepth: number;
  readonly colorType: number;
}

/** 只解 8bit RGBA、非隔行的 PNG（新太监立绘为这个格式；与 palace-five-items.test.ts 同口径）。 */
function decodePng(buffer: Buffer): DecodedPng {
  if (buffer.toString('ascii', 1, 4) !== 'PNG') throw new Error('不是 PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`只支持 8bit RGBA 非隔行 PNG（拿到 bitDepth=${bitDepth} colorType=${colorType}）`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const source = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const line = rgba.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bpp ? (line[x - bpp] ?? 0) : 0;
      const up = prev[x] ?? 0;
      const upLeft = x >= bpp ? (prev[x - bpp] ?? 0) : 0;
      let value = source[x] ?? 0;
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = (value + predictor) & 0xff;
      } else if (filter !== 0) {
        throw new Error(`未知 PNG 行过滤 ${filter}`);
      }
      line[x] = value;
    }
    prev = line;
  }
  return { width, height, rgba, bitDepth, colorType };
}

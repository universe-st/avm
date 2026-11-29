import type { RoomDef } from '../types';
import { CH01_DORM_ROOM } from './ch01-dorm';

/**
 * **固定镜头房间**：没有相机跟随、也没有滚动，整张地图必须一次落在设计框里。
 *
 * 这类房间会反过来约束设计框的**内容下限**——`src/app/viewport.ts` 用它算
 * `MIN_DESIGN_HEIGHT`（房间底边 + 舞台框角标余量），`test/viewport-content-fit.test.ts`
 * 会守住「每张固定镜头房间都装得下」。
 *
 * 2026-11-29 的「网页端地图显示不全」就是这么来的：寝室房间图换成 33×54 后高 1178
 * 设计 px，而纯按窗口比例算出来的设计高度下限是 1100 —— 横屏/平板窗口下南墙和门被切掉。
 *
 * 相机跟随的房间（御膳房 32×64）**不在此列**：它本来就比设计框大，靠滚屏看。
 * 新增固定镜头房间时必须加进这里，否则它会在横屏窗口里被切。
 */
export const FIXED_CAMERA_ROOMS: readonly RoomDef[] = [CH01_DORM_ROOM];
import type { FootBox } from './types';

/**
 * 玩家脚盒（设计 px）。
 *
 * 只覆盖**双脚落地那一小块**，不覆盖整个立绘：俯视 2.5D 里上半身本来就该挡住床沿/墙，
 * 但拿整个立绘宽度去判碰撞会让角色卡在窄过道里。
 *
 * - 宽 56：能穿过 3 格宽的缝（tileSize≈21.8 → 65px）；旧的 88 宽在这条缝里几乎站不进去。
 * - 高 18：鞋帮高度。
 * - `padding: 8`：**视觉间余**。没有它时脚底探针正好压在障碍格边界上，
 *   角色能贴着床沿站，实机上看着就是「脚踩在床框上」。外扩 8px 让脚与床/墙之间留出一条看得见的缝（4px 在手机上只有 2 个 CSS 像素，看着仍像踩上去）。
 */
export const PLAYER_FOOT: FootBox = { width: 56, height: 18, padding: 8 };

/**
 * 御膳房（`tileSize: 64`）的脚盒。
 *
 * 寝室那套按 21.8px 格子调的 56+2*8=**72px** 在这里比一格（64px）还宽：
 * 屏风躲藏点 (18,6) 西边紧贴挡路柱 (17,5)-(17,6)，玩家被瞬移进去后
 * 任一方向的目标点都仍然压着柱子，`canStandAt` 全 false —— 直接软锁。
 * 收成 44+2*4=**52px** < 64px，既能挤进一格宽的缝，也不至于穿墙。
 * 2026-10-31 地图放大到 `tileSize 96` 后整组按 1.5 同步放大（66+2*6=78px，仍是 0.81 格）。
 */
export const KITCHEN_PLAYER_FOOT: FootBox = { width: 66, height: 24, padding: 6 };

/**
 * 探索地图上敌人的统一脚盒（设计 px）。
 *
 * 慈宁宫敌人与主角同处 96px 格、同一套 2.5D 比例（`CiningEnemyActor` 脚底锚点与主角一致，
 * 接触阴影同为 96×28），因此采用与 `KITCHEN_PLAYER_FOOT` 相同的 66×24 + padding 6：
 * - 宽 66 + 2×6 = 78px < 一格 96px，桥面两栏间 153px 可过；
 * - 上探 24+6=30px、下探 6px，半桥安全带与主角同为脚底 y∈[4131,4248]（世界坐标）。
 *
 * 仅用于 `RoomDef.footBlockers` 的脚盒禁区判定（如半桥两侧石栏），不改变敌人原有的
 * tile 级寻路/追击/视锥/警戒规则。
 */
export const ENEMY_FOOT: FootBox = { width: 66, height: 24, padding: 6 };

/** 慈宁宫敌人的显式脚盒名（与 `ENEMY_FOOT` 同一对象、同一份尺寸真值）。 */
export const CINING_ENEMY_FOOT: FootBox = ENEMY_FOOT;

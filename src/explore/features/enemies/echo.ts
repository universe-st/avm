/**
 * 重映影子能力开关（慈宁宫西花院漏窗：复现掌花太监最后几步，不产生新敌人/经验/掉落）。
 *
 * 可用性判定 `ciningEchoAvailability`、走位 `CiningEchoWalker`、计时常量全部复用
 * `cining-enemy-rules.ts` / `cining-enemy-echo.ts`；这里只声明能力开启。
 */
export interface EchoConfig {
  readonly enabled: true;
}

export const CINING_ECHO: EchoConfig = { enabled: true };

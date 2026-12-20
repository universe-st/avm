/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
/** 构建期版本开关：true = 金手指版（测试入口 + 设置属性修改），false = 发布版（两者都不进产物）。 */
declare const __AVM_GOLDENFINGER__: boolean;
/** 当前产物版本名，仅供显示/排查。 */
declare const __AVM_EDITION__: 'goldenfinger' | 'release';

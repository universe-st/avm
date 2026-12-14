/** 在 Phaser 已安装触摸监听后调用。配合 canvas 的 touch-action: none 防滚动和合成鼠标点击。 */
export function preventCanvasGestures(canvas: EventTarget): () => void {
  const types = ['touchstart', 'touchmove', 'touchend'];
  const prevent = (event: Event) => {
    if (event.cancelable) event.preventDefault();
  };
  for (const type of types) canvas.addEventListener(type, prevent, { passive: false });
  return () => {
    for (const type of types) canvas.removeEventListener(type, prevent);
  };
}

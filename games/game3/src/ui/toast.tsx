/**
 * toast（Task 16 Step 4）。
 *
 * store 里 `toast: string | null` 是**一条**消息（不是队列）：死局自救在 `tick` 的 `shuffling`
 * 分支里写「棋盘重排」，收尾时写「棋盘重置」，后面的关卡流程（Task 19）也走 `setToast` 这一个口子。
 * 本组件的职责就一件：非空时显示，2.4s 后替 store 归零。
 *
 * `pointer-events` 保持 `none`（CSS `.toast`）：它没有可点的东西，却盖在画面正中上方，
 * 吃指针就会咬掉一块「拖空白转镜头」。
 */
import { useEffect } from "react";
import { useGame } from "../state/store";

/** 停留时长（brief Step 4）。 */
export const TOAST_MS = 2400;

export function Toast() {
  const toast = useGame((s) => s.toast);
  const setToast = useGame((s) => s.setToast);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    // 清理函数是这条 effect 的全部要点：消息换了新内容时旧计时器必须作废，
    // 否则「棋盘重排」留下的那一枪会在 2.4s 后把刚出现的「棋盘重置」打掉；卸载后没清理则是写已卸载组件。
    return () => window.clearTimeout(timer);
  }, [toast, setToast]);

  if (toast === null) return null;
  // role="status" 自带 aria-live=polite：读屏会在句中停顿处念出来，不需要抢当前朗读
  return (
    <p className="toast" role="status">
      {toast}
    </p>
  );
}

export function parseTaskIdFromPath(pathname: string): number | null {
  const match = /^\/tasks\/([0-9]+)$/.exec(pathname);
  return match ? Number(match[1]) : null;
}

export function syncUrlToTask(taskId: number | null): void {
  if (parseTaskIdFromPath(location.pathname) === taskId) return;
  history.pushState(null, '', taskId === null ? '/' : '/tasks/' + taskId);
}

export function clearUrlIfPointsTo(taskId: number): boolean {
  if (parseTaskIdFromPath(location.pathname) !== taskId) return false;
  history.replaceState(null, '', '/');
  return true;
}

export function initTaskUrl(handlers: {
  openTaskDetail: (taskId: string) => Promise<void>;
  closeDetailPanel: () => void;
}): void {
  const initialTaskId = parseTaskIdFromPath(location.pathname);
  if (initialTaskId !== null) void handlers.openTaskDetail(String(initialTaskId));

  window.addEventListener('popstate', () => {
    const taskId = parseTaskIdFromPath(location.pathname);
    if (taskId === null) handlers.closeDetailPanel();
    else void handlers.openTaskDetail(String(taskId));
  });
}

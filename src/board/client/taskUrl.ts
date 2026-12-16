export function parseTaskIdFromPath(pathname: string): number | null {
  const match = /^\/tasks\/([0-9]+)$/.exec(pathname);
  return match ? Number(match[1]) : null;
}

export function syncUrlToTask(taskId: number | null): void {
  if (parseTaskIdFromPath(location.pathname) === taskId) return;
  history.pushState(null, '', taskId === null ? '/' : '/tasks/' + taskId);
}

export function clearUrlIfPointsTo(taskId: number): void {
  if (parseTaskIdFromPath(location.pathname) === taskId) {
    history.replaceState(null, '', '/');
  }
}

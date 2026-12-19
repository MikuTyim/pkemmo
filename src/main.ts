import './style.css';
import { App } from './app.ts';
import { BACKUP_KEY, SAVE_KEY, TELEMETRY_KEY, V1_SAVE_KEY } from './core/constants.ts';
import { ERROR } from './core/strings.ts';
import { DataValidationError, loadGameData } from './data/index.ts';
import { downloadText } from './ui/download.ts';
import { mountErrorScreen } from './ui/errorScreen.ts';

const root = document.getElementById('app') ?? document.body;

function storedSaveText(): string {
  try {
    return (
      window.localStorage.getItem(SAVE_KEY) ??
      window.localStorage.getItem(V1_SAVE_KEY) ??
      ''
    );
  } catch {
    return '';
  }
}

function clearStoredSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
    window.localStorage.removeItem(V1_SAVE_KEY);
    window.localStorage.removeItem(BACKUP_KEY);
    window.localStorage.removeItem(TELEMETRY_KEY);
  } catch {
    // 存储不可用时保持原样
  }
}

let fatalShown = false;

function restartActions(): Array<{ label: string; kind?: 'primary' | 'danger' | 'ghost'; onClick: () => void }> {
  return [
    {
      label: ERROR.retry,
      kind: 'primary',
      onClick: () => window.location.reload(),
    },
    {
      label: ERROR.exportRaw,
      kind: 'ghost',
      onClick: () => {
        const raw = storedSaveText();
        if (raw) downloadText('qishou-save-recovery.json', raw);
      },
    },
    {
      label: ERROR.restart,
      kind: 'danger',
      onClick: () => {
        mountErrorScreen(root, {
          message: ERROR.restartWarn,
          actions: [
            { label: ERROR.cancel, kind: 'ghost', onClick: () => window.location.reload() },
            {
              label: ERROR.restartConfirm,
              kind: 'danger',
              onClick: () => {
                clearStoredSave();
                window.location.reload();
              },
            },
          ],
        });
      },
    },
  ];
}

function showFatal(error: unknown, message = ERROR.generic, detail?: string): void {
  if (fatalShown) return;
  fatalShown = true;
  const text =
    detail ??
    (error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? ''));
  mountErrorScreen(root, {
    message,
    detail: text,
    actions: restartActions(),
  });
}

window.addEventListener('error', (event) => {
  showFatal(event.error ?? event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  showFatal(event.reason);
});

function boot(): void {
  const frame = document.getElementById('frame');
  const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
  const ui = document.getElementById('ui');
  if (!frame || !canvas || !ui) {
    showFatal(new Error('页面结构缺失'), ERROR.generic, '找不到 #frame / #stage / #ui');
    return;
  }

  let data;
  try {
    data = loadGameData().data;
  } catch (error) {
    const detail =
      error instanceof DataValidationError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    showFatal(error, ERROR.dataBroken, detail);
    return;
  }

  try {
    new App(canvas, ui, frame, data);
  } catch (error) {
    showFatal(error);
  }
}

boot();

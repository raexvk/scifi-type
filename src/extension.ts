import * as vscode from 'vscode';
import { readConfig } from './config';
import { Detector } from './detector';
import { Animator } from './animator';
import { SciFiTypeConfig } from './types';

let config: SciFiTypeConfig;
let detector: Detector;
let animator: Animator;
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  config = readConfig();
  detector = new Detector();
  animator = new Animator(detector, config);

  // Status bar indicator
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'scifiType.toggle';
  updateStatusBar();
  statusBarItem.show();

  // Toggle command
  const toggleCmd = vscode.commands.registerCommand('scifiType.toggle', () => {
    const cfg = vscode.workspace.getConfiguration('scifiType');
    const current = cfg.get<boolean>('enabled', true);
    cfg.update('enabled', !current, vscode.ConfigurationTarget.Global);
  });

  // Listen for text document changes
  const changeListener = vscode.workspace.onDidChangeTextDocument(async (event) => {
    if (!config.enabled) {
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== event.document) {
      return;
    }

    const insertions = detector.detect(event, config);
    if (insertions.length > 0) {
      await animator.handleInsertions(editor, insertions);
    }
  });

  // Force-resolve before save
  const saveListener = vscode.workspace.onWillSaveTextDocument((event) => {
    event.waitUntil(
      animator.forceResolveAll().then(() => [])
    );
  });

  // Listen for config changes
  const configListener = vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration('scifiType')) {
      config = readConfig();
      animator.updateConfig(config);
      updateStatusBar();
    }
  });

  context.subscriptions.push(
    toggleCmd,
    changeListener,
    saveListener,
    configListener,
    statusBarItem,
    { dispose: () => animator.dispose() }
  );
}

function updateStatusBar(): void {
  if (config.enabled) {
    statusBarItem.text = '$(zap) Sci-Fi Type';
    statusBarItem.tooltip = 'Sci-Fi Type: Enabled (click to toggle)';
  } else {
    statusBarItem.text = '$(circle-slash) Sci-Fi Type';
    statusBarItem.tooltip = 'Sci-Fi Type: Disabled (click to toggle)';
  }
}

export function deactivate() {
  animator?.dispose();
}

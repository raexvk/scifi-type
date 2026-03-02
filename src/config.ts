import * as vscode from 'vscode';
import { SciFiTypeConfig } from './types';

export function readConfig(): SciFiTypeConfig {
  const cfg = vscode.workspace.getConfiguration('scifiType');
  return {
    enabled: cfg.get<boolean>('enabled', true),
    scrambleDuration: cfg.get<number>('scrambleDuration', 600),
    frameInterval: cfg.get<number>('frameInterval', 35),
    staggerDelay: cfg.get<number>('staggerDelay', 15),
    scrambleColor: cfg.get<string>('scrambleColor', '#00ff00'),
    minInsertionLength: cfg.get<number>('minInsertionLength', 2),
    maxAnimatedChars: cfg.get<number>('maxAnimatedChars', 500),
  };
}

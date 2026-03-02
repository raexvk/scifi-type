import * as vscode from 'vscode';

export interface AnimatingChar {
  /** Position in the document */
  position: vscode.Position;
  /** The real character that should ultimately appear */
  realChar: string;
  /** Timestamp when this char should lock in */
  lockTime: number;
  /** Whether this char has been locked in */
  locked: boolean;
}

export interface AnimationBatch {
  /** Unique ID for this batch */
  id: number;
  /** The document URI this batch belongs to */
  documentUri: string;
  /** Characters being animated */
  chars: AnimatingChar[];
  /** When the batch animation started */
  startTime: number;
  /** Whether the batch is fully resolved */
  resolved: boolean;
  /** The editor version when we started (to detect external changes) */
  startVersion: number;
  /** Whether the first edit (with undoStopBefore) has been made */
  firstEditDone: boolean;
}

export interface SciFiTypeConfig {
  enabled: boolean;
  scrambleDuration: number;
  frameInterval: number;
  staggerDelay: number;
  scrambleColor: string;
  minInsertionLength: number;
  maxAnimatedChars: number;
}

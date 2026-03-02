import * as vscode from 'vscode';
import { SciFiTypeConfig } from './types';

export interface DetectedInsertion {
  /** The inserted text */
  text: string;
  /** Start position of the insertion */
  range: vscode.Range;
}

export class Detector {
  private _isSelfEditing = false;

  get isSelfEditing(): boolean {
    return this._isSelfEditing;
  }

  /** Set to true while the animator is making edits to the document */
  set isSelfEditing(value: boolean) {
    this._isSelfEditing = value;
  }

  /**
   * Analyze a text document change event and return detected AI/paste insertions.
   * Returns empty array if the change should be ignored.
   */
  detect(
    event: vscode.TextDocumentChangeEvent,
    config: SciFiTypeConfig
  ): DetectedInsertion[] {
    // Ignore our own edits
    if (this._isSelfEditing) {
      return [];
    }

    // Ignore undo/redo
    if (event.reason === vscode.TextDocumentChangeReason.Undo ||
        event.reason === vscode.TextDocumentChangeReason.Redo) {
      return [];
    }

    const insertions: DetectedInsertion[] = [];

    for (const change of event.contentChanges) {
      const text = change.text;

      // Skip deletions (no new text)
      if (text.length === 0) {
        continue;
      }

      // Skip single-char inserts (normal user typing)
      if (text.length < config.minInsertionLength) {
        continue;
      }

      // This is a multi-char insertion (AI burst, paste, autocomplete)
      const startPos = change.range.start;
      // Compute end position from the inserted text
      const lines = text.split('\n');
      let endLine: number;
      let endChar: number;
      if (lines.length === 1) {
        endLine = startPos.line;
        endChar = startPos.character + lines[0].length;
      } else {
        endLine = startPos.line + lines.length - 1;
        endChar = lines[lines.length - 1].length;
      }

      insertions.push({
        text,
        range: new vscode.Range(startPos, new vscode.Position(endLine, endChar)),
      });
    }

    return insertions;
  }
}

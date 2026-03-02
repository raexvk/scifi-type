import * as vscode from 'vscode';
import { AnimatingChar, AnimationBatch, SciFiTypeConfig } from './types';
import { randomChar, isScrambleable } from './charsets';
import { Detector, DetectedInsertion } from './detector';
import { DecorationManager } from './decorationManager';

let batchIdCounter = 0;

export class Animator {
  private batches: AnimationBatch[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private detector: Detector;
  private decorationManager: DecorationManager;
  private config: SciFiTypeConfig;

  constructor(detector: Detector, config: SciFiTypeConfig) {
    this.detector = detector;
    this.config = config;
    this.decorationManager = new DecorationManager(config);
  }

  updateConfig(config: SciFiTypeConfig): void {
    this.config = config;
    this.decorationManager.updateConfig(config);
  }

  /**
   * Called when AI/paste insertions are detected. Kicks off the scramble animation.
   */
  async handleInsertions(
    editor: vscode.TextEditor,
    insertions: DetectedInsertion[]
  ): Promise<void> {
    const doc = editor.document;
    const now = Date.now();

    for (const insertion of insertions) {
      // Check for overlap with existing batches and force-resolve them
      this.forceResolveOverlapping(editor, insertion.range);

      const chars: AnimatingChar[] = [];
      let charIndex = 0;
      let line = insertion.range.start.line;
      let col = insertion.range.start.character;

      for (const ch of insertion.text) {
        if (ch === '\n') {
          line++;
          col = 0;
          continue;
        }
        if (ch === '\r') {
          continue;
        }

        if (isScrambleable(ch) && charIndex < this.config.maxAnimatedChars) {
          chars.push({
            position: new vscode.Position(line, col),
            realChar: ch,
            lockTime: now + (charIndex * this.config.staggerDelay),
            locked: false,
          });
          charIndex++;
        }
        col++;
      }

      if (chars.length === 0) {
        continue;
      }

      const batch: AnimationBatch = {
        id: batchIdCounter++,
        documentUri: doc.uri.toString(),
        chars,
        startTime: now,
        resolved: false,
        startVersion: doc.version,
        firstEditDone: false,
      };

      this.batches.push(batch);

      // Do the initial scramble replacement
      await this.applyScramble(editor, batch, true);
    }

    this.ensureTimerRunning();
  }

  /**
   * Replace characters in the document with random scrambled chars.
   * This is the initial replacement that kicks off the visual effect.
   */
  private async applyScramble(
    editor: vscode.TextEditor,
    batch: AnimationBatch,
    isFirst: boolean
  ): Promise<void> {
    this.detector.isSelfEditing = true;
    try {
      const success = await editor.edit(
        (editBuilder) => {
          for (const ch of batch.chars) {
            if (!ch.locked) {
              const range = new vscode.Range(ch.position, ch.position.translate(0, 1));
              editBuilder.replace(range, randomChar());
            }
          }
        },
        {
          undoStopBefore: isFirst && !batch.firstEditDone,
          undoStopAfter: false,
        }
      );
      if (success && isFirst) {
        batch.firstEditDone = true;
      }
    } finally {
      this.detector.isSelfEditing = false;
    }
  }

  /**
   * Single animation frame: update all active batches.
   */
  private async tick(): Promise<void> {
    const activeEditor = vscode.window.activeTextEditor;
    if (!activeEditor) {
      return;
    }

    const now = Date.now();
    const batchesToRemove: number[] = [];

    for (const batch of this.batches) {
      // Skip batches not for the active document
      if (batch.documentUri !== activeEditor.document.uri.toString()) {
        continue;
      }

      if (batch.resolved) {
        batchesToRemove.push(batch.id);
        continue;
      }

      // Determine which chars should lock this frame
      let allLocked = true;
      let anyNewLock = false;

      for (const ch of batch.chars) {
        if (!ch.locked && now >= ch.lockTime) {
          ch.locked = true;
          anyNewLock = true;
        }
        if (!ch.locked) {
          allLocked = false;
        }
      }

      // Force resolve if we've exceeded scrambleDuration
      if (now - batch.startTime > this.config.scrambleDuration) {
        allLocked = true;
        for (const ch of batch.chars) {
          ch.locked = true;
        }
        anyNewLock = true;
      }

      // Apply edits: scramble unlocked chars, lock in resolved chars
      this.detector.isSelfEditing = true;
      try {
        const isFinal = allLocked;
        const success = await activeEditor.edit(
          (editBuilder) => {
            for (const ch of batch.chars) {
              const range = new vscode.Range(ch.position, ch.position.translate(0, 1));
              if (ch.locked) {
                // Lock in the real character
                editBuilder.replace(range, ch.realChar);
              } else {
                // Scramble with a new random char
                editBuilder.replace(range, randomChar());
              }
            }
          },
          {
            undoStopBefore: false,
            undoStopAfter: isFinal,
          }
        );

        if (!success) {
          // Edit was rejected; skip this frame
          continue;
        }
      } finally {
        this.detector.isSelfEditing = false;
      }

      // Update decorations
      this.decorationManager.updateDecorations(activeEditor, batch);

      if (allLocked) {
        batch.resolved = true;
        batchesToRemove.push(batch.id);
        this.decorationManager.clearDecorations(activeEditor);
      }
    }

    // Clean up resolved batches
    this.batches = this.batches.filter((b) => !batchesToRemove.includes(b.id));

    if (this.batches.length === 0) {
      this.stopTimer();
    }
  }

  private ensureTimerRunning(): void {
    if (this.timer === null) {
      this.timer = setInterval(() => this.tick(), this.config.frameInterval);
    }
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Force-resolve any batches overlapping with the given range.
   */
  private forceResolveOverlapping(
    editor: vscode.TextEditor,
    range: vscode.Range
  ): void {
    for (const batch of this.batches) {
      if (batch.documentUri !== editor.document.uri.toString() || batch.resolved) {
        continue;
      }

      const overlaps = batch.chars.some((ch) => range.contains(ch.position));
      if (overlaps) {
        this.forceResolveBatch(editor, batch);
      }
    }
  }

  /**
   * Immediately resolve a batch, restoring all real characters.
   */
  private async forceResolveBatch(
    editor: vscode.TextEditor,
    batch: AnimationBatch
  ): Promise<void> {
    if (batch.resolved) {
      return;
    }

    batch.resolved = true;
    for (const ch of batch.chars) {
      ch.locked = true;
    }

    this.detector.isSelfEditing = true;
    try {
      await editor.edit(
        (editBuilder) => {
          for (const ch of batch.chars) {
            const range = new vscode.Range(ch.position, ch.position.translate(0, 1));
            editBuilder.replace(range, ch.realChar);
          }
        },
        {
          undoStopBefore: false,
          undoStopAfter: true,
        }
      );
    } finally {
      this.detector.isSelfEditing = false;
    }

    this.decorationManager.clearDecorations(editor);
  }

  /**
   * Force-resolve ALL active batches. Called before save.
   */
  async forceResolveAll(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    for (const batch of this.batches) {
      if (!batch.resolved && batch.documentUri === editor.document.uri.toString()) {
        await this.forceResolveBatch(editor, batch);
      }
    }

    this.batches = [];
    this.stopTimer();
  }

  /**
   * Check if any batches overlap with the given range (for conflict detection).
   */
  hasActiveAnimationAt(documentUri: string, range: vscode.Range): boolean {
    return this.batches.some(
      (b) =>
        !b.resolved &&
        b.documentUri === documentUri &&
        b.chars.some((ch) => range.contains(ch.position))
    );
  }

  dispose(): void {
    this.stopTimer();
    this.decorationManager.dispose();
    this.batches = [];
  }
}

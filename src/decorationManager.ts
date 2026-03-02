import * as vscode from 'vscode';
import { AnimationBatch, SciFiTypeConfig } from './types';

export class DecorationManager {
  private brightGreen: vscode.TextEditorDecorationType;
  private fadingGreen: vscode.TextEditorDecorationType;
  private config: SciFiTypeConfig;

  constructor(config: SciFiTypeConfig) {
    this.config = config;
    this.brightGreen = this.createBrightDecoration(config.scrambleColor);
    this.fadingGreen = this.createFadingDecoration(config.scrambleColor);
  }

  private createBrightDecoration(baseColor: string): vscode.TextEditorDecorationType {
    return vscode.window.createTextEditorDecorationType({
      color: baseColor,
      fontWeight: 'bold',
    });
  }

  private createFadingDecoration(baseColor: string): vscode.TextEditorDecorationType {
    // Parse hex color and create a faded version
    const faded = this.fadeColor(baseColor, 0.4);
    return vscode.window.createTextEditorDecorationType({
      color: faded,
    });
  }

  private fadeColor(hex: string, opacity: number): string {
    // Convert hex to rgba
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }

  updateConfig(config: SciFiTypeConfig): void {
    this.config = config;
    // Recreate decoration types with new colors
    this.brightGreen.dispose();
    this.fadingGreen.dispose();
    this.brightGreen = this.createBrightDecoration(config.scrambleColor);
    this.fadingGreen = this.createFadingDecoration(config.scrambleColor);
  }

  /**
   * Update decorations for a batch: sliding 2-word green spotlight.
   * The "word" currently being resolved gets bright green, the previous word gets fading green.
   */
  updateDecorations(editor: vscode.TextEditor, batch: AnimationBatch): void {
    if (batch.resolved) {
      this.clearDecorations(editor);
      return;
    }

    // Find the resolve front: index of the first unlocked char
    let resolveFrontIndex = batch.chars.length;
    for (let i = 0; i < batch.chars.length; i++) {
      if (!batch.chars[i].locked) {
        resolveFrontIndex = i;
        break;
      }
    }

    // Determine word boundaries around the resolve front
    // A "word" is a contiguous run of chars on the same line without gaps
    const words = this.segmentIntoWords(batch);

    // Find which word the resolve front is in
    let currentWordIdx = -1;
    for (let w = 0; w < words.length; w++) {
      const word = words[w];
      if (resolveFrontIndex >= word.startIdx && resolveFrontIndex < word.endIdx) {
        currentWordIdx = w;
        break;
      }
    }

    // If resolve front is past all words, spotlight the last word
    if (currentWordIdx === -1 && resolveFrontIndex >= batch.chars.length && words.length > 0) {
      currentWordIdx = words.length - 1;
    }

    const brightRanges: vscode.Range[] = [];
    const fadingRanges: vscode.Range[] = [];

    if (currentWordIdx >= 0 && currentWordIdx < words.length) {
      // Current word = bright green
      const currentWord = words[currentWordIdx];
      for (let i = currentWord.startIdx; i < currentWord.endIdx; i++) {
        const ch = batch.chars[i];
        brightRanges.push(new vscode.Range(ch.position, ch.position.translate(0, 1)));
      }

      // Previous word = fading green
      if (currentWordIdx > 0) {
        const prevWord = words[currentWordIdx - 1];
        for (let i = prevWord.startIdx; i < prevWord.endIdx; i++) {
          const ch = batch.chars[i];
          fadingRanges.push(new vscode.Range(ch.position, ch.position.translate(0, 1)));
        }
      }
    }

    editor.setDecorations(this.brightGreen, brightRanges);
    editor.setDecorations(this.fadingGreen, fadingRanges);
  }

  /**
   * Segment batch chars into "words" (contiguous runs on the same line).
   * Gaps in column positions indicate word boundaries.
   */
  private segmentIntoWords(
    batch: AnimationBatch
  ): Array<{ startIdx: number; endIdx: number }> {
    const words: Array<{ startIdx: number; endIdx: number }> = [];
    if (batch.chars.length === 0) {
      return words;
    }

    let wordStart = 0;
    for (let i = 1; i < batch.chars.length; i++) {
      const prev = batch.chars[i - 1].position;
      const curr = batch.chars[i].position;

      // New word if different line or gap in column > 1
      if (curr.line !== prev.line || curr.character !== prev.character + 1) {
        words.push({ startIdx: wordStart, endIdx: i });
        wordStart = i;
      }
    }
    words.push({ startIdx: wordStart, endIdx: batch.chars.length });

    return words;
  }

  clearDecorations(editor: vscode.TextEditor): void {
    editor.setDecorations(this.brightGreen, []);
    editor.setDecorations(this.fadingGreen, []);
  }

  dispose(): void {
    this.brightGreen.dispose();
    this.fadingGreen.dispose();
  }
}

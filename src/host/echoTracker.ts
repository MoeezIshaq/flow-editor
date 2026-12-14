/** Remembers document texts we caused ourselves so they are not echoed back to the webview. */
export class EchoTracker {
  private pending: string[] = [];
  expect(text: string): void { this.pending.push(text); }
  cancel(text: string): void { this.remove(text); }
  consume(text: string): boolean { return this.remove(text); }
  private remove(text: string): boolean {
    const i = this.pending.indexOf(text);
    if (i < 0) return false;
    this.pending.splice(i, 1);
    return true;
  }
}

import { EchoTracker } from '../src/host/echoTracker';

describe('echo tracker', () => {
  it('recognises and consumes the document change caused by our own edit', () => {
    const t = new EchoTracker();
    t.expect('A');
    expect(t.consume('A')).toBe(true);
    expect(t.consume('A')).toBe(false);
  });
  it('handles two edits in flight without mistaking the first for an external change', () => {
    const t = new EchoTracker();
    t.expect('A');
    t.expect('B');
    expect(t.consume('A')).toBe(true);
    expect(t.consume('B')).toBe(true);
  });
  it('treats unknown text as external', () => {
    const t = new EchoTracker();
    t.expect('A');
    expect(t.consume('Z')).toBe(false);
  });
  it('forgets an expectation whose edit was rejected', () => {
    const t = new EchoTracker();
    t.expect('A');
    t.cancel('A');
    expect(t.consume('A')).toBe(false);
  });
});

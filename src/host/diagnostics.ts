import * as vscode from 'vscode';
import { lintMarkdown } from '../core/lint';

/** Publishes flow-markdown diagnostics to the Problems panel for open markdown documents. */
export function registerDiagnostics(context: vscode.ExtensionContext): void {
  const collection = vscode.languages.createDiagnosticCollection('flow-markdown');
  const refresh = (doc: vscode.TextDocument) => {
    if (doc.languageId !== 'markdown') return;
    collection.set(
      doc.uri,
      lintMarkdown(doc.getText()).map((d) => {
        const line = doc.lineAt(Math.min(d.line, doc.lineCount - 1));
        const diag = new vscode.Diagnostic(line.range, d.message, d.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning);
        diag.source = d.source;
        diag.code = d.code;
        return diag;
      }),
    );
  };
  vscode.workspace.textDocuments.forEach(refresh);
  context.subscriptions.push(
    collection,
    vscode.workspace.onDidOpenTextDocument(refresh),
    vscode.workspace.onDidChangeTextDocument((e) => refresh(e.document)),
    vscode.workspace.onDidCloseTextDocument((d) => collection.delete(d.uri)),
  );
}

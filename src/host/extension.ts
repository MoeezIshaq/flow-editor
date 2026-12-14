import * as vscode from 'vscode';
import { FlowEditorProvider } from './editorProvider';
import { registerDiagnostics } from './diagnostics';

export function activate(context: vscode.ExtensionContext): void {
  registerDiagnostics(context);
  const provider = new FlowEditorProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(FlowEditorProvider.viewType, provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand('flowEditor.exportHtml', () => provider.requestExport('html')),
    vscode.commands.registerCommand('flowEditor.exportPdf', () => provider.requestExport('pdf')),
    vscode.commands.registerCommand('flowEditor.exportDocx', () => provider.requestExport('docx')),
  );
}

export function deactivate(): void {}

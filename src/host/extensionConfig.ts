import * as vscode from 'vscode';
import { FlowSettings, PREFIX, SETTINGS, SettingKey } from '../shared/settingsRegistry';

/** The only module that reads VS Code settings. */
export function readSettings(): FlowSettings {
  const cfg = vscode.workspace.getConfiguration(PREFIX);
  return Object.fromEntries(
    (Object.keys(SETTINGS) as SettingKey[]).map((k) => [k, cfg.get(k, SETTINGS[k].default)]),
  ) as FlowSettings;
}

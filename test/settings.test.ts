import { SETTINGS, PREFIX, toConfigurationSchema, defaults } from '../src/shared/settingsRegistry';
import pkg from '../package.json';

describe('settings registry', () => {
  it('package.json configuration is generated from the registry (no drift)', () => {
    expect((pkg as any).contributes.configuration).toEqual(toConfigurationSchema());
  });
  it('uses one prefix and the documented defaults', () => {
    expect(Object.keys(toConfigurationSchema().properties).every((k) => k.startsWith(PREFIX + '.'))).toBe(true);
    expect(defaults()).toMatchObject({ theme: 'light', themeFamily: 'flow', editorZoomLevel: 1, editorWidth: 1920, codeBlockWrap: true, showSelectionToolbar: false });
  });
  it('bounds zoom and width', () => {
    expect(SETTINGS.editorZoomLevel).toMatchObject({ minimum: 0.7, maximum: 1.5 });
    expect(SETTINGS.editorWidth).toMatchObject({ minimum: 600, maximum: 2560 });
  });
});

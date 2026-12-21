import { describe, it, expect } from 'vitest';
import { cameraErrorMessage } from '../src/pose/camera.js';

describe('cameraErrorMessage', () => {
  it('explica cada erro comum em português', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toMatch(/negado/);
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toMatch(/Nenhuma câmera/);
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toMatch(/outro programa/);
    expect(cameraErrorMessage(new Error('falhou'))).toMatch(/falhou/);
  });

  it('usa textos neutros para qualquer aparelho', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toMatch(/permissões do site/);
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toMatch(/jogue sem câmera/);
    for (const name of ['NotAllowedError', 'NotFoundError']) {
      expect(cameraErrorMessage({ name })).not.toMatch(/webcam|teclado|cadeado/i);
    }
  });
});

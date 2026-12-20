import { describe, it, expect } from 'vitest';
import { cameraErrorMessage } from '../src/pose/camera.js';

describe('cameraErrorMessage', () => {
  it('explica cada erro comum em português', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toMatch(/negado/);
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toMatch(/Nenhuma câmera/);
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toMatch(/outro programa/);
    expect(cameraErrorMessage(new Error('falhou'))).toMatch(/falhou/);
  });
});

export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('Este navegador não dá acesso à câmera.'), { name: 'Unsupported' });
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480, facingMode: 'user' },
    audio: false,
  });
  video.srcObject = stream;
  try {
    await video.play();
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    if (video.srcObject === stream) video.srcObject = null;
    throw err;
  }
  return stream;
}

export function cameraErrorMessage(err) {
  switch (err?.name) {
    case 'NotAllowedError':
      return 'O acesso à câmera foi negado. Libere a câmera nas permissões do site (ícone ao lado do endereço) e tente de novo.';
    case 'NotFoundError':
      return 'Nenhuma câmera foi encontrada. Conecte uma câmera ou jogue sem câmera.';
    case 'NotReadableError':
      return 'A câmera está sendo usada por outro programa. Feche-o e tente de novo.';
    default:
      return `Não foi possível iniciar a câmera ou o modelo de pose (${err?.message ?? err}).`;
  }
}

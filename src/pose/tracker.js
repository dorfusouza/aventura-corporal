import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

export async function createTracker() {
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  const make = (delegate) =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });

  let landmarker;
  try {
    landmarker = await make('GPU');
  } catch {
    landmarker = await make('CPU');
  }

  let lastTs = -1;
  return {
    detect(video, tMs) {
      if (video.readyState < 2) return null;
      const ts = Math.max(Math.round(tMs), lastTs + 1); // timestamps estritamente crescentes
      lastTs = ts;
      const result = landmarker.detectForVideo(video, ts);
      return result.landmarks?.[0] ?? null;
    },
  };
}

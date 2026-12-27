import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Camera, CheckCircle2, Loader2, RotateCcw, Square } from 'lucide-react';
import type { CameraExerciseId } from '../types/fitness';
import { SegmentedControl } from './ui/SegmentedControl';

interface CameraPoseTrackerProps {
  onSaveSet: (exerciseId: string, weightKg: number, reps: number) => void;
  unit: 'kg' | 'lbs';
}

function calcAngle(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let deg = Math.abs((radians * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}

const CAMERA_MODES: {
  id: CameraExerciseId;
  label: string;
  tip: string;
  downAngle: number;
  upAngle: number;
}[] = [
  {
    id: 'squat',
    label: 'Squats',
    tip: 'Stand sideways so hip, knee & ankle are visible',
    downAngle: 105,
    upAngle: 160,
  },
  {
    id: 'pushup',
    label: 'Push-ups',
    tip: 'Place camera to the side showing shoulder, elbow & wrist',
    downAngle: 95,
    upAngle: 155,
  },
  {
    id: 'bicep_curl',
    label: 'Bicep Curls',
    tip: 'Face camera slightly angled showing shoulder, elbow & wrist',
    downAngle: 55,
    upAngle: 145,
  },
];

const CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export function CameraPoseTracker({ onSaveSet, unit }: CameraPoseTrackerProps) {
  const [mode, setMode] = useState<CameraExerciseId>('squat');
  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reps, setReps] = useState(0);
  const [angle, setAngle] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('Ready to start camera tracking');
  const [weightInput, setWeightInput] = useState('0');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const stageRef = useRef<'up' | 'down'>('up');
  const modeRef = useRef<CameraExerciseId>(mode);

  useEffect(() => {
    modeRef.current = mode;
    stageRef.current = 'up';
    setFeedback(CAMERA_MODES.find((m) => m.id === mode)?.tip ?? 'Ready');
  }, [mode]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setAngle(null);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    setIsLoading(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }

      if (!landmarkerRef.current) {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setIsActive(true);
      setIsLoading(false);
      setFeedback('Step back so your target joints are clearly visible');

      let lastVideoTime = -1;
      const detect = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const landmarker = landmarkerRef.current;

        if (video && canvas && landmarker && video.readyState >= 2) {
          if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              const result = landmarker.detectForVideo(video, performance.now());
              const lm = result.landmarks?.[0];
              if (lm) {
                // Draw skeleton
                ctx.strokeStyle = '#10b981';
                ctx.lineWidth = 3;
                for (const [a, b] of CONNECTIONS) {
                  const pa = lm[a];
                  const pb = lm[b];
                  if (pa && pb && (pa.visibility ?? 1) > 0.4 && (pb.visibility ?? 1) > 0.4) {
                    ctx.beginPath();
                    ctx.moveTo(pa.x * canvas.width, pa.y * canvas.height);
                    ctx.lineTo(pb.x * canvas.width, pb.y * canvas.height);
                    ctx.stroke();
                  }
                }
                for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
                  const p = lm[idx];
                  if (p && (p.visibility ?? 1) > 0.4) {
                    ctx.fillStyle = '#06b6d4';
                    ctx.beginPath();
                    ctx.arc(p.x * canvas.width, p.y * canvas.height, 4.5, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }

                // Compute joint angle based on exercise mode
                const curMode = modeRef.current;
                const cfg = CAMERA_MODES.find((m) => m.id === curMode)!;
                let currentAngle = 0;

                if (curMode === 'squat') {
                  currentAngle = calcAngle(lm[23], lm[25], lm[27]); // L hip-knee-ankle
                  setAngle(Math.round(currentAngle));
                  if (currentAngle < cfg.downAngle) {
                    stageRef.current = 'down';
                    setFeedback('Good depth! Drive back up');
                  } else if (currentAngle > cfg.upAngle && stageRef.current === 'down') {
                    stageRef.current = 'up';
                    setReps((r) => r + 1);
                    setFeedback('Clean rep counted ✓');
                  } else if (currentAngle < 130 && currentAngle >= cfg.downAngle) {
                    setFeedback('Go slightly lower for full depth');
                  }
                } else if (curMode === 'pushup') {
                  currentAngle = calcAngle(lm[11], lm[13], lm[15]); // L shoulder-elbow-wrist
                  setAngle(Math.round(currentAngle));
                  if (currentAngle < cfg.downAngle) {
                    stageRef.current = 'down';
                    setFeedback('Bottom reached — press up!');
                  } else if (currentAngle > cfg.upAngle && stageRef.current === 'down') {
                    stageRef.current = 'up';
                    setReps((r) => r + 1);
                    setFeedback('Solid push-up ✓');
                  }
                } else {
                  currentAngle = calcAngle(lm[11], lm[13], lm[15]); // curl flexion
                  setAngle(Math.round(currentAngle));
                  if (currentAngle > cfg.upAngle) {
                    stageRef.current = 'up';
                    setFeedback('Full extension — curl up');
                  } else if (currentAngle < cfg.downAngle && stageRef.current === 'up') {
                    stageRef.current = 'down';
                    setReps((r) => r + 1);
                    setFeedback('Great squeeze! Rep counted ✓');
                  }
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(detect);
      };
      rafRef.current = requestAnimationFrame(detect);
    } catch (err) {
      setIsLoading(false);
      setIsActive(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not initialize camera or MediaPipe Pose model. Check camera permissions & internet for first model download.'
      );
    }
  };

  const handleSave = () => {
    if (reps <= 0) return;
    const rawW = parseFloat(weightInput) || 0;
    const weightKg = unit === 'lbs' ? Math.round((rawW / 2.20462) * 2) / 2 : rawW;
    onSaveSet(mode, weightKg, reps);
    setReps(0);
    setFeedback('Set saved to workout log ✓');
  };

  return (
    <div className="space-y-4">
      {/* Mode selector */}
      <SegmentedControl<CameraExerciseId>
        size="sm"
        value={mode}
        onChange={setMode}
        options={CAMERA_MODES.map((m) => ({ value: m.id, label: m.label }))}
      />

      {/* Camera viewport */}
      <div className="relative rounded-xl overflow-hidden bg-[#0a0a0b] border border-[#222226] aspect-[4/3] max-h-[380px] mx-auto">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`w-full h-full object-cover scale-x-[-1] ${isActive ? 'block' : 'hidden'}`}
        />
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none ${
            isActive ? 'block' : 'hidden'
          }`}
        />

        {!isActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-[#18181c] border border-[#26262b] flex items-center justify-center text-zinc-300">
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
            </div>
            <div>
              <p className="text-[#f5f5f7] font-medium text-sm">Pose rep counter</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                Runs locally with MediaPipe. {CAMERA_MODES.find((m) => m.id === mode)?.tip}.
              </p>
            </div>
            <button
              onClick={startCamera}
              disabled={isLoading}
              className="mt-1 px-4 py-2 rounded-[10px] bg-[#f5f5f7] hover:bg-white text-[#0a0a0b] font-semibold text-xs transition cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Loading model…' : 'Start camera'}
            </button>
          </div>
        )}

        {isActive && (
          <>
            <div className="absolute top-3 left-3 flex items-baseline gap-2 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">Reps</span>
              <span className="text-xl font-semibold text-[#f5f5f7] tabular-nums">{reps}</span>
            </div>
            {angle !== null && (
              <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/10 text-xs text-zinc-200 tabular-nums">
                {angle}°
              </div>
            )}
            <div className="absolute bottom-3 left-3 right-3 bg-black/75 backdrop-blur-md px-3 py-2 rounded-lg border border-white/10 text-xs font-medium text-[#f5f5f7] text-center">
              {feedback}
            </div>
          </>
        )}
      </div>

      {error && (
        <p className="text-xs text-[#ff453a] px-1">{error}</p>
      )}

      {/* Controls & Save */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-500">Weight ({unit})</label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            className="field w-20 px-2.5 py-1.5 text-sm tabular-nums"
          />
        </div>

        <div className="flex-1" />

        {isActive && (
          <button
            onClick={stopCamera}
            className="flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#1a1a1e] hover:bg-[#242429] text-zinc-200 text-xs font-medium cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        )}
        <button
          onClick={() => setReps(0)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#1a1a1e] hover:bg-[#242429] text-zinc-200 text-xs font-medium cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
        <button
          onClick={handleSave}
          disabled={reps <= 0}
          className="flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#f5f5f7] hover:bg-white disabled:opacity-35 text-[#0a0a0b] text-xs font-semibold cursor-pointer"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Save {reps}
        </button>
      </div>
    </div>
  );
}

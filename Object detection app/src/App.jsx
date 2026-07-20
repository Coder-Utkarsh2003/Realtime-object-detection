import { useRef, useState, useEffect } from "react";
import "./App.css";
import Webcam from "react-webcam";

import "@tensorflow/tfjs";
import * as cocoSsd from "@tensorflow-models/coco-ssd";

const App = () => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const modelRef = useRef(null);
  const intervalRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [currentDetections, setCurrentDetections] = useState([]);
  const [fps, setFps] = useState(0);
  const [confidence, setConfidence] = useState(0.5);

  const fpsCounterRef = useRef({ frameCount: 0, lastTime: Date.now() });

  // Initialize model on component mount
  useEffect(() => {
    const initializeModel = async () => {
      try {
        setLoading(true);
        setError(null);
        modelRef.current = await cocoSsd.load();
        console.log("✅ Model Loaded Successfully");
      } catch (err) {
        console.error("❌ Model loading failed:", err);
        setError("Failed to load model. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    };

    initializeModel();

    // Cleanup on unmount
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const startDetection = () => {
    if (!modelRef.current) return;

    setIsDetecting(true);
    fpsCounterRef.current = { frameCount: 0, lastTime: Date.now() };

    intervalRef.current = setInterval(() => {
      detect();
    }, 50); // 20 FPS detection
  };

  const stopDetection = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsDetecting(false);
    setCurrentDetections([]);

    // Clear canvas
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const detect = async () => {
    if (
      !webcamRef.current?.video ||
      webcamRef.current.video.readyState !== 4 ||
      !modelRef.current
    ) {
      return;
    }

    try {
      const video = webcamRef.current.video;
      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;

      // Set canvas dimensions
      canvasRef.current.width = videoWidth;
      canvasRef.current.height = videoHeight;

      // Run detection
      const predictions = await modelRef.current.detect(video);

      // Filter by confidence threshold
      const filtered = predictions.filter(p => p.score >= confidence);

      // Update detections
      setCurrentDetections(filtered);

      // Draw on canvas
      const ctx = canvasRef.current.getContext("2d");
      ctx.clearRect(0, 0, videoWidth, videoHeight);
      drawDetections(filtered, ctx);

      // Update FPS
      updateFPS();
    } catch (err) {
      console.error("Detection error:", err);
    }
  };

  const drawDetections = (predictions, ctx) => {
    predictions.forEach((prediction) => {
      const [x, y, width, height] = prediction.bbox;
      const confidence = (prediction.score * 100).toFixed(1);

      // Draw bounding box
      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#00ff66";
      ctx.shadowColor = "#00ff66";
      ctx.shadowBlur = 15;
      ctx.rect(x, y, width, height);
      ctx.stroke();

      // Draw label background
      const label = `${prediction.class} ${confidence}%`;
      const labelWidth = Math.max(width, 150);

      ctx.fillStyle = "#00ff66";
      ctx.fillRect(x, y - 30, labelWidth, 30);

      // Draw label text
      ctx.fillStyle = "#000";
      ctx.font = "bold 14px 'Segoe UI', Arial, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(label, x + 5, y - 25);

      ctx.shadowBlur = 0;
    });
  };

  const updateFPS = () => {
    const counter = fpsCounterRef.current;
    counter.frameCount++;

    const now = Date.now();
    const elapsed = now - counter.lastTime;

    if (elapsed >= 1000) {
      setFps(Math.round(counter.frameCount * 1000 / elapsed));
      counter.frameCount = 0;
      counter.lastTime = now;
    }
  };

  const handleWebcamReady = () => {
    if (modelRef.current && !isDetecting) {
      // Auto-start detection when webcam is ready
      setIsDetecting(true);
      setTimeout(() => {
        startDetection();
      }, 100);
    }
  };

  // Get detection summary
  const detectionSummary = currentDetections.reduce((acc, detection) => {
    acc[detection.class] = (acc[detection.class] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="parentcontainer">
      <h1 className="apptitle">🎯 Real-time Object Detection</h1>

      {/* Error Display */}
      {error && <div className="error-message">{error}</div>}

      {/* Loading State */}
      {loading && (
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Loading AI model...</p>
        </div>
      )}

      {/* Main Content */}
      {!loading && (
        <>
          {/* Video and Canvas */}
          <div className="videowrapper">
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              onUserMedia={handleWebcamReady}
              videoConstraints={{ width: 720, height: 560 }}
            />
            <canvas ref={canvasRef} className="detection-canvas"></canvas>

            {/* FPS Counter */}
            <div className="fps-counter">FPS: {fps}</div>
          </div>

          {/* Controls */}
          <div className="controls">
            <div className="control-group">
              <button
                onClick={startDetection}
                disabled={isDetecting}
                className="btn btn-start"
              >
                ▶ Start Detection
              </button>
              <button
                onClick={stopDetection}
                disabled={!isDetecting}
                className="btn btn-stop"
              >
                ⏹ Stop Detection
              </button>
            </div>

            <div className="control-group">
              <label htmlFor="confidence">Confidence Threshold:</label>
              <input
                id="confidence"
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={confidence}
                onChange={(e) => setConfidence(parseFloat(e.target.value))}
                className="slider"
              />
              <span className="confidence-value">{(confidence * 100).toFixed(0)}%</span>
            </div>
          </div>

          {/* Statistics Panel */}
          <div className="stats-panel">
            <div className="stat-card">
              <h3>Frame Info</h3>
              <p>
                <strong>Detections:</strong> {currentDetections.length}
              </p>
              <p>
                <strong>FPS:</strong> {fps}
              </p>
              <p>
                <strong>Status:</strong>{" "}
                <span className={isDetecting ? "status-active" : "status-idle"}>
                  {isDetecting ? "🟢 Running" : "⚫ Idle"}
                </span>
              </p>
            </div>

            <div className="stat-card">
              <h3>Detected Objects</h3>
              {Object.keys(detectionSummary).length === 0 ? (
                <p className="no-detections">No objects detected</p>
              ) : (
                <ul className="detection-list">
                  {Object.entries(detectionSummary)
                    .sort(([, a], [, b]) => b - a)
                    .map(([label, count]) => (
                      <li key={label}>
                        <span className="object-label">{label}</span>
                        <span className="object-count">{count}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default App;


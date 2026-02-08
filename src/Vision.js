import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import * as poseDetection from '@tensorflow-models/pose-detection';

export class Vision {
    constructor(videoElementId) {
        this.videoElementId = videoElementId;
        this.video = null;
        this.detector = null;
        this.poses = [];
        this.isVideoReady = false;

        // Tracking
        this.tracker = new Tracker();
        this.smoother = new Smoother();
    }

    async init(sourceType = 'camera') {
        try {
            await tf.setBackend('webgl');
            await tf.ready();

            const model = poseDetection.SupportedModels.MoveNet;
            const detectorConfig = {
                modelType: poseDetection.movenet.modelType.MULTIPOSE_LIGHTNING,
                enableSmoothing: true, // Internal smoothing
                minPoseScore: 0.2 // Slightly lower than filter to allow tracking
            };
            this.detector = await poseDetection.createDetector(model, detectorConfig);
            console.log('MoveNet detector loaded');
        } catch (e) {
            console.warn("Failed to load MoveNet (CORS/Network). Falling back to Mock Vision.", e);
            this.detector = null;
        }

        this.video = document.getElementById(this.videoElementId);
        if (!this.video) {
            throw new Error(`Video element with id ${this.videoElementId} not found`);
        }

        await this.setSource(sourceType);
    }

    async setSource(type) {
        this.isVideoReady = false;

        // Stop existing stream if any
        if (this.video.srcObject) {
            const tracks = this.video.srcObject.getTracks();
            tracks.forEach(track => track.stop());
            this.video.srcObject = null;
        }
        this.video.src = "";

        try {
            if (type === 'camera') {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: 1280,
                        height: 720
                    },
                    audio: false
                });
                this.video.srcObject = stream;
            } else {
                // Placeholder Video
                this.video.src = "/camera_placeholder_one.mp4";
                this.video.loop = true;
            }

            // Wait for video to be ready
            await new Promise((resolve) => {
                this.video.onloadeddata = () => {
                    resolve(this.video.play());
                };
            });
            this.isVideoReady = true;
            console.log(`Source initialized: ${type}`);

        } catch (e) {
            console.error(`Failed to load source ${type}:`, e);
            throw e;
        }
    }

    async detect() {
        let poses = [];

        try {
            // If real detector is available and video is ready
            if (this.detector && this.video && this.video.readyState >= 2 && !this.video.paused) {
                // Enforce dimensions to match game resolution
                if (this.video.width !== 1280 || this.video.height !== 720) {
                    this.video.width = 1280;
                    this.video.height = 720;
                }

                const rawPoses = await this.detector.estimatePoses(this.video, {
                    maxPoses: 6, // Max 6 players
                    flipHorizontal: false // We handle mirroring manually (see below)
                });

                // Manual Mirroring to match CSS transform: scaleX(-1)
                const videoWidth = this.video.width;
                rawPoses.forEach(pose => {
                    pose.keypoints.forEach(kp => {
                        kp.x = videoWidth - kp.x;
                    });
                });

                // Filter low confidence
                const filteredPoses = rawPoses.filter(p => p.score > 0.3);

                // Track IDs
                const trackedPoses = this.tracker.update(filteredPoses);

                // Smooth Keypoints
                poses = this.smoother.smooth(trackedPoses);
            }
        } catch (e) {
            console.error("Detection error:", e);
        }

        // MOCK FALLBACK
        if (!this.detector) {
            return this.getMockPoses();
        }

        return poses;
    }

    getMockPoses() {
        const time = Date.now() / 1000;
        const mockPose = {
            id: 'mock_1',
            score: 0.9,
            keypoints: [
                { name: 'nose', x: 640 + Math.sin(time) * 200, y: 300 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'left_eye', x: 630 + Math.sin(time) * 200, y: 290 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'right_eye', x: 650 + Math.sin(time) * 200, y: 290 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'left_ear', x: 620 + Math.sin(time) * 200, y: 290, score: 0.9 },
                { name: 'right_ear', x: 660 + Math.sin(time) * 200, y: 290, score: 0.9 },
                { name: 'left_shoulder', x: 600 + Math.sin(time) * 200, y: 350 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'right_shoulder', x: 680 + Math.sin(time) * 200, y: 350 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'left_elbow', x: 580 + Math.sin(time) * 200, y: 400, score: 0.9 },
                { name: 'right_elbow', x: 700 + Math.sin(time) * 200, y: 400, score: 0.9 },
                { name: 'left_wrist', x: 560 + Math.sin(time) * 200, y: 300, score: 0.9 },
                { name: 'right_wrist', x: 720 + Math.sin(time) * 200, y: 300, score: 0.9 },
                { name: 'left_hip', x: 610 + Math.sin(time) * 200, y: 500 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'right_hip', x: 670 + Math.sin(time) * 200, y: 500 + Math.cos(time * 2) * 50, score: 0.9 },
                { name: 'left_knee', x: 610 + Math.sin(time) * 200, y: 600, score: 0.9 },
                { name: 'right_knee', x: 670 + Math.sin(time) * 200, y: 600, score: 0.9 },
                { name: 'left_ankle', x: 610 + Math.sin(time) * 200, y: 700, score: 0.9 },
                { name: 'right_ankle', x: 670 + Math.sin(time) * 200, y: 700, score: 0.9 },
            ]
        };
        return [mockPose];
    }

    getVideo() {
        return this.video;
    }
}

class Tracker {
    constructor() {
        this.nextId = 1;
        this.prevPoses = []; // { id, x, y } (Nose position)
        this.maxFrameSkip = 10;
        this.nextIdMap = new Map(); // internal tracking
    }

    update(newPoses) {
        // Simple Euclidean matching on Nose
        // 1. Extract nose positions
        let currentFrameMap = newPoses.map(pose => {
            const nose = pose.keypoints.find(k => k.name === 'nose');
            return {
                pose: pose,
                x: nose ? nose.x : 0,
                y: nose ? nose.y : 0,
                matched: false
            };
        });

        // 2. Match with previous
        const result = [];
        const threshold = 150; // Max pixels to move between frames

        // Try to find closest match for each previous pose
        this.prevPoses.forEach(prev => {
            let bestDist = Infinity;
            let bestMatchIndex = -1;

            currentFrameMap.forEach((curr, idx) => {
                if (curr.matched) return;
                const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
                if (dist < bestDist && dist < threshold) {
                    bestDist = dist;
                    bestMatchIndex = idx;
                }
            });

            if (bestMatchIndex !== -1) {
                // Found match
                const match = currentFrameMap[bestMatchIndex];
                match.matched = true;
                match.pose.id = prev.id; // Assign old ID
                result.push({ id: prev.id, x: match.x, y: match.y, pose: match.pose, age: 0 });
            }
            // Else: lost tracking (we don't persist ghosts in result for MoveNet Lightning to keep things simple)
        });

        // 3. Assign new IDs to unmatched
        currentFrameMap.forEach(curr => {
            if (!curr.matched) {
                const newId = `p_${this.nextId++}`;
                curr.pose.id = newId;
                result.push({ id: newId, x: curr.x, y: curr.y, pose: curr.pose, age: 0 });
            }
        });

        // Update prevPoses for next frame
        this.prevPoses = result.map(r => ({ id: r.id, x: r.x, y: r.y, age: r.age }));

        return result.map(r => r.pose);
    }
}

class Smoother {
    constructor() {
        this.history = new Map(); // id -> { keypoints }
        this.alpha = 0.4; // New value weight (0.4 means 40% new, 60% old)
    }

    smooth(poses) {
        const result = [];
        poses.forEach(pose => {
            const id = pose.id;
            const prev = this.history.get(id);

            if (!prev) {
                this.history.set(id, pose);
                result.push(pose);
                return;
            }

            // Lerp keypoints
            const smoothedKeypoints = pose.keypoints.map((kp, idx) => {
                const prevKp = prev.keypoints ? prev.keypoints[idx] : null;
                // Ensure we are matching the same keypoint name
                if (prevKp && prevKp.name === kp.name) {
                    // Check if confidence is high enough to update? 
                    // Or just lerp.
                    return {
                        ...kp,
                        x: prevKp.x * (1 - this.alpha) + kp.x * this.alpha,
                        y: prevKp.y * (1 - this.alpha) + kp.y * this.alpha
                    };
                }
                return kp;
            });

            const smoothedPose = { ...pose, keypoints: smoothedKeypoints };
            this.history.set(id, smoothedPose);
            result.push(smoothedPose);
        });

        // Clean up old history
        const currentIds = new Set(poses.map(p => p.id));
        for (const id of this.history.keys()) {
            if (!currentIds.has(id)) {
                this.history.delete(id);
            }
        }

        return result;
    }
}

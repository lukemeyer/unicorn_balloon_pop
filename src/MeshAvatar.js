
import { Container, MeshPlane, Point, Graphics, Text, TextStyle } from 'pixi.js';

import { Utils } from './Utils';

export class MeshAvatar extends Container {
    constructor(texture) {
        super();
        this.texture = texture;

        // Grid resolution for the plane. Higher = smoother but more expensive.
        // 40x40 gives us 1600 vertices for finer control.
        this.verticesX = 40;
        this.verticesY = 40;

        // Create the mesh
        this.mesh = new MeshPlane({
            texture: this.texture,
            verticesX: this.verticesX,
            verticesY: this.verticesY
        });
        this.addChild(this.mesh);

        // Debug graphics to show keypoints
        this.debug = new Graphics();
        this.addChild(this.debug);
        this.debug.visible = false; // Default to false
        this.debugTexts = {}; // Cache for label text objects
        this.debugTextStyle = new TextStyle({
            fontSize: 10,
            fill: 'white',
            stroke: 'black',
            strokeThickness: 2
        });


        // Store original vertex positions (normalized UVs or local coords)
        // SimplePlane initializes vertices based on texture size.
        // We'll capture the initial state as our "Rest Pose".
        this.initialVertices = [];
        const buffer = this.mesh.geometry.getAttribute('aPosition').buffer;
        for (let i = 0; i < buffer.data.length; i++) {
            this.initialVertices.push(buffer.data[i]);
        }

        // Define Control Points (Bones) in Texture Coordinate Space (0-1)
        // These approximate the position of joints in the 'unicorn_tpose.png'
        // We assume the image is a standard T-Pose centered.
        this.restPoseIndices = {
            nose: { x: 0.4996873045653533, y: 0.32389785825620104 },
            left_eye: { x: 0.5448, y: 0.2677 },
            right_eye: { x: 0.4551, y: 0.2682 },
            left_shoulder: { x: 0.6097560975609756, y: 0.4556737929840091 },
            right_shoulder: { x: 0.40963101938711693, y: 0.4569053437758578 },
            left_elbow: { x: 0.7023139462163852, y: 0.4532106914003117 },
            right_elbow: { x: 0.3145716072545341, y: 0.4495160390247657 },
            left_wrist: { x: 0.7636022514071295, y: 0.4544422421921604 },
            right_wrist: { x: 0.16823014383989993, y: 0.4458213866492197 },
            left_hip: { x: 0.5872420262664165, y: 0.6441010641368561 },
            right_hip: { x: 0.42338961851156975, y: 0.6441010641368561 },
            left_knee: { x: 0.5884928080050031, y: 0.7586352877787828 },
            right_knee: { x: 0.41588492808005, y: 0.7512459830276906 },
            left_ankle: { x: 0.5997498436522827, y: 0.9002636288413801 },
            right_ankle: { x: 0.41088180112570355, y: 0.8990320780495314 },
        };

        // Remove Eyes from binding to prevent face tearing (Head follows Nose)
        delete this.restPoseIndices.left_eye;
        delete this.restPoseIndices.right_eye;

        // Calculate Rest Lengths (for FK Retargeting)

        this.restLengths = {};
        const getDistData = (p1, p2) => {
            const dx = (this.restPoseIndices[p2].x - this.restPoseIndices[p1].x) * this.texture.width;
            const dy = (this.restPoseIndices[p2].y - this.restPoseIndices[p1].y) * this.texture.height;
            return Math.sqrt(dx * dx + dy * dy);
        };

        this.restLengths.torso = getDistData('left_hip', 'left_shoulder');
        this.restLengths.upperArm = getDistData('left_shoulder', 'left_elbow');
        this.restLengths.lowerArm = getDistData('left_elbow', 'left_wrist');
        this.restLengths.upperLeg = getDistData('left_hip', 'left_knee');
        this.restLengths.lowerLeg = getDistData('left_knee', 'left_ankle');

        // Calculate Rest Angles (Radians) relative to parent? Or Absolute?
        // Absolute is safer for "T-Pose".
        // Arms are usually horizontal (0 or PI). Legs vertical (PI/2).
        this.restAngles = {};
        const getAngleData = (p1, p2) => {
            const dy = (this.restPoseIndices[p2].y - this.restPoseIndices[p1].y) * this.texture.height;
            const dx = (this.restPoseIndices[p2].x - this.restPoseIndices[p1].x) * this.texture.width;
            return Math.atan2(dy, dx);
        };

        this.restAngles.left_upperArm = getAngleData('left_shoulder', 'left_elbow');
        this.restAngles.left_lowerArm = getAngleData('left_elbow', 'left_wrist');
        this.restAngles.right_upperArm = getAngleData('right_shoulder', 'right_elbow');
        this.restAngles.right_lowerArm = getAngleData('right_elbow', 'right_wrist');

        this.restAngles.left_upperLeg = getAngleData('left_hip', 'left_knee');
        this.restAngles.left_lowerLeg = getAngleData('left_knee', 'left_ankle');
        this.restAngles.right_upperLeg = getAngleData('right_hip', 'right_knee');
        this.restAngles.right_lowerLeg = getAngleData('right_knee', 'right_ankle');

        this.restAngles.torso = getAngleData('left_hip', 'left_shoulder'); // Upward vector?


        // Pre-calculate weights for each vertex (Bone-based)
        this.vertexWeights = [];
        this.calculateBoneWeights();
    }

    calculateBoneWeights() {
        const width = this.texture.width;
        const height = this.texture.height;

        // Define Bones (Name -> {start, end, radius})
        this.boneDef = [
            { name: 'torso', start: 'hip_mid', end: 'shoulder_mid', radius: 0.2 }, // Core needs to grab body
            { name: 'head', start: 'shoulder_mid', end: 'nose', radius: 0.25 },   // Head needs to grab ears/horn
            { name: 'left_upper_arm', start: 'left_shoulder', end: 'left_elbow', radius: 0.1 },
            { name: 'left_lower_arm', start: 'left_elbow', end: 'left_wrist', radius: 0.1 },
            { name: 'right_upper_arm', start: 'right_shoulder', end: 'right_elbow', radius: 0.1 },
            { name: 'right_lower_arm', start: 'right_elbow', end: 'right_wrist', radius: 0.1 },
            { name: 'left_upper_leg', start: 'left_hip', end: 'left_knee', radius: 0.1 },
            { name: 'left_lower_leg', start: 'left_knee', end: 'left_ankle', radius: 0.1 },
            { name: 'right_upper_leg', start: 'right_hip', end: 'right_knee', radius: 0.1 },
            { name: 'right_lower_leg', start: 'right_knee', end: 'right_ankle', radius: 0.1 }
        ];

        // Virtual "Mid" points for weighting calculation
        const getPt = (name) => {
            if (name === 'hip_mid') return {
                x: (this.restPoseIndices.left_hip.x + this.restPoseIndices.right_hip.x) / 2,
                y: (this.restPoseIndices.left_hip.y + this.restPoseIndices.right_hip.y) / 2
            };
            if (name === 'shoulder_mid') return {
                x: (this.restPoseIndices.left_shoulder.x + this.restPoseIndices.right_shoulder.x) / 2,
                y: (this.restPoseIndices.left_shoulder.y + this.restPoseIndices.right_shoulder.y) / 2
            };
            return this.restPoseIndices[name];
        };

        const distToSegment = (p, v, w) => {
            const l2 = (w.x - v.x) ** 2 + (w.y - v.y) ** 2;
            if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
            let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
            t = Math.max(0, Math.min(1, t));
            return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
        };

        for (let i = 0; i < this.initialVertices.length; i += 2) {
            const nx = this.initialVertices[i] / width;
            const ny = this.initialVertices[i + 1] / height;
            const p = { x: nx, y: ny };

            const weights = [];
            for (const bone of this.boneDef) {
                const start = getPt(bone.start);
                const end = getPt(bone.end);
                const dist = distToSegment(p, start, end);

                // Weighting Threshold: Ignore bones that are too far away
                // This prevents the Arm from influencing the Head or vice-versa.
                const threshold = bone.radius || 0.1;
                if (dist > threshold) continue;

                // Sharper falloff for bones (Power 6 for very tight local influence)
                const w = 1 / (dist * dist * dist * dist * dist * dist + 0.000001);
                weights.push({ name: bone.name, value: w, startOffset: { x: p.x - start.x, y: p.y - start.y }, dist: dist });
            }

            // Safety: If no bones within threshold, take the absolute closest one
            if (weights.length === 0) {
                let closest = null;
                let minDist = Infinity;
                for (const bone of this.boneDef) {
                    const start = getPt(bone.start);
                    const end = getPt(bone.end);
                    const dist = distToSegment(p, start, end);
                    if (dist < minDist) {
                        minDist = dist;
                        closest = bone;
                    }
                }
                if (closest) {
                    const start = getPt(closest.start);
                    weights.push({
                        name: closest.name,
                        value: 1,
                        startOffset: { x: p.x - start.x, y: p.y - start.y }
                    });
                }
            } else {
                // Optimization: Keep only Top 2 influences
                weights.sort((a, b) => b.value - a.value);
                weights.splice(2);
            }

            let totalWeight = 0;
            for (const w of weights) totalWeight += w.value;

            this.vertexWeights.push(weights.map(w => ({
                name: w.name,
                value: w.value / totalWeight,
                // We need the vertex position relative to the Bone Start in Rest Pose
                // calculated above as startOffset?
                // Actually, full rotational math:
                // v_local = Rot(-restAngle) * (v - restStart)
                // We'll compute this in update() or store it here.
                // Storing "local" (relative to bone start) is easier.
                // But we need the Rest ANGLE of the bone to de-rotate it.
            })));
        }
    }

    transformPose(pose) {
        // Source Dimensions (Camera)
        const srcW = 1280;
        const srcH = 720;

        // Target Dimensions (Screen)
        const screenW = window.innerWidth;
        const screenH = window.innerHeight;

        // Logic: 
        // Map Camera Vertical (0 to 1) -> Screen Vertical (0.4 to 1.0)
        // This makes the player 60% of the screen height, grounded at the bottom.
        const scaleY = 0.6;
        const offsetY = 0.4 * screenH; // Start at 40% down

        // Maintain Aspect Ratio for Width
        // Camera Aspect = 16:9 approx
        // We want the visual width to match the visual height scale
        // screenH * 0.6 is the "active height" in pixels. 
        // activeWidth should be activeHeight * (srcW / srcH)
        const activeHeight = screenH * scaleY;
        const activeWidth = activeHeight * (srcW / srcH);

        // Center Horizontally
        const startX = (screenW - activeWidth) / 2;

        const newKeypoints = pose.keypoints.map(k => {
            // Normalize Camera Space (0-1)
            const nx = k.x / srcW;
            const ny = k.y / srcH;

            // Map to Screen Space
            return {
                ...k,
                x: startX + nx * activeWidth,
                y: offsetY + ny * activeHeight
            };
        });

        return { ...pose, keypoints: newKeypoints };
    }

    update(pose) {
        if (!pose || !pose.keypoints) return;

        // Transform Pose to Screen Space (60% scale, Bottom-Center)
        const transformedPose = this.transformPose(pose);

        const kp = {};
        transformedPose.keypoints.forEach(k => kp[k.name] = k);
        this.lastPose = transformedPose; // Store transformed pose for collisions

        // Valid Pose Check
        if (!kp.left_shoulder || !kp.right_shoulder || !kp.left_hip || !kp.right_hip) return;

        // Initialize smoothing params if first run
        if (!this.smooth) {
            this.smooth = {
                scale: 1,
                root: { x: 0, y: 0 },
                angles: { ...this.restAngles } // Start with rest angles
            };
        }

        // FK Retargeting: Mimic Mode

        // 1. Determine Global Scale & Position (Root Motion)
        const userLeftTorsoLen = Utils.getDistance(kp.left_hip, kp.left_shoulder);
        const userRightTorsoLen = Utils.getDistance(kp.right_hip, kp.right_shoulder);
        const userTorsoLen = (userLeftTorsoLen + userRightTorsoLen) / 2;

        const targetScale = userTorsoLen / this.restLengths.torso;

        // Smoothing Factor (0.0 - 1.0). Lower = Smoother/Slower.
        // Increased for responsiveness
        const alpha = 0.6;

        // 2. Smooth Scale & Root
        this.smooth.scale = Utils.lerp(this.smooth.scale, targetScale, alpha);

        const userMidHip = {
            x: (kp.left_hip.x + kp.right_hip.x) / 2,
            y: (kp.left_hip.y + kp.right_hip.y) / 2
        };
        this.smooth.root.x = Utils.lerp(this.smooth.root.x, userMidHip.x, alpha);
        this.smooth.root.y = Utils.lerp(this.smooth.root.y, userMidHip.y, alpha);

        // We construct the skeleton starting from Root (MidHip).
        const targetPoints = {}; // name -> {x,y} (Global Screen Coords)

        // Helper: Project absolute position from parent + angle + length
        const project = (start, angle, lengthMapKey) => {
            const len = this.restLengths[lengthMapKey] * this.smooth.scale;
            return {
                x: start.x + Math.cos(angle) * len,
                y: start.y + Math.sin(angle) * len
            };
        };

        // Hips (Fixed to User Position)
        // MIRRORING FIX: kp.left (screen left) < kp.right (screen right).
        // Avatar Left (screen right) needs Vector Pointing Right.
        // Vector Right = getAngle(left, right).

        const hipVector = Utils.getAngle(kp.left_hip, kp.right_hip); // Points Right (0 rad)
        const restHipWidth = (this.restPoseIndices.left_hip.x - this.restPoseIndices.right_hip.x) * this.texture.width * this.smooth.scale;

        // targetPoints.left (Screen Right)
        targetPoints.left_hip = {
            x: this.smooth.root.x + Math.cos(hipVector) * (restHipWidth / 2),
            y: this.smooth.root.y + Math.sin(hipVector) * (restHipWidth / 2)
        };
        // targetPoints.right (Screen Left)
        targetPoints.right_hip = {
            x: this.smooth.root.x - Math.cos(hipVector) * (restHipWidth / 2),
            y: this.smooth.root.y - Math.sin(hipVector) * (restHipWidth / 2)
        };

        // Torso
        const userMidShoulder = {
            x: (kp.left_shoulder.x + kp.right_shoulder.x) / 2,
            y: (kp.left_shoulder.y + kp.right_shoulder.y) / 2
        };
        // Angle from MidHip -> MidShoulder
        const targetTorsoAngle = Utils.getAngle(userMidHip, userMidShoulder);

        this.smooth.angles.torso = Utils.lerp(this.smooth.angles.torso, targetTorsoAngle, alpha);

        const targetMidShoulder = {
            x: this.smooth.root.x + Math.cos(this.smooth.angles.torso) * (this.restLengths.torso * this.smooth.scale),
            y: this.smooth.root.y + Math.sin(this.smooth.angles.torso) * (this.restLengths.torso * this.smooth.scale)
        };

        // Shoulders
        const shoulderVector = Utils.getAngle(kp.left_shoulder, kp.right_shoulder);
        const restShoulderWidth = (this.restPoseIndices.left_shoulder.x - this.restPoseIndices.right_shoulder.x) * this.texture.width * this.smooth.scale;

        targetPoints.left_shoulder = {
            x: targetMidShoulder.x + Math.cos(shoulderVector) * (restShoulderWidth / 2),
            y: targetMidShoulder.y + Math.sin(shoulderVector) * (restShoulderWidth / 2)
        };
        targetPoints.right_shoulder = {
            x: targetMidShoulder.x - Math.cos(shoulderVector) * (restShoulderWidth / 2),
            y: targetMidShoulder.y - Math.sin(shoulderVector) * (restShoulderWidth / 2)
        };

        // Head / Nose (Relative to MidShoulder)
        // Approximate Head Angle from MidShoulder -> Nose
        if (kp.nose) {
            const headAngle = Utils.getAngle(userMidShoulder, kp.nose);
            const restNeckLen = Utils.getDistance(
                { x: (this.restPoseIndices.left_shoulder.x + this.restPoseIndices.right_shoulder.x) / 2 * this.texture.width, y: (this.restPoseIndices.left_shoulder.y + this.restPoseIndices.right_shoulder.y) / 2 * this.texture.height },
                { x: this.restPoseIndices.nose.x * this.texture.width, y: this.restPoseIndices.nose.y * this.texture.height }
            );
            targetPoints.nose = {
                x: targetMidShoulder.x + Math.cos(headAngle) * (restNeckLen * this.smooth.scale),
                y: targetMidShoulder.y + Math.sin(headAngle) * (restNeckLen * this.smooth.scale)
            };
            // Eyes relative to nose?
            // Simplified: Rotate distinct points? Or just let head rotate with nose?
            // Let's just map nose. Eyes usually follow head rigid.
            // If they are mapped (restPoseIndices), we need targets for them or they stay put.
            // Let's project them relative to nose using same angle + offset?
            // Or just SKIP mapping eyes and rely on Nose+Shoulder weights to drag them?
            // If weights are 1/dist^2, eyes naturally follow Nose if Nose is closest.
            // But if Shoulders are close, they might stretch.
            // Let's explicitly rotate distinct points if we can.
            // Calculate Eye Offsets relative to Nose in Rest Pose. Rotate by HeadDeltaAngle.
            // ... Complexity. Let's stick to major joints first.
        }

        // Limbs Helper
        const updateLimb = (side, part, parentPart, angleName, userStart, userEnd) => {
            let target = this.restAngles[angleName];

            // Valid Tracking of user parts
            if (userStart && userStart.score > 0.4 && userEnd && userEnd.score > 0.4) {
                const rawAngle = Utils.getAngle(userStart, userEnd);

                // Outlier Rejection: Prevent sudden flips > 170 degrees (3.0 rads) if we have history
                if (this.smooth.angles[angleName]) {
                    let diff = rawAngle - this.smooth.angles[angleName];
                    // Normalize -PI to PI
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;

                    if (Math.abs(diff) < 3.0) { // Nearly PI is allowed, but full PI flip might be noise?
                        target = rawAngle;
                    } else {
                        // Keep old target (don't update)
                        target = this.smooth.angles[angleName];
                    }
                } else {
                    target = rawAngle;
                }
            } else {
                // Return to Rest Angle if tracking lost? Or Hold Last?
                // Hold Last avoids T-Pose snapping
                if (this.smooth.angles[angleName]) target = this.smooth.angles[angleName];
            }

            // Smooth using Shortest Path Lerp
            if (!this.smooth.angles[angleName]) this.smooth.angles[angleName] = target;

            let current = this.smooth.angles[angleName];
            let diff = target - current;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;

            this.smooth.angles[angleName] = current + diff * alpha;

            targetPoints[part] = project(targetPoints[parentPart], this.smooth.angles[angleName], angleName.includes('upper') ? (angleName.includes('Arm') ? 'upperArm' : 'upperLeg') : (angleName.includes('Arm') ? 'lowerArm' : 'lowerLeg'));
        };

        // Arms
        // Arms
        ['left', 'right'].forEach(side => {
            const userSide = side === 'left' ? 'right' : 'left';
            updateLimb(side, `${side}_elbow`, `${side}_shoulder`, `${side}_upperArm`, kp[`${userSide}_shoulder`], kp[`${userSide}_elbow`]);
            updateLimb(side, `${side}_wrist`, `${side}_elbow`, `${side}_lowerArm`, kp[`${userSide}_elbow`], kp[`${userSide}_wrist`]);
        });

        // Legs
        ['left', 'right'].forEach(side => {
            const userSide = side === 'left' ? 'right' : 'left';
            updateLimb(side, `${side}_knee`, `${side}_hip`, `${side}_upperLeg`, kp[`${userSide}_hip`], kp[`${userSide}_knee`]);
            updateLimb(side, `${side}_ankle`, `${side}_knee`, `${side}_lowerLeg`, kp[`${userSide}_knee`], kp[`${userSide}_ankle`]);
        });

        // Calculate Bone Transforms
        // We know Target Start, Target Angle, Scale.
        // We need Rest Start, Rest Angle.

        // Helper to get virtual Rest Points
        const getRestPt = (name) => {
            if (name === 'hip_mid') return {
                x: (this.restPoseIndices.left_hip.x + this.restPoseIndices.right_hip.x) / 2 * this.texture.width,
                y: (this.restPoseIndices.left_hip.y + this.restPoseIndices.right_hip.y) / 2 * this.texture.height
            };
            if (name === 'shoulder_mid') return {
                x: (this.restPoseIndices.left_shoulder.x + this.restPoseIndices.right_shoulder.x) / 2 * this.texture.width,
                y: (this.restPoseIndices.left_shoulder.y + this.restPoseIndices.right_shoulder.y) / 2 * this.texture.height
            };
            return { x: this.restPoseIndices[name].x * this.texture.width, y: this.restPoseIndices[name].y * this.texture.height };
        };

        // Map Bone Name to Params
        const boneTransforms = {};

        // Helper: Compute Transform for a bone
        const computeBone = (boneName, startKey, endKey, angleKey, targetStartPt) => {
            // Rest
            const restStart = getRestPt(startKey);
            const restEnd = getRestPt(endKey);
            const restAngle = Math.atan2(restEnd.y - restStart.y, restEnd.x - restStart.x);

            // Target
            const targetAngle = this.smooth.angles[angleKey] || restAngle;
            // targetStartPt is passed in because it depends on parent chain

            boneTransforms[boneName] = {
                restStart, restAngle,
                targetStart: targetStartPt, targetAngle,
                scale: this.smooth.scale
            };
            return targetStartPt; // Return start for validation? No.
        };

        // Calculate Transforms (Order doesn't matter for storage, but targetStart comes from targetPoints computed above)
        // We already computed 'targetPoints' which ARE the target Starts/Ends!
        // Wait, targetPoints has 'left_shoulder', 'left_elbow'.
        // bone 'left_upper_arm' start = left_shoulder.

        // Special case: Mid Points
        const targetMidHip = {
            x: (targetPoints.left_hip.x + targetPoints.right_hip.x) / 2,
            y: (targetPoints.left_hip.y + targetPoints.right_hip.y) / 2
        };
        // targetMidShoulder is already calculated above (line 275)

        computeBone('torso', 'hip_mid', 'shoulder_mid', 'torso', targetMidHip);
        computeBone('head', 'shoulder_mid', 'nose', 'torso', targetMidShoulder); // Head uses Torso angle? Or custom? 'head' angle isn't tracked. Use Torso.

        const mapLimb = (side) => {
            computeBone(`${side}_upper_arm`, `${side}_shoulder`, `${side}_elbow`, `${side}_upperArm`, targetPoints[`${side}_shoulder`]);
            computeBone(`${side}_lower_arm`, `${side}_elbow`, `${side}_wrist`, `${side}_lowerArm`, targetPoints[`${side}_elbow`]);

            computeBone(`${side}_upper_leg`, `${side}_hip`, `${side}_knee`, `${side}_upperLeg`, targetPoints[`${side}_hip`]);
            computeBone(`${side}_lower_leg`, `${side}_knee`, `${side}_ankle`, `${side}_lowerLeg`, targetPoints[`${side}_knee`]);
        }
        mapLimb('left');
        mapLimb('right');

        // Apply Transforms
        const buffer = this.mesh.geometry.getAttribute('aPosition').buffer;

        for (let i = 0; i < this.vertexWeights.length; i++) {
            const vertexIndex = i * 2;
            const originalX = this.initialVertices[vertexIndex];
            const originalY = this.initialVertices[vertexIndex + 1];

            let finalX = 0;
            let finalY = 0;

            const weights = this.vertexWeights[i];
            for (const w of weights) {
                const bone = boneTransforms[w.name];
                if (!bone) {
                    // Fallback to original position if bone missing (shouldn't happen)
                    finalX += originalX * w.value;
                    finalY += originalY * w.value;
                    continue;
                }

                // Rotational Skinning Math:
                // 1. Vector from Rest Start
                const vx = originalX - bone.restStart.x;
                const vy = originalY - bone.restStart.y;

                // 2. De-rotate (align to X axis)
                // Vec_Local = Rotate(Vec, -RestAngle)
                const localX = vx * Math.cos(-bone.restAngle) - vy * Math.sin(-bone.restAngle);
                const localY = vx * Math.sin(-bone.restAngle) + vy * Math.cos(-bone.restAngle);

                // 3. Scale?
                // We want to KEEP thickness (Y) scaled by global scale? Or unscaled?
                // Mimic Mode: "Uniform Scale".
                // So Scale both X and Y.
                const scaledX = localX * bone.scale;
                const scaledY = localY * bone.scale;

                // 4. Rotate to Target (align to Target Angle)
                const rotatedX = scaledX * Math.cos(bone.targetAngle) - scaledY * Math.sin(bone.targetAngle);
                const rotatedY = scaledX * Math.sin(bone.targetAngle) + scaledY * Math.cos(bone.targetAngle);

                // 5. Translate to Target Start
                const worldX = rotatedX + bone.targetStart.x;
                const worldY = rotatedY + bone.targetStart.y;

                finalX += worldX * w.value;
                finalY += worldY * w.value;
            }

            buffer.data[vertexIndex] = finalX;
            buffer.data[vertexIndex + 1] = finalY;
        }

        buffer.update();

        // Position/Scale is reset (Avatar draws directly in screen space)
        this.position.set(0, 0);

        // Debug Draw
        if (this.debug.visible) {
            this.debug.clear();
            this.debug.lineStyle(2, 0xFF0000);
            const drawBone = (p1, p2) => {
                if (targetPoints[p1] && targetPoints[p2]) {
                    this.debug.moveTo(targetPoints[p1].x, targetPoints[p1].y);
                    this.debug.lineTo(targetPoints[p2].x, targetPoints[p2].y);
                }
            };
            drawBone('left_shoulder', 'right_shoulder');
            drawBone('left_shoulder', 'left_elbow');
            drawBone('left_elbow', 'left_wrist');
            drawBone('right_shoulder', 'right_elbow');
            drawBone('right_elbow', 'right_wrist');
            drawBone('left_hip', 'right_hip');
            drawBone('left_hip', 'left_knee');
            drawBone('left_knee', 'left_ankle');
            drawBone('right_hip', 'right_knee');
            drawBone('right_knee', 'right_ankle');
            drawBone('left_shoulder', 'left_hip');
            drawBone('right_shoulder', 'right_hip');

            this.debug.beginFill(0x00FF00);
            for (let key in targetPoints) {
                const p = targetPoints[key];
                this.debug.drawCircle(p.x, p.y, 5);

                // Label
                if (!this.debugTexts[key]) {
                    const text = new Text({ text: key, style: this.debugTextStyle });
                    this.debug.addChild(text);
                    this.debugTexts[key] = text;
                }
                const label = this.debugTexts[key];
                label.visible = true;
                label.position.set(p.x + 8, p.y - 8);
            }
            this.debug.endFill();
        }
    }

    getCollisionZones() {
        if (!this.lastPose || !this.lastPose.keypoints) return [];

        const zones = [];
        const kp = {};
        this.lastPose.keypoints.forEach(k => kp[k.name] = k);

        // Use current visual scale for collision sizing
        const scale = this.smooth ? this.smooth.scale : 1.0;

        // Horn (Approximate above nose)
        if (kp.nose && kp.left_eye && kp.right_eye) {
            // Un-rotated offset? Or just use nose position which is robust
            // Adjusted higher for better gameplay feel
            // NEW LOGIC: Project along the neck vector (Shoulder Mid -> Nose)
            // This prevents "drift" when tilting head sideways.
            let angle = -Math.PI / 2; // Default up

            if (kp.left_shoulder && kp.right_shoulder) {
                const sMidX = (kp.left_shoulder.x + kp.right_shoulder.x) / 2;
                const sMidY = (kp.left_shoulder.y + kp.right_shoulder.y) / 2;
                const rawAngle = Math.atan2(kp.nose.y - sMidY, kp.nose.x - sMidX);

                // Blend 50% with vertical (-PI/2) for stability
                // Shortest path interpolation
                let diff = rawAngle - angle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;

                angle += diff * 0.5;
            }

            const dist = 500 * scale; // Distance from nose to horn tip
            const tipX = kp.nose.x + Math.cos(angle) * dist;
            const tipY = kp.nose.y + Math.sin(angle) * dist;

            zones.push({ x: tipX, y: tipY, radius: 90 * scale });
        }

        // Hands
        ['left_wrist', 'right_wrist'].forEach(name => {
            if (kp[name] && kp[name].score > 0.3) {
                zones.push({ x: kp[name].x, y: kp[name].y, radius: 35 * scale });
            }
        });

        // Feet?
        ['left_ankle', 'right_ankle'].forEach(name => {
            if (kp[name] && kp[name].score > 0.3) {
                zones.push({ x: kp[name].x, y: kp[name].y, radius: 35 * scale });
            }
        });

        return zones;
    }
}

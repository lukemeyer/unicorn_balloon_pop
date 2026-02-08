import { Container, Sprite } from 'pixi.js';
import { Utils } from './Utils';

export class Avatar extends Container {
    constructor(textures) {
        super();
        this.textures = textures;
        this.parts = {};
        this.currentBaseScale = 1.0;
        this.buildBody();
    }

    buildBody() {
        // Z-Index Order (Bottom to Top)
        // Assumption: Left side is "back" (behind torso), Right side is "front" (in front of torso)
        // Adjust based on visual preference later.
        const layerOrder = [
            'tail',
            'leg_left_upper', 'leg_left_lower', // Back Leg
            'arm_left_upper', 'arm_left_lower', // Back Arm
            'torso',
            'head',
            'leg_right_upper', 'leg_right_lower', // Front Leg
            'arm_right_upper', 'arm_right_lower', // Front Arm
            'horn'
        ];

        layerOrder.forEach(key => {
            // Map key to texture name in JSON (e.g. 'leg_left_upper' -> 'upper_leg')
            let textureKey = '';
            if (key === 'tail') textureKey = 'tail';
            else if (key === 'torso') textureKey = 'torso';
            else if (key === 'head') textureKey = 'head';
            else if (key === 'horn') textureKey = 'horn';
            else {
                // e.g. 'leg_left_upper' -> 'upper_leg'
                const parts = key.split('_'); // [leg, left, upper]
                textureKey = `${parts[2]}_${parts[0]}`; // upper_leg
            }

            const texture = this.textures[textureKey];
            if (!texture) {
                console.warn(`Texture not found for part: ${key} -> ${textureKey}`);
                return;
            }

            const sprite = new Sprite(texture);
            // Anchor should be handled by the JSON/Assets loader if set there. 
            // If not, we set safe defaults?
            // Reviewing json: anchors ARE set. Pixi uses them automatically.

            this.addChild(sprite);
            this.parts[key] = sprite;
        });
    }

    update(pose) {
        if (!pose || !pose.keypoints) return;

        // Transform Pose to Screen Space (60% scale, Bottom-Center)
        const transformedPose = this.transformPose(pose);

        const kp = {};
        transformedPose.keypoints.forEach(k => kp[k.name] = k);

        // Core reference scale (Eye Distance)
        let targetBaseScale = this.currentBaseScale;
        if (kp.left_eye && kp.right_eye && kp.left_eye.score > 0.4 && kp.right_eye.score > 0.4) {
            const eyeDist = Utils.getDistance(kp.left_eye, kp.right_eye);
            targetBaseScale = eyeDist / 100; // Large for costume
        }

        // Smooth scale change to prevent flashing
        // Clamp to avoid extreme outliers
        targetBaseScale = Math.max(0.4, Math.min(targetBaseScale, 4.0));
        this.currentBaseScale = Utils.lerp(this.currentBaseScale, targetBaseScale, 0.2);
        const baseScale = this.currentBaseScale;

        // Update Head & Horn
        if (kp.nose && kp.left_eye && kp.right_eye) {
            this.updateHead(kp, baseScale);
        }

        // Update Torso
        if (kp.left_shoulder && kp.right_shoulder && kp.left_hip && kp.right_hip) {
            this.updateTorso(kp, baseScale);
        }

        // Update Limbs (with overlap to prevent gaps)
        const limbWidthScale = baseScale * 1.5; // Very thick for costume
        this.updateLimbSegment('arm_left_upper', kp.left_shoulder, kp.left_elbow, limbWidthScale);
        this.updateLimbSegment('arm_left_lower', kp.left_elbow, kp.left_wrist, limbWidthScale);
        this.updateLimbSegment('arm_right_upper', kp.right_shoulder, kp.right_elbow, limbWidthScale);
        this.updateLimbSegment('arm_right_lower', kp.right_elbow, kp.right_wrist, limbWidthScale);

        this.updateLimbSegment('leg_left_upper', kp.left_hip, kp.left_knee, limbWidthScale);
        this.updateLimbSegment('leg_left_lower', kp.left_knee, kp.left_ankle, limbWidthScale);
        this.updateLimbSegment('leg_right_upper', kp.right_hip, kp.right_knee, limbWidthScale);
        this.updateLimbSegment('leg_right_lower', kp.right_knee, kp.right_ankle, limbWidthScale);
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

    updateHead(kp, scale) {
        const head = this.parts['head'];
        const horn = this.parts['horn'];
        if (!head || !horn) return;

        // Anchor Correction: 
        // If we want head to pivot on the neck, anchor should be bottom (0.9).
        head.anchor.set(0.5, 0.5); // Slightly below center to rotate around "face center" or neck? 
        // Let's try 0.6 to keep it stable on the nose/eye line.

        // Position at Nose (approx center of face)
        if (kp.nose.score > 0.3) {
            head.position.set(kp.nose.x, kp.nose.y);
            horn.position.set(kp.nose.x, kp.nose.y - 100 * scale); // Horn sits above
        }

        // Rotation (Eye Angle)
        const angle = Utils.getAngle(kp.left_eye, kp.right_eye);
        head.rotation = angle;
        horn.rotation = angle;

        // Scale
        const headScale = scale * 1.8; // BIG head for costume mask
        head.scale.set(headScale);
        horn.scale.set(headScale);
    }

    updateTorso(kp, scale) {
        const torso = this.parts['torso'];
        const tail = this.parts['tail'];
        if (!torso) return;

        const shoulderMid = {
            x: (kp.left_shoulder.x + kp.right_shoulder.x) / 2,
            y: (kp.left_shoulder.y + kp.right_shoulder.y) / 2
        };
        const hipMid = {
            x: (kp.left_hip.x + kp.right_hip.x) / 2,
            y: (kp.left_hip.y + kp.right_hip.y) / 2
        };

        // Anchor at Top Center (Shoulders)
        torso.anchor.set(0.5, 0.1);
        torso.position.set(shoulderMid.x, shoulderMid.y);

        // Rotation: aligned with spine
        const angle = Utils.getAngle(shoulderMid, hipMid) - Math.PI / 2;
        torso.rotation = angle;

        // Scale to fit spine length
        const spineLen = Utils.getDistance(shoulderMid, hipMid);
        const baseHeight = 478;

        // Use uniform scale based on baseScale, but allow it to stretch slightly if needed?
        // Actually, request was to NOT stretch. So we use uniform scale.
        // We'll base it on baseScale (eyes) but could also consider spineLen.
        const scaleX = scale * 1.8;
        const scaleY = scaleX; // Force proportional

        torso.scale.set(scaleX, scaleY);

        if (tail) {
            tail.position.set(hipMid.x, hipMid.y);
            tail.rotation = angle + 0.5;
            tail.scale.set(scaleX);
        }
    }

    updateLimbSegment(partName, jointA, jointB, widthScale) {
        const sprite = this.parts[partName];
        if (!sprite) return;

        // Reset Anchor to top (standard for hanging limbs) if not overridden
        sprite.anchor.set(0.5, 0.1);

        if (jointA && jointB && jointA.score > 0.2 && jointB.score > 0.2) {
            sprite.visible = true;
            sprite.position.set(jointA.x, jointA.y);

            // Angle
            const angle = Utils.getAngle(jointA, jointB) - Math.PI / 2;
            sprite.rotation = angle;

            // Uniform scale based on joint distance
            const dist = Utils.getDistance(jointA, jointB);
            const texHeight = sprite.texture.frame.height;

            // Use Y scale (length) to determine uniform scale
            const overlapFactor = 1.3;
            const targetScale = (dist / texHeight) * overlapFactor;

            // Still allow widthScale (from eyes) to influence it? 
            // Better to keep it proportional to the length detected.
            sprite.scale.set(targetScale);
        } else {
            sprite.visible = false;
        }
    }

    getCollisionZones() {
        const zones = [];

        // Horn: 5-6 points along the horn
        // Anchor: 0.9 (bottom), Height: 194.
        // Assuming horn points up (-Y). Tip is at roughly -175.
        const horn = this.parts.horn;
        if (horn && horn.visible) {

            const tipY = -170;
            const baseY = 0;
            const steps = 6;
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const localY = tipY + (baseY - tipY) * t;
                const globalPos = horn.toGlobal({ x: 0, y: localY });
                zones.push({ x: globalPos.x, y: globalPos.y, radius: 25 });
            }
        }

        // Hands (Lower Arms)
        // Texture height ~163. Anchor 0.1. End is ~145.
        // Use a point near the end of the sprite
        // We use toGlobal() to get the transformed world position
        ['arm_left_lower', 'arm_right_lower'].forEach(key => {
            const part = this.parts[key];
            if (part && part.visible) {
                // Point near the wrist
                const globalPos = part.toGlobal({ x: 0, y: 140 });
                zones.push({ x: globalPos.x, y: globalPos.y, radius: 35 });
            }
        });

        // Feet (Lower Legs)
        // Texture height ~181. Anchor 0.1. End of ~160.
        ['leg_left_lower', 'leg_right_lower'].forEach(key => {
            const part = this.parts[key];
            if (part && part.visible) {
                // Point near the ankle
                const globalPos = part.toGlobal({ x: 0, y: 160 });
                zones.push({ x: globalPos.x, y: globalPos.y, radius: 35 });
            }
        });

        return zones;
    }
}

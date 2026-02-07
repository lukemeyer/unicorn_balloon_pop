import { Container, Sprite } from 'pixi.js';
import { Utils } from './Utils';

export class Avatar extends Container {
    constructor(textures) {
        super();
        this.textures = textures;
        this.parts = {};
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

        const kp = {};
        pose.keypoints.forEach(k => kp[k.name] = k);

        // Core reference scale (Eye Distance)
        let baseScale = 1.0;
        if (kp.left_eye && kp.right_eye && kp.left_eye.score > 0.4 && kp.right_eye.score > 0.4) {
            const eyeDist = Utils.getDistance(kp.left_eye, kp.right_eye);
            baseScale = eyeDist / 50; // Calibrate this divisor. 50px eye dist = scale 1.
        }

        // Update Head & Horn
        if (kp.nose && kp.left_eye && kp.right_eye) {
            this.updateHead(kp, baseScale);
        }

        // Update Torso
        if (kp.left_shoulder && kp.right_shoulder && kp.left_hip && kp.right_hip) {
            this.updateTorso(kp, baseScale);
        }

        // Update Limbs
        // Arms
        this.updateLimbSegment('arm_left_upper', kp.left_shoulder, kp.left_elbow, baseScale);
        this.updateLimbSegment('arm_left_lower', kp.left_elbow, kp.left_wrist, baseScale);
        this.updateLimbSegment('arm_right_upper', kp.right_shoulder, kp.right_elbow, baseScale);
        this.updateLimbSegment('arm_right_lower', kp.right_elbow, kp.right_wrist, baseScale);

        // Legs
        this.updateLimbSegment('leg_left_upper', kp.left_hip, kp.left_knee, baseScale);
        this.updateLimbSegment('leg_left_lower', kp.left_knee, kp.left_ankle, baseScale);
        this.updateLimbSegment('leg_right_upper', kp.right_hip, kp.right_knee, baseScale);
        this.updateLimbSegment('leg_right_lower', kp.right_knee, kp.right_ankle, baseScale);
    }

    updateHead(kp, scale) {
        const head = this.parts['head'];
        const horn = this.parts['horn'];
        if (!head || !horn) return;

        // Position at Nose
        if (kp.nose.score > 0.3) {
            head.position.set(kp.nose.x, kp.nose.y);
            horn.position.set(kp.nose.x, kp.nose.y);
        }

        // Rotation (Eye Angle)
        const angle = Utils.getAngle(kp.left_eye, kp.right_eye);
        head.rotation = angle;
        horn.rotation = angle;

        // Scale
        head.scale.set(scale);
        horn.scale.set(scale);

        // Adjust Horn Z-offset relative to rotation (Move it "up" the forehead)
        // 50px up relative to nose at scale 1?
        // const offset = -100 * scale; 
        // horn.x += Math.cos(angle - Math.PI/2) * offset;
        // horn.y += Math.sin(angle - Math.PI/2) * offset;
        // Or if the horn anchor is bottom-center, it sits on the nose.
        // User JSON says horn anchor y=1.0. So it pivots at bottom.
        // So placing it at Nose is correct, it will point up.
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

        // Torso center
        const centerX = (shoulderMid.x + hipMid.x) / 2;
        const centerY = (shoulderMid.y + hipMid.y) / 2;

        torso.position.set(centerX, centerY);

        // Rotation: aligned with spine
        const angle = Utils.getAngle(shoulderMid, hipMid) - Math.PI / 2;
        torso.rotation = angle;

        // Scale
        // We could stretch torso to fit spine length, but uniform scale is safer for now
        // const spineLen = Utils.getDistance(shoulderMid, hipMid);
        torso.scale.set(scale);

        if (tail) {
            tail.position.set(hipMid.x, hipMid.y);
            tail.rotation = angle + 0.5; // Dangle a bit
            tail.scale.set(scale);
        }
    }

    updateLimbSegment(partName, jointA, jointB, refScale) {
        const sprite = this.parts[partName];
        if (!sprite) return;

        if (jointA && jointB && jointA.score > 0.2 && jointB.score > 0.2) {
            sprite.visible = true;

            // Midpoint
            const midX = (jointA.x + jointB.x) / 2;
            const midY = (jointA.y + jointB.y) / 2;
            sprite.position.set(midX, midY);

            // Angle
            const angle = Utils.getAngle(jointA, jointB) - Math.PI / 2;
            sprite.rotation = angle;

            // Scale
            // Option 1: Uniform based on reference
            // sprite.scale.set(refScale);

            // Option 2: Stretch to fit length
            const dist = Utils.getDistance(jointA, jointB);
            // We need the texture's original height to know how much to scale
            // sprite.texture.frame.height gives the pixel height
            const texHeight = sprite.texture.frame.height;
            const scaleY = dist / texHeight;

            // Keep width proportional to refScale or stretch?
            // Let's use refScale for X, and calculated length for Y
            sprite.scale.set(refScale, scaleY);

        } else {
            sprite.visible = false;
        }
    }
}
